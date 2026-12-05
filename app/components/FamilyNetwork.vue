<script setup lang="ts">
import { Background } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import { MiniMap } from '@vue-flow/minimap'
import { BaseEdge, Handle, Position, VueFlow, type Connection, type EdgeMouseEvent, type Node, type NodeMouseEvent, type VueFlowStore, type XYPosition } from '@vue-flow/core'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Person, Relationship } from '../domain/family'
import { familyTreeEdgePath } from '../presentation/family-tree-edge'
import { toFamilyGraph } from '../presentation/vue-flow-adapter'

const props = defineProps<{
  people: Person[]
  relationships: Relationship[]
  relationshipTypes: string[]
  hiddenRelationshipTypes: string[]
  relationshipLabels: Record<string, string>
  personLabels: Record<string, string>
  selectedPersonId: string
  focused: boolean
  focusHops: number
  layoutSeed: number
  nodePositions: Record<string, XYPosition>
  showIsolatedPeople: boolean
  layout: 'network' | 'family-tree' | 'vertical-family-tree'
  branchRootId: string
  branchPath: string[]
  filtersLabel: string
  branchNavigationLabel: string
  openBranchLabel: string
  focusHopsLabel: string
  showIsolatedLabel: string
  rearrangeLabel: string
  canvasMenuLabel: string
  addPersonLabel: string
  addRelationshipLabel: string
  addParentLabel: string
  addChildLabel: string
  addSpouseLabel: string
  relationshipLimitReachedLabel: string
  largeGraphHint: string
  showLargeGraphHint: boolean
}>()

const emit = defineEmits<{
  (event: 'selectPerson', personId: string): void
  (event: 'openBranch', personId: string): void
  (event: 'navigateBranch', personId: string): void
  (event: 'toggleRelationshipType', type: string, checked: boolean): void
  (event: 'addPerson'): void
  (event: 'addRelatedPerson', relationshipType: 'parent' | 'child' | 'spouse', personId: string): void
  (event: 'addRelationship', sourcePersonId?: string): void
  (event: 'createRelationship', sourcePersonId: string, targetPersonId: string): void
  (event: 'updateFocusHops', hops: number): void
  (event: 'updateNodePositions', positions: Record<string, XYPosition>): void
  (event: 'updateShowIsolatedPeople', show: boolean): void
  (event: 'rearrange'): void
}>()

const graphFrame = ref<HTMLDivElement | null>(null)
const contextMenuPosition = ref<[number, number] | null>(null)
const contextMenuPersonId = ref<string>()
const connectionStartPersonId = ref<string>()
type FamilyInteraction = {
  familyId: string
  childId: string
  sharedSegments: { start: XYPosition; end: XYPosition }[]
  childBranches: { childId: string; segments: { start: XYPosition; end: XYPosition }[] }[]
}
type ActiveFamilyHighlight = { familyId: string; childId?: string; all: boolean }
const hoveredFamilyHighlight = ref<ActiveFamilyHighlight | null>(null)
const selectedFamilyHighlight = ref<ActiveFamilyHighlight | null>(null)
const selectedFamilyEdgeId = ref<string>()
const activeFamilyHighlight = computed(() => hoveredFamilyHighlight.value || selectedFamilyHighlight.value)
const layoutVersion = ref(0)
const edgeRouteVersion = ref(0)
let flowStore: VueFlowStore | undefined
let previousGraphNodeIds = new Set<string>()
let newlyAddedSelectedPersonId: string | undefined
let generatedPositionLayout: 'network' | 'family-tree' | 'vertical-family-tree' | undefined
let generatedPositionSeed: number | undefined
let generatedNodePositions: Record<string, XYPosition> = {}
const contextMenuStyle = computed(() => {
  const position = contextMenuPosition.value
  if (!position) return undefined

  return {
    '--context-menu-x': position[0] + 'px',
    '--context-menu-y': position[1] + 'px'
  }
})

const graph = computed(() => {
  edgeRouteVersion.value

  if (generatedPositionLayout !== props.layout || generatedPositionSeed !== props.layoutSeed) {
    generatedPositionLayout = props.layout
    generatedPositionSeed = props.layoutSeed
    generatedNodePositions = {}
  }

  const nextGraph = toFamilyGraph(
    props.people,
    props.relationships,
    props.hiddenRelationshipTypes,
    type => props.relationshipLabels[type] || type.replaceAll('_', ' '),
    person => props.personLabels[person.id] || '',
    props.selectedPersonId,
    { ...generatedNodePositions, ...props.nodePositions },
    props.showIsolatedPeople,
    props.layoutSeed,
    props.layout,
    props.branchRootId
  )
  const activeFamily = activeFamilyHighlight.value
  if (activeFamily) {
    for (const edge of nextGraph.edges) {
      const route = edge.data?.familyInteraction as FamilyInteraction | undefined
      if (!route || route.familyId !== activeFamily.familyId ||
        !activeFamily.all && route.childId !== activeFamily.childId) continue

      edge.class = [edge.class, 'family-highlighted'].filter(Boolean).join(' ')
      edge.zIndex = 2
    }
  }

  const nextNodeIds = new Set(nextGraph.nodes.map(node => node.id))
  for (const node of nextGraph.nodes) {
    if (previousGraphNodeIds.has(node.id)) continue
    node.class = [node.class, 'new-node'].filter(Boolean).join(' ')
    if (node.id === props.selectedPersonId) newlyAddedSelectedPersonId = node.id
  }
  for (const node of nextGraph.nodes) {
    generatedNodePositions[node.id] = { ...node.position }
  }
  previousGraphNodeIds = nextNodeIds

  return nextGraph
})

const parentRelationshipTypes = new Set(['biological_parent', 'adoptive_parent', 'foster_parent', 'step_parent'])
const contextPerson = computed(() => props.people.find(person => person.id === contextMenuPersonId.value))
const contextParentCount = computed(() => props.relationships.filter(relationship =>
  parentRelationshipTypes.has(relationship.relationshipType) && relationship.targetPersonId === contextMenuPersonId.value
).length)
const contextHasSpouse = computed(() => props.relationships.some(relationship =>
  relationship.relationshipType === 'spouse' &&
  (relationship.sourcePersonId === contextMenuPersonId.value || relationship.targetPersonId === contextMenuPersonId.value)
))

function saveNodePosition(event: { node: Node }): void {
  const { node } = event
  emit('updateNodePositions', { ...props.nodePositions, [node.id]: { ...node.position } })
}

async function centerSelectedPerson(): Promise<void> {
  await nextTick()
  const personId = props.selectedPersonId
  if (!personId) return

  let store: VueFlowStore | undefined
  let node: ReturnType<VueFlowStore['findNode']> | undefined
  for (let attempt = 0; attempt < 10; attempt++) {
    await new Promise<void>(resolve => requestAnimationFrame(resolve))
    store = flowStore
    node = store?.findNode(personId)
    if (node?.dimensions.width && node.dimensions.height) break
  }
  if (!store || !node?.dimensions.width || !node.dimensions.height) return

  const zoom = store.getViewport().zoom

  void store.setCenter(
    node.computedPosition.x + node.dimensions.width / 2,
    node.computedPosition.y + node.dimensions.height / 2,
    { duration: 500, zoom }
  )
}

async function initializeViewport(): Promise<void> {
  await nextTick()
  await flowStore?.fitView({ minZoom: 0.5, maxZoom: 0.5 })
  await centerSelectedPerson()
}

function onFlowInit(store: VueFlowStore): void {
  flowStore = store
  void nextTick().then(syncFamilyHighlightEdges)
  void initializeViewport()

  if (props.layout === 'vertical-family-tree') {
    requestAnimationFrame(() => requestAnimationFrame(() => edgeRouteVersion.value++))
  }
}

watch(() => props.selectedPersonId, async personId => {
  await nextTick()
  if (!personId) return
  if (personId === newlyAddedSelectedPersonId) {
    newlyAddedSelectedPersonId = undefined
    return
  }
  void centerSelectedPerson()
})
watch(graph, syncFamilyHighlightEdges, { flush: 'post' })

function rearrange(): void {
  layoutVersion.value++
  emit('rearrange')
}

function selectNode(event: { node: { id: string } }): void {
  clearFamilySelection()
  closeContextMenu()
  emit('selectPerson', event.node.id)
}

function deselectNode(): void {
  clearFamilySelection()
  closeContextMenu()
  emit('selectPerson', '')
}

function clearFamilySelection(): void {
  const selectedEdgeId = selectedFamilyEdgeId.value
  const selectedEdge = selectedEdgeId ? flowStore?.findEdge(selectedEdgeId) : undefined
  if (selectedEdge?.selected) flowStore?.removeSelectedEdges([selectedEdge])

  selectedFamilyEdgeId.value = undefined
  selectedFamilyHighlight.value = null
}

function clearFamilyHighlightsOutsideGraph(event: PointerEvent): void {
  if (event.target instanceof Element && event.target.closest('.vue-flow__edge')) return

  hoveredFamilyHighlight.value = null
  clearFamilySelection()
}

function clearFamilyHighlightOutsideEdges(event: PointerEvent): void {
  if (event.target instanceof Element && event.target.closest('.vue-flow__edge')) return

  hoveredFamilyHighlight.value = null
  clearFamilySelection()
}

function syncFamilyHighlightEdges(): void {
  if (!flowStore) return

  const highlightedEdgeIds = new Set(graph.value.edges
    .filter(edge => edge.class?.split(/\s+/).includes('family-highlighted'))
    .map(edge => edge.id))
  for (const graphEdge of graph.value.edges) {
    const edge = flowStore.findEdge(graphEdge.id)
    if (!edge) continue

    const classes = (edge.class || '').split(/\s+/).filter(className => className && className !== 'family-highlighted')
    if (highlightedEdgeIds.has(edge.id)) classes.push('family-highlighted')
    edge.class = classes.join(' ') || undefined
    edge.zIndex = highlightedEdgeIds.has(edge.id) ? 2 : undefined
  }
}

function distanceToSegment(point: XYPosition, segment: { start: XYPosition; end: XYPosition }): number {
  const deltaX = segment.end.x - segment.start.x
  const deltaY = segment.end.y - segment.start.y
  const lengthSquared = deltaX * deltaX + deltaY * deltaY
  const ratio = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1,
    ((point.x - segment.start.x) * deltaX + (point.y - segment.start.y) * deltaY) / lengthSquared))
  const nearestX = segment.start.x + ratio * deltaX
  const nearestY = segment.start.y + ratio * deltaY
  return Math.hypot(point.x - nearestX, point.y - nearestY)
}

function familyHighlightAtEvent(event: EdgeMouseEvent): ActiveFamilyHighlight | null {
  const route = event.edge.data?.familyInteraction as FamilyInteraction | undefined
  if (!route) return null

  const pointer = 'clientX' in event.event
    ? { x: event.event.clientX, y: event.event.clientY }
    : event.event.changedTouches[0]
      ? { x: event.event.changedTouches[0].clientX, y: event.event.changedTouches[0].clientY }
      : undefined
  const flow = graphFrame.value?.querySelector('.vue-flow')
  const bounds = flow?.getBoundingClientRect()
  const zoom = flowStore?.getViewport().zoom || 1
  if (!pointer || !bounds || !flowStore) return { familyId: route.familyId, childId: route.childId, all: false }

  const point = flowStore.project({ x: pointer.x - bounds.left, y: pointer.y - bounds.top })
  const tolerance = 8 / zoom
  if (route.sharedSegments.some(segment => distanceToSegment(point, segment) <= tolerance)) {
    return { familyId: route.familyId, all: true }
  }

  const branchHits = route.childBranches.filter(branch =>
    branch.segments.some(segment => distanceToSegment(point, segment) <= tolerance))
  if (branchHits.length > 1) return { familyId: route.familyId, all: true }
  if (branchHits.length === 1) return { familyId: route.familyId, childId: branchHits[0].childId, all: false }

  return { familyId: route.familyId, childId: route.childId, all: false }
}

function hoverFamilyEdge(event: EdgeMouseEvent): void {
  hoveredFamilyHighlight.value = familyHighlightAtEvent(event)
}

function clearFamilyEdgeHover(): void {
  hoveredFamilyHighlight.value = null
}

function selectFamilyEdge(event: EdgeMouseEvent): void {
  const nextHighlight = familyHighlightAtEvent(event)
  if (!nextHighlight) {
    clearFamilySelection()
    return
  }

  const currentHighlight = selectedFamilyHighlight.value
  if (currentHighlight?.familyId === nextHighlight.familyId && currentHighlight.all === nextHighlight.all &&
    currentHighlight.childId === nextHighlight.childId) {
    clearFamilySelection()
    flowStore?.removeSelectedEdges([event.edge])
    return
  }

  selectedFamilyHighlight.value = nextHighlight
  selectedFamilyEdgeId.value = event.edge.id
}

onMounted(() => {
  document.addEventListener('pointerdown', clearFamilyHighlightsOutsideGraph, true)
  document.addEventListener('pointermove', clearFamilyHighlightOutsideEdges, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', clearFamilyHighlightsOutsideGraph, true)
  document.removeEventListener('pointermove', clearFamilyHighlightOutsideEdges, true)
})

function updateFilter(type: string, event: Event): void {
  emit('toggleRelationshipType', type, (event.target as HTMLInputElement).checked)
}

function updateFocusHops(event: Event): void {
  emit('updateFocusHops', Number((event.target as HTMLSelectElement).value))
}

function updateShowIsolatedPeople(event: Event): void {
  emit('updateShowIsolatedPeople', (event.target as HTMLInputElement).checked)
}

function closeContextMenu(): void {
  contextMenuPosition.value = null
  contextMenuPersonId.value = undefined
}

function openContextMenu(event: MouseEvent, personId?: string): void {
  event.preventDefault()

  const frame = graphFrame.value as HTMLElement | null
  if (!frame) return

  const bounds = frame.getBoundingClientRect()
  const maxLeft = Math.max(8, bounds.width - 240)
  const maxTop = Math.max(8, bounds.height - 205)
  contextMenuPersonId.value = personId
  contextMenuPosition.value = [
    Math.min(Math.max(event.clientX - bounds.left, 8), maxLeft),
    Math.min(Math.max(event.clientY - bounds.top, 8), maxTop)
  ]
}

function openNodeContextMenu(event: NodeMouseEvent): void {
  openContextMenu(event.event as MouseEvent, event.node.id)
}

function addRelationshipFromContextMenu(): void {
  const sourcePersonId = contextMenuPersonId.value
  closeContextMenu()
  emit('addRelationship', sourcePersonId)
}

function addRelatedPerson(relationshipType: 'parent' | 'child' | 'spouse'): void {
  const personId = contextMenuPersonId.value
  if (!personId) return

  closeContextMenu()
  emit('addRelatedPerson', relationshipType, personId)
}

function startRelationshipConnection(event: { nodeId?: string }): void {
  connectionStartPersonId.value = event.nodeId
}

function endRelationshipConnection(): void {
  connectionStartPersonId.value = undefined
}

function createRelationship(connection: Connection): void {
  closeContextMenu()

  const startedFrom = connectionStartPersonId.value || connection.source
  const connectedTo = connection.source === startedFrom ? connection.target : connection.source
  if (!startedFrom || !connectedTo || startedFrom === connectedTo) return

  emit('createRelationship', startedFrom, connectedTo)
}

function genderSymbol(gender?: string): string {
  if (gender === 'female') return '♀'
  if (gender === 'male') return '♂'
  if (gender === 'other') return '⚥'
  return '?'
}

function livingStatusSymbol(status: string): string {
  if (status === 'living') return '●'
  if (status === 'deceased') return '†'
  return '?'
}

function familyTreePath(edge: {
  sourceX: number
  sourceY: number
  targetX: number
  targetY: number
  sourcePosition: Position
  targetPosition: Position
  data?: {
    sharedFamilyPath?: string
    routeX?: number
    routeY?: number
    familyJunctionX?: number
    otherParentY?: number
  }
}): string {
  if (edge.data?.sharedFamilyPath) return edge.data.sharedFamilyPath
  if (edge.data?.routeX === undefined && edge.data?.routeY === undefined && edge.data?.familyJunctionX === undefined) return ''

  return familyTreeEdgePath(
    edge.sourceX,
    edge.sourceY,
    edge.targetX,
    edge.targetY,
    edge.sourcePosition === Position.Right ? 'right' : 'left',
    edge.targetPosition === Position.Right ? 'right' : 'left',
    edge.data.routeY,
    edge.data.routeX,
    edge.data.familyJunctionX,
    edge.data.otherParentY
  )
}

function verticalFamilyTreePath(edge: {
  sourceX: number
  sourceY: number
  targetX: number
  targetY: number
  data?: {
    familyCenterX?: number
    familyStartY?: number
    routeY?: number
    familyParentId?: string
    familyPartnerId?: string
    familyPartnerEdgeId?: string
    familyChildId?: string
  }
}): string {
  let centerX = edge.data?.familyCenterX
  let startY = edge.data?.familyStartY
  let targetY = edge.targetY
  const partnerEdge = edge.data?.familyPartnerEdgeId ? flowStore?.findEdge(edge.data.familyPartnerEdgeId) : undefined
  const parentNode = edge.data?.familyParentId ? flowStore?.findNode(edge.data.familyParentId) : undefined
  const partnerNode = edge.data?.familyPartnerId ? flowStore?.findNode(edge.data.familyPartnerId) : undefined
  const childNode = edge.data?.familyChildId ? flowStore?.findNode(edge.data.familyChildId) : undefined
  const partnerPath = typeof document !== 'undefined' && edge.data?.familyPartnerEdgeId
    ? document.querySelector<SVGGeometryElement>(
      `.vue-flow__edge[data-id="${CSS.escape(edge.data.familyPartnerEdgeId)}"] .vue-flow__edge-path`
    )
    : undefined

  if (partnerPath && partnerPath.getTotalLength() > 0) {
    const midpoint = partnerPath.getPointAtLength(partnerPath.getTotalLength() / 2)
    centerX = midpoint.x
    startY = midpoint.y
  } else if (parentNode && childNode) {
    targetY = childNode.computedPosition.y
    if (partnerEdge) {
      centerX = (partnerEdge.sourceX + partnerEdge.targetX) / 2
      startY = (partnerEdge.sourceY + partnerEdge.targetY) / 2
    } else if (partnerNode) {
      const [leftNode, rightNode] = parentNode.computedPosition.x < partnerNode.computedPosition.x
        ? [parentNode, partnerNode]
        : [partnerNode, parentNode]
      centerX = (leftNode.computedPosition.x + leftNode.dimensions.width + rightNode.computedPosition.x) / 2
      startY = (leftNode.computedPosition.y + leftNode.dimensions.height / 2 +
        rightNode.computedPosition.y + rightNode.dimensions.height / 2) / 2
    } else {
      centerX = parentNode.computedPosition.x + parentNode.dimensions.width / 2
      startY = parentNode.computedPosition.y + parentNode.dimensions.height
    }
  }

  const routeY = startY === undefined ? edge.data?.routeY : startY + (targetY - startY) / 2
  if (centerX === undefined || startY === undefined || routeY === undefined) return ''

  const horizontalDirection = Math.sign(edge.targetX - centerX)
  if (!horizontalDirection) return `M ${centerX} ${startY} V ${targetY}`

  const cornerRadius = Math.min(10, Math.abs(edge.targetX - centerX) / 2, (targetY - routeY) / 2)
  return `M ${centerX} ${startY} V ${routeY - cornerRadius} Q ${centerX} ${routeY} ${centerX + horizontalDirection * cornerRadius} ${routeY} H ${edge.targetX - horizontalDirection * cornerRadius} Q ${edge.targetX} ${routeY} ${edge.targetX} ${routeY + cornerRadius} V ${targetY}`
}
</script>

<template>
  <div ref="graphFrame" class="graph-frame" @keydown.esc="closeContextMenu" @pointerleave="clearFamilyEdgeHover">
    <nav v-if="layout === 'vertical-family-tree' && branchPath.length > 1" class="branch-navigation" :aria-label="branchNavigationLabel">
      <template v-for="(personId, index) in branchPath" :key="personId">
        <button v-if="index < branchPath.length - 1" type="button" @click="emit('navigateBranch', personId)">{{ personLabels[personId] || personId }}</button>
        <span v-else>{{ personLabels[personId] || personId }}</span>
        <span v-if="index < branchPath.length - 1" class="branch-separator" aria-hidden="true">›</span>
      </template>
    </nav>
    <div class="relationship-filters">
      <span>{{ filtersLabel }}</span>
      <label v-for="type in relationshipTypes" :key="type">
        <input type="checkbox" :checked="!hiddenRelationshipTypes.includes(type)" @change="updateFilter(type, $event)">
        {{ relationshipLabels[type] || type.replaceAll('_', ' ') }}
      </label>
      <label>
        {{ focusHopsLabel }}
        <select :value="focusHops" @change="updateFocusHops">
          <option v-for="hops in [1, 2, 3, 4, 5]" :key="hops" :value="hops">{{ hops }}</option>
        </select>
      </label>
      <label>
        <input type="checkbox" :checked="showIsolatedPeople" @change="updateShowIsolatedPeople">
        {{ showIsolatedLabel }}
      </label>
    </div>
    <p v-if="showLargeGraphHint" class="graph-hint">{{ largeGraphHint }}</p>
    <VueFlow
      :key="`${layout}:${layout === 'vertical-family-tree' ? branchRootId : focused ? 'focused' : 'all'}:${layoutVersion}`"
      :nodes="graph.nodes"
      :edges="graph.edges"
      connection-mode="loose"
      :nodes-draggable="layout === 'network'"
      :edges-focusable="true"
      @init="onFlowInit"
      @connect-start="startRelationshipConnection"
      @connect="createRelationship"
      @connect-end="endRelationshipConnection"
      @node-drag-stop="saveNodePosition"
      @node-click="selectNode"
      @node-context-menu="openNodeContextMenu"
      @edge-click="selectFamilyEdge"
      @edge-mouse-enter="hoverFamilyEdge"
      @edge-mouse-leave="clearFamilyEdgeHover"
      @pane-click="deselectNode"
      @pane-context-menu="openContextMenu"
    >
      <template #edge-family-tree="edge">
        <BaseEdge
          :id="edge.id"
          :path="familyTreePath(edge)"
          :label="edge.label"
          :label-x="edge.data.routeX ?? (edge.sourceX + edge.targetX) / 2"
          :label-y="edge.data.routeY !== undefined ? edge.data.routeY - 12 : (edge.sourceY + edge.targetY) / 2 - 12"
          :marker-start="edge.markerStart"
          :marker-end="edge.markerEnd"
          :interaction-width="edge.interactionWidth"
          :style="edge.style"
        />
      </template>
      <template #edge-vertical-family-tree="edge">
        <BaseEdge
          :id="edge.id"
          :path="verticalFamilyTreePath(edge)"
          :label="edge.label"
          :label-x="edge.targetX"
          :label-y="edge.data.routeY"
          :marker-start="edge.markerStart"
          :marker-end="edge.markerEnd"
          :interaction-width="edge.interactionWidth"
          :style="edge.style"
        />
      </template>
      <template #node-default="{ data }">
        <button
          v-if="layout === 'vertical-family-tree' && data.hiddenBranchCount"
          class="node-branch"
          type="button"
          :aria-label="`${openBranchLabel}: ${data.label} (${data.hiddenBranchCount})`"
          :title="openBranchLabel"
          @mousedown.stop
          @click.stop="emit('openBranch', data.personId)"
        ><span /><span /></button>
        <Handle id="top" type="target" :position="Position.Top" />
        <Handle id="left" type="target" :position="Position.Left" />
        <span class="node-symbols">
          <span
            class="node-symbol node-gender"
            :class="`node-gender-${data.gender || 'unspecified'}`"
            :aria-label="data.gender || 'not specified'"
          >{{ genderSymbol(data.gender) }}</span>
          <span
            class="node-symbol"
            :class="`node-status-${data.livingStatus}`"
            :aria-label="data.livingStatus"
          >{{ livingStatusSymbol(data.livingStatus) }}</span>
        </span>
        <span class="node-label">{{ data.label }}</span>
        <Handle id="bottom" type="source" :position="Position.Bottom" />
        <Handle id="right" type="source" :position="Position.Right" />
      </template>
      <Background pattern-color="var(--color-border-strong)" :gap="24" />
      <MiniMap pannable zoomable />
      <Controls />
    </VueFlow>
    <div v-if="layout === 'network'" class="graph-actions">
      <button type="button" @click="rearrange">{{ rearrangeLabel }}</button>
    </div>
    <div
      v-if="contextMenuPosition"
      class="graph-context-menu"
      role="group"
      :aria-label="canvasMenuLabel"
      :style="contextMenuStyle"
    >
      <template v-if="contextPerson">
        <button type="button" :disabled="contextParentCount >= 2" :title="contextParentCount >= 2 ? relationshipLimitReachedLabel : undefined" @click="addRelatedPerson('parent')">{{ addParentLabel }}</button>
        <button type="button" @click="addRelatedPerson('child')">{{ addChildLabel }}</button>
        <button type="button" :disabled="contextHasSpouse" :title="contextHasSpouse ? relationshipLimitReachedLabel : undefined" @click="addRelatedPerson('spouse')">{{ addSpouseLabel }}</button>
        <div class="context-menu-divider" />
      </template>
      <button type="button" @click="emit('addPerson'); closeContextMenu()">{{ addPersonLabel }}</button>
      <button type="button" :disabled="people.length < 2" @click="addRelationshipFromContextMenu">{{ addRelationshipLabel }}</button>
    </div>
  </div>
</template>

<style scoped>
.graph-frame { position: relative; min-height: 480px; flex: 1; background: var(--color-bg); --vf-node-bg: var(--color-surface); --vf-node-text: var(--color-text); --vf-node-color: var(--color-border-strong); --vf-connection-path: var(--color-accent); --vf-handle: var(--color-accent); --vf-box-shadow: var(--color-accent-glow-12); }
.branch-navigation { position: absolute; z-index: 5; top: 12px; left: 50%; display: flex; align-items: center; gap: .45rem; max-width: calc(100% - 360px); padding: .45rem .7rem; transform: translateX(-50%); overflow: auto; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-text-muted); font-size: var(--font-size-caption); white-space: nowrap; }
.branch-navigation button { min-height: 24px; padding: 0; border: 0; background: transparent; color: var(--color-accent); }
.branch-navigation button:hover { text-decoration: underline; }
.branch-separator { color: var(--color-text-dim); }
:deep(.vue-flow) { background: var(--color-bg); }
:deep(.vue-flow__node) { display: flex; min-width: 140px; max-width: 220px; align-items: center; gap: .55rem; padding: .65rem .75rem; border: 1px solid var(--color-border-strong); border-radius: var(--radius-lg); background: var(--color-surface); color: var(--color-text); text-align: left; white-space: pre-line; box-shadow: var(--color-inset-highlight) 1px 1px 0 0 inset; transition: transform .45s ease, border-color var(--transition-fast), background var(--transition-fast); }
:deep(.vue-flow__node.new-node) { transition: border-color var(--transition-fast), background var(--transition-fast); }
:deep(.vue-flow__node.dragging) { transition: none; }
:deep(.node-symbols) { display: flex; flex: 0 0 1.1rem; flex-direction: column; align-items: center; gap: .2rem; }
:deep(.node-symbol) { display: grid; width: 1.1rem; height: 1.1rem; place-items: center; border-radius: 50%; font-size: var(--font-size-caption); font-weight: var(--font-weight-semibold); line-height: 1; }
:deep(.node-gender) { background: var(--color-accent-surface); color: var(--color-accent-bright); }
:deep(.node-gender-female) { background: #3b2632; color: #f0a3c6; }
:deep(.node-gender-male) { background: #1b3042; color: #8bc8ff; }
:deep(.node-gender-unspecified) { background: #3a3221; color: #f2c66d; }
:deep(.node-gender-other) { background: #2b3045; color: #b7a5ff; }
:deep(.node-status-living) { color: var(--color-terminal-ok); }
:deep(.node-status-deceased) { color: var(--color-text-muted); }
:deep(.node-status-unknown) { color: var(--color-text-dim); }
:deep(.node-label) { min-width: 0; overflow-wrap: anywhere; }
:deep(.vue-flow__node.selected) { border-color: var(--color-accent); background: var(--color-surface-elevated); }
:deep(.vue-flow__node.person-gender-female:not(.selected)) { border-color: #8a536b; }
:deep(.vue-flow__node.person-gender-male:not(.selected)) { border-color: #426b8a; }
:deep(.node-branch) { position: absolute; top: -19px; left: 50%; z-index: 5; display: flex; height: 15px; min-height: 15px; align-items: center; gap: 3px; padding: 2px 4px; transform: translateX(-50%); border: 0; border-radius: 3px; background: var(--color-surface-elevated); }
:deep(.node-branch span) { width: 12px; height: 8px; border: 1px solid var(--color-text-dim); border-radius: 2px; background: var(--color-border-strong); }
:deep(.node-branch:hover span) { border-color: var(--color-accent); background: var(--color-accent-surface); }
:deep(.vue-flow__node.filtered-out) { opacity: .5; }
:deep(.vue-flow__node.selectable:hover) { box-shadow: var(--color-inset-highlight) 1px 1px 0 0 inset; }
:deep(.vue-flow__handle) { width: 16px; height: 16px; border: 2px solid var(--color-surface); }
:deep(.vue-flow__node:not(.selected) .vue-flow__handle) { opacity: 0; pointer-events: none; }
:deep(.vue-flow__node:not(.selected):hover .vue-flow__handle), :deep(.vue-flow__node.selected .vue-flow__handle) { opacity: 1; pointer-events: auto; }
:deep(.vue-flow__edge-path) { transition: stroke-width var(--transition-fast); }
:deep(.vue-flow__edges:has(.vue-flow__edge:hover)), :deep(.vue-flow__edges:has(.vue-flow__edge.selected)), :deep(.vue-flow__edges:has(.vue-flow__edge:focus-visible)) { z-index: 3 !important; }
:deep(.vue-flow__edge.family-highlighted .vue-flow__edge-path) { stroke: var(--color-accent) !important; stroke-width: 3; }
:deep(.vue-flow__connection-path) { stroke-width: 2; }
:deep(.vue-flow__edge:hover .vue-flow__edge-path), :deep(.vue-flow__edge.selected .vue-flow__edge-path), :deep(.vue-flow__edge:focus-visible .vue-flow__edge-path) { stroke-width: 3; }
:deep(.vue-flow__edge-text), :deep(.vue-flow__edge-textbg) { opacity: 0; transition: opacity var(--transition-fast); }
:deep(.vue-flow__edge:hover .vue-flow__edge-text), :deep(.vue-flow__edge.selected .vue-flow__edge-text), :deep(.vue-flow__edge:focus-visible .vue-flow__edge-text), :deep(.vue-flow__edge:hover .vue-flow__edge-textbg), :deep(.vue-flow__edge.selected .vue-flow__edge-textbg), :deep(.vue-flow__edge:focus-visible .vue-flow__edge-textbg) { opacity: 1; }
:deep(.vue-flow__edge.updating .vue-flow__edge-path) { stroke: var(--color-accent) !important; }
:deep(.vue-flow__nodesselection-rect), :deep(.vue-flow__selection) { border: 1px dotted var(--color-accent-glow-55); background: var(--color-accent-glow-06); }
:deep(.vue-flow__edge-text) { fill: var(--color-text-muted); font-family: var(--font-sans); font-size: 12px; }
:deep(.vue-flow__edge-textbg) { fill: var(--color-bg); }
:deep(.vue-flow__controls) { overflow: hidden; border: 1px solid var(--color-border); border-radius: var(--radius-md); box-shadow: none; }
:deep(.vue-flow__controls-button) { width: 30px; min-width: 0; height: 30px; min-height: 0; padding: 0; border: 0; border-bottom: 1px solid var(--color-border); border-radius: 0; background: var(--color-surface); fill: var(--color-text); }
:deep(.vue-flow__controls-button:hover) { background: var(--color-hover-surface); }
:deep(.vue-flow__minimap) { border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface); }
:deep(.vue-flow__minimap-mask) { fill: var(--color-bg); fill-opacity: .65; }
:deep(.vue-flow__minimap-node) { fill: var(--color-accent-surface); stroke: var(--color-border-strong); }
.relationship-filters { position: absolute; z-index: 4; top: 12px; left: 12px; display: flex; max-width: 200px; max-height: 55%; flex-direction: column; gap: .4rem; padding: .75rem; overflow: auto; border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-surface); font-size: var(--font-size-caption); scrollbar-width: thin; }
.relationship-filters span { color: var(--color-text-heading-soft); font-size: var(--font-size-ui); font-weight: var(--font-weight-medium); }
.relationship-filters label { display: flex; align-items: center; gap: .5rem; color: var(--color-text-muted); }
.relationship-filters input { width: 16px; min-width: 16px; height: 16px; min-height: 16px; margin: 0; padding: 0; accent-color: var(--color-accent); }
.relationship-filters select { min-height: 30px; padding: .2rem .4rem; border: 1px solid var(--color-border); border-radius: var(--radius-sm); background: var(--color-bg); color: var(--color-text); }
.graph-actions { position: absolute; z-index: 4; top: 12px; right: 12px; }
.graph-actions button { min-height: 32px; padding: .3rem .6rem; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-text); font-size: var(--font-size-caption); }
.graph-context-menu { --context-menu-x: 0px; --context-menu-y: 0px; position: absolute; z-index: 6; top: var(--context-menu-y); left: var(--context-menu-x); display: grid; grid-template-columns: max-content; width: fit-content; max-width: calc(100vw - 16px); padding: .3rem; border: 1px solid var(--color-border-strong); border-radius: var(--radius-md); background: var(--color-surface-elevated); }
.graph-context-menu button { width: 100%; min-height: 36px; border: 0; border-radius: var(--radius-sm); background: transparent; text-align: left; white-space: nowrap; }
.graph-context-menu button:hover { background: var(--color-hover-surface); }
.graph-context-menu button:disabled { color: var(--color-text-dim); cursor: not-allowed; }
.graph-context-menu button:disabled:hover { background: transparent; }
.context-menu-divider { height: 1px; margin: .25rem .35rem; background: var(--color-border); }
.graph-hint { position: absolute; z-index: 3; top: 1rem; left: 50%; max-width: min(360px, calc(100% - 230px)); margin: 0; padding: .55rem .85rem; transform: translateX(-50%); border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: var(--color-surface); color: var(--color-text-muted); font-size: var(--font-size-caption); text-align: center; pointer-events: none; }
@media (max-width: 700px) { .graph-frame { min-height: 420px; }.relationship-filters { top: 8px; left: 8px; max-width: 160px; max-height: 45%; }.graph-hint { top: 8px; right: 8px; left: auto; max-width: calc(100% - 180px); transform: none; }:deep(.vue-flow__minimap) { display: none; } }
</style>
