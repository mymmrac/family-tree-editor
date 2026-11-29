<script setup lang="ts">
import { Background } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import { MiniMap } from '@vue-flow/minimap'
import { VueFlow } from '@vue-flow/core'
import { computed } from 'vue'
import type { Person, Relationship } from '../domain/family'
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
  filtersLabel: string
  largeGraphHint: string
  showLargeGraphHint: boolean
}>()

const emit = defineEmits<{
  (event: 'selectPerson', personId: string): void
  (event: 'toggleRelationshipType', type: string, checked: boolean): void
}>()

const graph = computed(() => toFamilyGraph(
  props.people,
  props.relationships,
  props.hiddenRelationshipTypes,
  type => props.relationshipLabels[type] || type.replaceAll('_', ' '),
  person => props.personLabels[person.id] || ''
))

function selectNode(event: { node: { id: string } }): void {
  emit('selectPerson', event.node.id)
}

function updateFilter(type: string, event: Event): void {
  emit('toggleRelationshipType', type, (event.target as HTMLInputElement).checked)
}
</script>

<template>
  <div class="graph-frame">
    <div class="relationship-filters">
      <span>{{ filtersLabel }}</span>
      <label v-for="type in relationshipTypes" :key="type">
        <input type="checkbox" :checked="!hiddenRelationshipTypes.includes(type)" @change="updateFilter(type, $event)">
        {{ relationshipLabels[type] || type.replaceAll('_', ' ') }}
      </label>
    </div>
    <p v-if="showLargeGraphHint" class="graph-hint">{{ largeGraphHint }}</p>
    <VueFlow :key="focused ? selectedPersonId : 'all'" :nodes="graph.nodes" :edges="graph.edges" fit-view-on-init @node-click="selectNode">
      <Background pattern-color="#252525" :gap="24" />
      <MiniMap pannable zoomable />
      <Controls />
    </VueFlow>
  </div>
</template>

<style scoped>
.graph-frame { position: relative; flex: 1; min-height: 480px; }
:deep(.vue-flow) { background: #050505; }
:deep(.vue-flow__node) { background: #090909; border: 1px solid #777; color: #fff; padding: .8rem 1rem; border-radius: 2px; min-width: 120px; text-align: center; }
:deep(.vue-flow__edge-text) { fill: #ddd; font-size: 10px; }
:deep(.vue-flow__edge-textbg) { fill: #000; }
.relationship-filters { position: absolute; z-index: 4; left: 10px; top: 10px; max-width: 190px; max-height: 55%; overflow: auto; padding: .55rem; border: 1px solid #333; background: #050505ef; display: flex; flex-direction: column; gap: .35rem; font-size: .72rem; }
.relationship-filters span { font-weight: 700; }
.relationship-filters label { display: flex; gap: .4rem; align-items: center; }
.relationship-filters input { padding: 0; }
.graph-hint { position: absolute; z-index: 3; left: 50%; top: 1rem; transform: translateX(-50%); max-width: 300px; margin: 0; padding: .5rem .7rem; border: 1px solid #333; background: #050505; color: #bbb; font-size: .74rem; text-align: center; pointer-events: none; }
</style>