import { MarkerType, type Edge, type Node, type XYPosition } from '@vue-flow/core'
import type { Person, Relationship } from '../domain/family'
import { selectVerticalFamilyTreeBranch, verticalFamilyTreeRelationships } from './vertical-family-tree'

export const relationshipStyles: Record<string, { directed: boolean; style?: Record<string, string> }> = {
  biological_parent: { directed: true },
  adoptive_parent: { directed: true, style: { strokeDasharray: '6 4' } },
  foster_parent: { directed: true, style: { strokeDasharray: '2 4' } },
  step_parent: { directed: true, style: { strokeDasharray: '6 4' } },
  guardian: { directed: true, style: { strokeDasharray: '2 4' } },
  godparent: { directed: true, style: { strokeDasharray: '2 4' } },
  sibling: { directed: false },
  half_sibling: { directed: false, style: { strokeDasharray: '6 4' } },
  step_sibling: { directed: false, style: { strokeDasharray: '2 4' } },
  spouse: { directed: false },
  former_spouse: { directed: false, style: { strokeDasharray: '6 4' } },
  partner: { directed: false },
  custom: { directed: true }
}

// Colors come from theme tokens (see main.css) so light and dark modes can tune them.
const relationshipTypeColors: Record<string, string> = {
  biological_parent: 'var(--color-edge-biological-parent)',
  adoptive_parent: 'var(--color-edge-adoptive-parent)',
  foster_parent: 'var(--color-edge-foster-parent)',
  step_parent: 'var(--color-edge-step-parent)',
  guardian: 'var(--color-edge-guardian)',
  godparent: 'var(--color-edge-godparent)',
  sibling: 'var(--color-edge-sibling)',
  half_sibling: 'var(--color-edge-half-sibling)',
  step_sibling: 'var(--color-edge-step-sibling)',
  spouse: 'var(--color-edge-spouse)',
  former_spouse: 'var(--color-edge-former-spouse)',
  partner: 'var(--color-edge-partner)',
  custom: 'var(--color-edge-custom)'
}

function relationshipEdgeColors(relationships: Relationship[]): Map<string, string> {
  const colors = new Map<string, string>()

  for (const relationship of relationships) {
    const relationshipTypeColor = relationshipTypeColors[relationship.relationshipType]
    if (relationshipTypeColor) {
      colors.set(relationship.id, relationshipTypeColor)
      continue
    }

    let hash = 2166136261
    for (const character of relationship.relationshipType) {
      hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
    }

    const hue = ((hash >>> 0) / 0x100000000) * 360
    colors.set(relationship.id, `hsl(${hue} 72% 62%)`)
  }

  return colors
}

export function peopleWithinRelationshipHops(
  people: Person[], relationships: Relationship[], focusPersonId: string, hops: number, hiddenTypes: string[] = []
): Person[] {
  const peopleById = new Map(people.map(person => [person.id, person]))
  if (!peopleById.has(focusPersonId)) return []

  const adjacency = new Map<string, string[]>()
  for (const relationship of relationships) {
    if (hiddenTypes.includes(relationship.relationshipType) ||
      !peopleById.has(relationship.sourcePersonId) || !peopleById.has(relationship.targetPersonId)) continue

    adjacency.set(relationship.sourcePersonId, [...(adjacency.get(relationship.sourcePersonId) || []), relationship.targetPersonId])
    adjacency.set(relationship.targetPersonId, [...(adjacency.get(relationship.targetPersonId) || []), relationship.sourcePersonId])
  }

  const maxHops = Number.isFinite(hops) ? Math.max(0, Math.floor(hops)) : 0
  const distances = new Map([[focusPersonId, 0]])
  const queue = [focusPersonId]
  for (let index = 0; index < queue.length; index++) {
    const personId = queue[index]
    const distance = distances.get(personId) || 0
    if (distance >= maxHops) continue

    for (const connectedPersonId of adjacency.get(personId) || []) {
      if (distances.has(connectedPersonId)) continue
      distances.set(connectedPersonId, distance + 1)
      queue.push(connectedPersonId)
    }
  }

  return [peopleById.get(focusPersonId)!, ...people.filter(person => person.id !== focusPersonId && distances.has(person.id))]
}

export function retainUnchangedGraphPeople(
  previous: Person[] | undefined, next: Person[], personLabel: (person: Person) => string
): Person[] {
  if (!previous || previous.length !== next.length) return next

  const isUnchanged = next.every((person, index) => {
    const previousPerson = previous[index]
    return previousPerson.id === person.id && personLabel(previousPerson) === personLabel(person) &&
      previousPerson.gender === person.gender && previousPerson.livingStatus === person.livingStatus
  })

  return isUnchanged ? previous : next
}

function layoutPositions(
  people: Person[], relationships: Relationship[], savedPositions: Record<string, XYPosition>, layoutSeed: number
): Map<string, XYPosition> {
  const positions = new Map<string, XYPosition>()
  const lockedIds = new Set<string>()
  const adjacency = new Map<string, string[]>()

  for (const person of people) {
    const savedPosition = savedPositions[person.id]
    if (savedPosition) {
      positions.set(person.id, { ...savedPosition })
      lockedIds.add(person.id)
    }
  }

  for (const relationship of relationships) {
    adjacency.set(relationship.sourcePersonId, [...(adjacency.get(relationship.sourcePersonId) || []), relationship.targetPersonId])
    adjacency.set(relationship.targetPersonId, [...(adjacency.get(relationship.targetPersonId) || []), relationship.sourcePersonId])
  }

  people.forEach((person, index) => {
    if (positions.has(person.id)) return

    const nearby = (adjacency.get(person.id) || []).map(personId => positions.get(personId)).filter((position): position is XYPosition => Boolean(position))
    if (nearby.length) {
      const offset = index * 2.399 + layoutSeed * Math.PI / 4
      positions.set(person.id, {
        x: nearby.reduce((total, position) => total + position.x, 0) / nearby.length + Math.cos(offset) * 190,
        y: nearby.reduce((total, position) => total + position.y, 0) / nearby.length + Math.sin(offset) * 190
      })
      return
    }

    const angle = index * 2.399 + layoutSeed * Math.PI / 4
    const radius = 260 * Math.sqrt(index + 1)
    positions.set(person.id, {
      x: 600 + layoutSeed * 37 + Math.cos(angle) * radius,
      y: 400 - layoutSeed * 23 + Math.sin(angle) * radius
    })
  })

  const peopleById = new Map(people.map(person => [person.id, person]))
  for (let iteration = 0; iteration < 48; iteration++) {
    const forces = new Map<string, XYPosition>()
    const center = [...positions.values()].reduce((total, position) => ({ x: total.x + position.x, y: total.y + position.y }), { x: 0, y: 0 })
    center.x /= Math.max(positions.size, 1)
    center.y /= Math.max(positions.size, 1)

    for (const person of people) {
      if (lockedIds.has(person.id)) continue
      const position = positions.get(person.id)!
      let x = (center.x - position.x) * 0.002
      let y = (center.y - position.y) * 0.002

      for (const other of people) {
        if (other.id === person.id) continue
        const otherPosition = positions.get(other.id)!
        const dx = position.x - otherPosition.x
        const dy = position.y - otherPosition.y
        const distanceSquared = Math.max(dx * dx + dy * dy, 1)
        const strength = 30000 / (distanceSquared * Math.sqrt(distanceSquared))
        x += dx * strength
        y += dy * strength
      }

      for (const connectedPersonId of adjacency.get(person.id) || []) {
        if (!peopleById.has(connectedPersonId)) continue
        const connectedPosition = positions.get(connectedPersonId)!
        const dx = connectedPosition.x - position.x
        const dy = connectedPosition.y - position.y
        const distance = Math.max(Math.hypot(dx, dy), 1)
        const strength = (distance - 300) * 0.022 / distance
        x += dx * strength
        y += dy * strength
      }

      forces.set(person.id, { x, y })
    }

    const movementLimit = 12 - iteration * 0.22
    for (const [personId, force] of forces) {
      const magnitude = Math.max(Math.hypot(force.x, force.y), 1)
      const scale = Math.min(magnitude, movementLimit) / magnitude
      const position = positions.get(personId)!
      positions.set(personId, { x: position.x + force.x * scale, y: position.y + force.y * scale })
    }
  }

  separateOverlappingPositions(people, positions, lockedIds)

  return positions
}

function separateOverlappingPositions(
  people: Person[], positions: Map<string, XYPosition>, lockedIds: Set<string>
): void {
  const horizontalSpacing = nodeWidth + 24
  const verticalSpacing = nodeHeight + 24

  for (let iteration = 0; iteration < people.length * 8; iteration++) {
    let hasOverlaps = false

    for (let index = 0; index < people.length; index++) {
      const person = people[index]
      const position = positions.get(person.id)!

      for (let otherIndex = index + 1; otherIndex < people.length; otherIndex++) {
        const other = people[otherIndex]
        if (lockedIds.has(person.id) && lockedIds.has(other.id)) continue

        const otherPosition = positions.get(other.id)!
        const deltaX = otherPosition.x - position.x
        const deltaY = otherPosition.y - position.y
        const overlapX = horizontalSpacing - Math.abs(deltaX)
        const overlapY = verticalSpacing - Math.abs(deltaY)
        if (overlapX <= 0 || overlapY <= 0) continue

        hasOverlaps = true
        const directionX = deltaX === 0 ? (person.id < other.id ? -1 : 1) : Math.sign(deltaX)
        const directionY = deltaY === 0 ? (person.id < other.id ? -1 : 1) : Math.sign(deltaY)

        if (overlapX < overlapY) {
          const firstMovement = lockedIds.has(person.id) ? 0 : lockedIds.has(other.id) ? -overlapX : -overlapX / 2
          const secondMovement = lockedIds.has(other.id) ? 0 : lockedIds.has(person.id) ? overlapX : overlapX / 2
          position.x += directionX * firstMovement
          otherPosition.x += directionX * secondMovement
        } else {
          const firstMovement = lockedIds.has(person.id) ? 0 : lockedIds.has(other.id) ? -overlapY : -overlapY / 2
          const secondMovement = lockedIds.has(other.id) ? 0 : lockedIds.has(person.id) ? overlapY : overlapY / 2
          position.y += directionY * firstMovement
          otherPosition.y += directionY * secondMovement
        }
      }
    }

    if (!hasOverlaps) break
  }

  const orderedPeople = [
    ...people.filter(person => lockedIds.has(person.id)),
    ...people.filter(person => !lockedIds.has(person.id))
  ]
  const placedPeople: Person[] = []
  for (const person of orderedPeople) {
    const position = positions.get(person.id)!
    if (!lockedIds.has(person.id)) {
      while (placedPeople.some(other => {
        const otherPosition = positions.get(other.id)!
        return horizontalSpacing > Math.abs(position.x - otherPosition.x) &&
          verticalSpacing > Math.abs(position.y - otherPosition.y)
      })) {
        position.y += verticalSpacing
      }
    }

    placedPeople.push(person)
  }
}

type HandleSide = 'top' | 'left' | 'bottom' | 'right'

type RoutedEdge = {
  source: string
  target: string
  sourceHandle: HandleSide
  targetHandle: HandleSide
  start: XYPosition
  end: XYPosition
  cost: number
}

const handleSides: HandleSide[] = ['top', 'left', 'bottom', 'right']
const handleNormals: Record<HandleSide, XYPosition> = {
  top: { x: 0, y: -1 },
  left: { x: -1, y: 0 },
  bottom: { x: 0, y: 1 },
  right: { x: 1, y: 0 }
}
const nodeWidth = 220
const nodeHeight = 64
const horizontalGenerationSpacing = 380
const parentRelationshipTypes = new Set(['biological_parent', 'adoptive_parent', 'foster_parent', 'step_parent'])
const partnerRelationshipTypes = new Set(['spouse', 'former_spouse', 'partner'])

function personCardHeight(person: Person, personLabel: (person: Person) => string): number {
  const labelLines = personLabel(person).split('\n').reduce((count, line) => count + Math.max(1, Math.ceil(line.length / 18)), 0)
  return Math.max(nodeHeight, labelLines * 23 + 24)
}

function familyTreePositions(
  people: Person[], relationships: Relationship[], householdLanes = true,
  personLabel: (person: Person) => string = person => [person.givenName, person.familyName].filter(Boolean).join(' ') || 'Unnamed person'
): Map<string, XYPosition> {
  const parents = new Map(people.map(person => [person.id, person.id]))
  const findRoot = (personId: string): string => {
    const parentId = parents.get(personId)
    if (!parentId || parentId === personId) return personId

    const rootId = findRoot(parentId)
    parents.set(personId, rootId)
    return rootId
  }

  const mergeGroups = (firstPersonId: string, secondPersonId: string): boolean => {
    const firstRoot = findRoot(firstPersonId)
    const secondRoot = findRoot(secondPersonId)
    if (firstRoot === secondRoot) return false

    parents.set(secondRoot, firstRoot)
    return true
  }

  for (const relationship of relationships) {
    if (relationshipStyles[relationship.relationshipType]?.directed !== false) continue

    mergeGroups(relationship.sourcePersonId, relationship.targetPersonId)
  }

  const parentRelationships = relationships.filter(relationship => parentRelationshipTypes.has(relationship.relationshipType))
  let mergedParentGroups = true
  while (mergedParentGroups) {
    mergedParentGroups = false
    const parentGroupsByChild = new Map<string, string[]>()

    for (const relationship of parentRelationships) {
      const parentGroup = findRoot(relationship.sourcePersonId)
      const childGroup = findRoot(relationship.targetPersonId)
      if (parentGroup === childGroup) continue

      const childParentGroups = parentGroupsByChild.get(childGroup) || []
      if (!childParentGroups.includes(parentGroup)) childParentGroups.push(parentGroup)
      parentGroupsByChild.set(childGroup, childParentGroups)
    }

    for (const childParentGroups of parentGroupsByChild.values()) {
      const firstParentGroup = childParentGroups[0]
      for (const parentGroup of childParentGroups.slice(1)) {
        if (mergeGroups(firstParentGroup, parentGroup)) mergedParentGroups = true
      }
    }
  }

  const groups = [...new Set(people.map(person => findRoot(person.id)))]
  const outgoing = new Map(groups.map(group => [group, [] as string[]]))
  const incomingCount = new Map(groups.map(group => [group, 0]))
  const parentLinks = new Set<string>()

  for (const relationship of parentRelationships) {
    const parentGroup = findRoot(relationship.sourcePersonId)
    const childGroup = findRoot(relationship.targetPersonId)
    const linkKey = `${parentGroup}:${childGroup}`
    if (parentGroup === childGroup || parentLinks.has(linkKey)) continue

    parentLinks.add(linkKey)
    outgoing.get(parentGroup)?.push(childGroup)
    incomingCount.set(childGroup, (incomingCount.get(childGroup) || 0) + 1)
  }

  const generations = new Map(groups.map(group => [group, 0]))
  const ready = groups.filter(group => incomingCount.get(group) === 0)
  for (let index = 0; index < ready.length; index++) {
    const parentGroup = ready[index]
    for (const childGroup of outgoing.get(parentGroup) || []) {
      generations.set(childGroup, Math.max(generations.get(childGroup) || 0, (generations.get(parentGroup) || 0) + 1))
      const remainingParents = (incomingCount.get(childGroup) || 0) - 1
      incomingCount.set(childGroup, remainingParents)
      if (remainingParents === 0) ready.push(childGroup)
    }
  }

  const unresolvedGroups = groups.filter(group => (incomingCount.get(group) || 0) > 0)
  if (unresolvedGroups.length) {
    const nextGeneration = Math.max(...generations.values()) + 1
    for (const group of unresolvedGroups) generations.set(group, nextGeneration)
  }

  const positions = new Map<string, XYPosition>()
  const relatedPeople = new Set(relationships.flatMap(relationship => [relationship.sourcePersonId, relationship.targetPersonId]))
  const peopleById = new Map(people.map(person => [person.id, person]))
  const peopleByGroup = new Map<string, Person[]>()
  for (const person of people) {
    const group = findRoot(person.id)
    const groupPeople = peopleByGroup.get(group) || []
    groupPeople.push(person)
    peopleByGroup.set(group, groupPeople)
  }

  const relationshipOrder = new Map<string, { personId: string; priority: number; index: number }[]>()
  relationships.forEach((relationship, index) => {
    if (relationshipStyles[relationship.relationshipType]?.directed !== false) return

    const priority = ['spouse', 'former_spouse', 'partner'].includes(relationship.relationshipType) ? 0 : 1
    relationshipOrder.set(relationship.sourcePersonId, [
      ...(relationshipOrder.get(relationship.sourcePersonId) || []),
      { personId: relationship.targetPersonId, priority, index }
    ])
    relationshipOrder.set(relationship.targetPersonId, [
      ...(relationshipOrder.get(relationship.targetPersonId) || []),
      { personId: relationship.sourcePersonId, priority, index }
    ])
  })

  const orderedPeople: Person[] = []
  for (const group of groups) {
    const groupPeople = peopleByGroup.get(group) || []
    const groupIds = new Set(groupPeople.map(person => person.id))
    const visited = new Set<string>()

    for (const person of groupPeople) {
      if (visited.has(person.id)) continue

      const stack = [person.id]
      while (stack.length) {
        const personId = stack.pop()!
        if (visited.has(personId)) continue

        visited.add(personId)
        orderedPeople.push(peopleById.get(personId)!)
        const relatedPeople = (relationshipOrder.get(personId) || [])
          .filter(relationship => groupIds.has(relationship.personId) && !visited.has(relationship.personId))
          .sort((first, second) => first.priority - second.priority || first.index - second.index)
        for (let index = relatedPeople.length - 1; index >= 0; index--) {
          stack.push(relatedPeople[index].personId)
        }
      }
    }
  }

  const rightmostGeneration = Math.max(0, ...people
    .filter(person => relatedPeople.has(person.id))
    .map(person => generations.get(findRoot(person.id)) || 0))
  const isolatedColumn = relatedPeople.size ? rightmostGeneration + 1 : 0
  // Park groups with no relationships at all in their own column, right of the tree.
  for (const group of groups) {
    const groupPeople = peopleByGroup.get(group) || []
    if (groupPeople.length && groupPeople.every(person => !relatedPeople.has(person.id))) {
      generations.set(group, isolatedColumn)
    }
  }
  const peopleByGeneration = new Map<number, Person[]>()

  for (const person of orderedPeople) {
    const generation = relatedPeople.has(person.id) ? generations.get(findRoot(person.id)) || 0 : isolatedColumn
    const generationPeople = peopleByGeneration.get(generation) || []
    generationPeople.push(person)
    peopleByGeneration.set(generation, generationPeople)
  }

  if (!householdLanes) {
    for (const [generation, generationPeople] of peopleByGeneration) {
      const firstRow = -(generationPeople.length - 1) * 60
      generationPeople.forEach((person, row) => {
        positions.set(person.id, { x: generation * 300, y: firstRow + row * 120 })
      })
    }

    return positions
  }

  const householdParents = new Map(people.map(person => [person.id, person.id]))
  const findHouseholdRoot = (personId: string): string => {
    const parentId = householdParents.get(personId)
    if (!parentId || parentId === personId) return personId

    const rootId = findHouseholdRoot(parentId)
    householdParents.set(personId, rootId)
    return rootId
  }

  for (const relationship of relationships) {
    if (!partnerRelationshipTypes.has(relationship.relationshipType)) continue

    const sourceRoot = findHouseholdRoot(relationship.sourcePersonId)
    const targetRoot = findHouseholdRoot(relationship.targetPersonId)
    if (sourceRoot !== targetRoot) householdParents.set(targetRoot, sourceRoot)
  }

  const householdPeople = new Map<string, Person[]>()
  for (const person of orderedPeople) {
    const root = findHouseholdRoot(person.id)
    const members = householdPeople.get(root) || []
    members.push(person)
    householdPeople.set(root, members)
  }

  const householdsByGroup = new Map<string, string[]>()
  for (const person of orderedPeople) {
    const group = findRoot(person.id)
    const household = findHouseholdRoot(person.id)
    const households = householdsByGroup.get(group) || []
    if (!households.includes(household)) households.push(household)
    householdsByGroup.set(group, households)
  }

  const householdGap = 60
  const partnerGap = 20
  const cardHeights = new Map<string, number>()
  for (const person of people) {
    cardHeights.set(person.id, personCardHeight(person, personLabel))
  }
  const householdHeight = new Map<string, number>()
  for (const [household, members] of householdPeople) {
    householdHeight.set(household, members.reduce((total, person) => total + (cardHeights.get(person.id) || nodeHeight), 0) +
      Math.max(0, members.length - 1) * partnerGap)
  }

  const groupHeightForPeople = new Map<string, number>()
  for (const group of groups) {
    const households = householdsByGroup.get(group) || []
    groupHeightForPeople.set(group, households.reduce((total, household) => total + (householdHeight.get(household) || nodeHeight), 0) +
      Math.max(0, households.length - 1) * householdGap)
  }

  const groupChildren = new Map(groups.map(group => [group, [] as string[]]))
  const childGroups = new Set<string>()
  for (const parentGroup of groups) {
    for (const childGroup of outgoing.get(parentGroup) || []) {
      if ((generations.get(childGroup) || 0) <= (generations.get(parentGroup) || 0)) continue

      groupChildren.get(parentGroup)?.push(childGroup)
      childGroups.add(childGroup)
    }
  }

  const groupHeight = new Map<string, number>()
  const personStep = 96
  const familyGap = 88
  const groupsByDepth = [...groups].sort((first, second) =>
    (generations.get(second) || 0) - (generations.get(first) || 0)
  )

  for (const group of groupsByDepth) {
    const ownHeight = groupHeightForPeople.get(group) || personStep
    const children = groupChildren.get(group) || []
    const childrenHeight = children.reduce((total, child) => total + (groupHeight.get(child) || personStep), 0) +
      Math.max(0, children.length - 1) * familyGap
    groupHeight.set(group, Math.max(ownHeight, childrenHeight))
  }

  const placeGroup = (group: string, top: number): void => {
    const households = householdsByGroup.get(group) || []
    const children = groupChildren.get(group) || []
    const height = groupHeight.get(group) || personStep
    const ownHeight = groupHeightForPeople.get(group) || personStep
    const ownTop = top + (height - ownHeight) / 2
    const generation = generations.get(group) || 0

    let householdTop = ownTop
    for (const household of households) {
      let personTop = householdTop
      for (const person of householdPeople.get(household) || []) {
        positions.set(person.id, { x: generation * horizontalGenerationSpacing, y: personTop })
        personTop += (cardHeights.get(person.id) || nodeHeight) + partnerGap
      }
      householdTop += (householdHeight.get(household) || nodeHeight) + householdGap
    }

    const childrenHeight = children.reduce((total, child) => total + (groupHeight.get(child) || personStep), 0) +
      Math.max(0, children.length - 1) * familyGap
    let childTop = top + (height - childrenHeight) / 2
    for (const child of children) {
      placeGroup(child, childTop)
      childTop += (groupHeight.get(child) || personStep) + familyGap
    }
  }

  let rootTop = 0
  for (const group of groups) {
    if (childGroups.has(group)) continue

    placeGroup(group, rootTop)
    rootTop += (groupHeight.get(group) || personStep) + familyGap
  }

  // Keep groups left without a usable parent path visible in their generation column.
  for (const [generation, generationPeople] of peopleByGeneration) {
    const unplacedPeople = generationPeople.filter(person => !positions.has(person.id))
    unplacedPeople.forEach((person, index) => {
      positions.set(person.id, { x: generation * horizontalGenerationSpacing, y: rootTop + index * personStep })
    })
    if (unplacedPeople.length) rootTop += unplacedPeople.length * personStep + familyGap
  }

  return positions
}

function verticalFamilyTreePositions(people: Person[], relationships: Relationship[]): Map<string, XYPosition> {
  const horizontalPositions = familyTreePositions(people, relationships, false)
  const positions = new Map<string, XYPosition>()

  for (const [personId, position] of horizontalPositions) {
    positions.set(personId, { x: position.y * 2.1, y: position.x * 0.6 })
  }

  return positions
}

function verticalFamilyTreeEdgeRoutes(
  relationships: Relationship[], allRelationships: Relationship[], positions: Map<string, XYPosition>
): Map<string, {
  familyCenterX: number
  familyStartY: number
  routeY: number
  familyParentId: string
  familyPartnerId?: string
  familyPartnerEdgeId?: string
  familyChildId: string
}> {
  const parentIdsByChild = new Map<string, string[]>()
  const partnerIdsByPerson = new Map<string, Set<string>>()

  for (const relationship of allRelationships) {
    if (parentRelationshipTypes.has(relationship.relationshipType)) {
      const parentIds = parentIdsByChild.get(relationship.targetPersonId) || []
      parentIds.push(relationship.sourcePersonId)
      parentIdsByChild.set(relationship.targetPersonId, parentIds)
    }
    if (['spouse', 'former_spouse', 'partner'].includes(relationship.relationshipType)) {
      const sourcePartners = partnerIdsByPerson.get(relationship.sourcePersonId) || new Set<string>()
      const targetPartners = partnerIdsByPerson.get(relationship.targetPersonId) || new Set<string>()
      sourcePartners.add(relationship.targetPersonId)
      targetPartners.add(relationship.sourcePersonId)
      partnerIdsByPerson.set(relationship.sourcePersonId, sourcePartners)
      partnerIdsByPerson.set(relationship.targetPersonId, targetPartners)
    }
  }

  const routes = new Map<string, {
    familyCenterX: number
    familyStartY: number
    routeY: number
    familyParentId: string
    familyPartnerId?: string
    familyPartnerEdgeId?: string
    familyChildId: string
  }>()
  for (const relationship of relationships) {
    if (!parentRelationshipTypes.has(relationship.relationshipType)) continue
    const parentPosition = positions.get(relationship.sourcePersonId)
    const childPosition = positions.get(relationship.targetPersonId)
    if (!parentPosition || !childPosition) continue

    const coParentId = (parentIdsByChild.get(relationship.targetPersonId) || []).find(parentId =>
      parentId !== relationship.sourcePersonId && partnerIdsByPerson.get(relationship.sourcePersonId)?.has(parentId) && positions.has(parentId)
    )
    const coParentPosition = coParentId ? positions.get(coParentId) : undefined
    const partnerRelationship = coParentId
      ? allRelationships.find(candidate =>
        ['spouse', 'former_spouse', 'partner'].includes(candidate.relationshipType) &&
        ((candidate.sourcePersonId === relationship.sourcePersonId && candidate.targetPersonId === coParentId) ||
          (candidate.targetPersonId === relationship.sourcePersonId && candidate.sourcePersonId === coParentId)))
      : undefined
    const familyCenterX = coParentPosition
      ? (parentPosition.x + coParentPosition.x + nodeWidth) / 2
      : parentPosition.x + nodeWidth / 2
    const familyStartY = coParentPosition
      ? parentPosition.y + nodeHeight / 2
      : parentPosition.y + nodeHeight
    if (childPosition.y <= familyStartY) continue

    routes.set(relationship.id, {
      familyCenterX,
      familyStartY,
      routeY: familyStartY + (childPosition.y - familyStartY) / 2,
      familyParentId: relationship.sourcePersonId,
      ...(coParentId ? { familyPartnerId: coParentId } : {}),
      ...(partnerRelationship ? { familyPartnerEdgeId: partnerRelationship.id } : {}),
      familyChildId: relationship.targetPersonId
    })
  }

  return routes
}

function handlePosition(position: XYPosition, side: HandleSide): XYPosition {
  switch (side) {
    case 'top': return { x: position.x + nodeWidth / 2, y: position.y }
    case 'left': return { x: position.x, y: position.y + nodeHeight / 2 }
    case 'bottom': return { x: position.x + nodeWidth / 2, y: position.y + nodeHeight }
    case 'right': return { x: position.x + nodeWidth, y: position.y + nodeHeight / 2 }
  }
}

function edgeHandleChoices(source: string, target: string, positions: Map<string, XYPosition>): RoutedEdge[] {
  const sourcePosition = positions.get(source)!
  const targetPosition = positions.get(target)!
  const sourceCenter = { x: sourcePosition.x + nodeWidth / 2, y: sourcePosition.y + nodeHeight / 2 }
  const targetCenter = { x: targetPosition.x + nodeWidth / 2, y: targetPosition.y + nodeHeight / 2 }
  const deltaX = targetCenter.x - sourceCenter.x
  const deltaY = targetCenter.y - sourceCenter.y
  const centerDistance = Math.max(Math.hypot(deltaX, deltaY), 1)
  const towardTarget = { x: deltaX / centerDistance, y: deltaY / centerDistance }
  const towardSource = { x: -towardTarget.x, y: -towardTarget.y }
  const choices: RoutedEdge[] = []

  for (const sourceHandle of handleSides) {
    for (const targetHandle of handleSides) {
      const start = handlePosition(sourcePosition, sourceHandle)
      const end = handlePosition(targetPosition, targetHandle)
      const sourceAlignment = Math.max(0, handleNormals[sourceHandle].x * towardTarget.x + handleNormals[sourceHandle].y * towardTarget.y)
      const targetAlignment = Math.max(0, handleNormals[targetHandle].x * towardSource.x + handleNormals[targetHandle].y * towardSource.y)
      choices.push({
        source,
        target,
        sourceHandle,
        targetHandle,
        start,
        end,
        cost: Math.hypot(end.x - start.x, end.y - start.y) + (2 - sourceAlignment - targetAlignment) * 120
      })
    }
  }

  return choices
}

function segmentsCross(first: RoutedEdge, second: RoutedEdge): boolean {
  const firstOrientation = (first.end.x - first.start.x) * (second.start.y - first.start.y) -
    (first.end.y - first.start.y) * (second.start.x - first.start.x)
  const secondOrientation = (first.end.x - first.start.x) * (second.end.y - first.start.y) -
    (first.end.y - first.start.y) * (second.end.x - first.start.x)
  const thirdOrientation = (second.end.x - second.start.x) * (first.start.y - second.start.y) -
    (second.end.y - second.start.y) * (first.start.x - second.start.x)
  const fourthOrientation = (second.end.x - second.start.x) * (first.end.y - second.start.y) -
    (second.end.y - second.start.y) * (first.end.x - second.start.x)

  return firstOrientation * secondOrientation < 0 && thirdOrientation * fourthOrientation < 0
}

function chooseEdgeHandles(
  relationships: Relationship[], positions: Map<string, XYPosition>
): Map<string, Pick<RoutedEdge, 'sourceHandle' | 'targetHandle'>> {
  const choices = relationships.map(relationship =>
    edgeHandleChoices(relationship.sourcePersonId, relationship.targetPersonId, positions))
  const routedEdges = choices.map(edgeChoices => edgeChoices[0])
  const crossingPenalty = 2000

  for (let iteration = 0; iteration < 3; iteration++) {
    for (let edgeIndex = 0; edgeIndex < routedEdges.length; edgeIndex++) {
      const relationship = relationships[edgeIndex]
      let bestChoice = routedEdges[edgeIndex]
      let bestCost = Number.POSITIVE_INFINITY

      for (const candidate of choices[edgeIndex]) {
        const crossingCount = routedEdges.reduce((count, other, otherIndex) => {
          if (otherIndex === edgeIndex || other.source === relationship.sourcePersonId || other.source === relationship.targetPersonId ||
            other.target === relationship.sourcePersonId || other.target === relationship.targetPersonId) return count
          return count + Number(segmentsCross(candidate, other))
        }, 0)
        const candidateCost = candidate.cost + crossingCount * crossingPenalty
        if (candidateCost >= bestCost) continue
        bestChoice = candidate
        bestCost = candidateCost
      }

      routedEdges[edgeIndex] = bestChoice
    }
  }

  return new Map(relationships.map((relationship, index) => [relationship.id, {
    sourceHandle: routedEdges[index].sourceHandle,
    targetHandle: routedEdges[index].targetHandle
  }]))
}

function familyTreeEdgeRoutes(
  relationships: Relationship[], positions: Map<string, XYPosition>, maxCardHeight = nodeHeight
): Map<string, {
  sourceHandle: HandleSide
  targetHandle: HandleSide
  routeX?: number
  routeY?: number
}> {
  const generationLanes = new Map<number, number>()
  const adjacentGapCounts = new Map<string, number>()
  const adjacentRelationshipsByGap = new Map<string, Relationship[]>()
  const adjacentLaneByRelationship = new Map<string, number>()
  const routes = new Map<string, {
    sourceHandle: HandleSide
    targetHandle: HandleSide
    routeX?: number
    routeY?: number
  }>()
  const { topRouteY, bottomRouteY } = [...positions.values()].reduce((bounds, position) => ({
    topRouteY: Math.min(bounds.topRouteY, position.y),
    bottomRouteY: Math.max(bounds.bottomRouteY, position.y)
  }), { topRouteY: Number.POSITIVE_INFINITY, bottomRouteY: Number.NEGATIVE_INFINITY })
  const topRoute = topRouteY - 48
  const bottomRoute = bottomRouteY + maxCardHeight + 48
  let longRouteCount = 0

  for (const relationship of relationships) {
    const sourcePosition = positions.get(relationship.sourcePersonId)
    const targetPosition = positions.get(relationship.targetPersonId)
    if (!sourcePosition || !targetPosition) continue

    if (sourcePosition.x === targetPosition.x || Math.abs(targetPosition.x - sourcePosition.x) > horizontalGenerationSpacing) continue

    const gapKey = `${Math.min(sourcePosition.x, targetPosition.x)}:${Math.max(sourcePosition.x, targetPosition.x)}`
    adjacentGapCounts.set(gapKey, (adjacentGapCounts.get(gapKey) || 0) + 1)
    adjacentRelationshipsByGap.set(gapKey, [...(adjacentRelationshipsByGap.get(gapKey) || []), relationship])
  }

  for (const [gapKey, gapRelationships] of adjacentRelationshipsByGap) {
    gapRelationships.sort((first, second) => {
      const firstSource = positions.get(first.sourcePersonId)!
      const firstTarget = positions.get(first.targetPersonId)!
      const secondSource = positions.get(second.sourcePersonId)!
      const secondTarget = positions.get(second.targetPersonId)!
      const firstLeftY = firstSource.x < firstTarget.x ? firstSource.y : firstTarget.y
      const firstRightY = firstSource.x < firstTarget.x ? firstTarget.y : firstSource.y
      const secondLeftY = secondSource.x < secondTarget.x ? secondSource.y : secondTarget.y
      const secondRightY = secondSource.x < secondTarget.x ? secondTarget.y : secondSource.y
      return firstLeftY - secondLeftY || firstRightY - secondRightY || first.id.localeCompare(second.id)
    })
    gapRelationships.forEach((relationship, lane) => adjacentLaneByRelationship.set(relationship.id, lane))
    adjacentGapCounts.set(gapKey, gapRelationships.length)
  }

  for (const relationship of relationships) {
    const sourcePosition = positions.get(relationship.sourcePersonId)
    const targetPosition = positions.get(relationship.targetPersonId)
    if (!sourcePosition || !targetPosition) continue

    if (sourcePosition.x === targetPosition.x && partnerRelationshipTypes.has(relationship.relationshipType)) {
      const sourceAbove = sourcePosition.y < targetPosition.y ||
        (sourcePosition.y === targetPosition.y && relationship.sourcePersonId < relationship.targetPersonId)
      routes.set(relationship.id, {
        sourceHandle: sourceAbove ? 'bottom' : 'top',
        targetHandle: sourceAbove ? 'top' : 'bottom'
      })
      continue
    }

    if (sourcePosition.x !== targetPosition.x) {
      const sourceToRight = targetPosition.x > sourcePosition.x
      const route = {
        sourceHandle: sourceToRight ? 'right' as const : 'left' as const,
        targetHandle: sourceToRight ? 'left' as const : 'right' as const
      }
      if (Math.abs(targetPosition.x - sourcePosition.x) > horizontalGenerationSpacing) {
        const lane = longRouteCount++
        const laneOffset = Math.ceil((lane + 1) / 2) * 24
        routes.set(relationship.id, {
          ...route,
          routeY: lane % 2 === 0 ? topRoute - laneOffset : bottomRoute + laneOffset
        })
      } else {
        const gapKey = `${Math.min(sourcePosition.x, targetPosition.x)}:${Math.max(sourcePosition.x, targetPosition.x)}`
        const lane = adjacentLaneByRelationship.get(relationship.id) || 0
        const laneCount = adjacentGapCounts.get(gapKey) || 1
        const gapStart = Math.min(sourcePosition.x, targetPosition.x) + nodeWidth
        const gapWidth = Math.max(sourcePosition.x, targetPosition.x) - gapStart
        const routeX = gapStart + gapWidth * (lane + 1) / (laneCount + 1)

        routes.set(relationship.id, {
          ...route,
          routeX
        })
      }

      continue
    }

    const lane = generationLanes.get(sourcePosition.x) || 0
    generationLanes.set(sourcePosition.x, lane + 1)
    const side: HandleSide = lane % 2 === 0 ? 'right' : 'left'
    routes.set(relationship.id, {
      sourceHandle: side,
      targetHandle: side,
      routeX: sourcePosition.x + (side === 'right' ? nodeWidth + 32 : -32) + Math.floor(lane / 2) * (side === 'right' ? 24 : -24)
    })
  }

  return routes
}

function horizontalFamilyTreeRelationships(
  relationships: Relationship[], positions: Map<string, XYPosition>, cardHeights: Map<string, number>
): { relationships: Relationship[]; sharedFamilyPathByEdge: Map<string, string> } {
  const biologicalParentsByChild = new Map<string, Relationship[]>()
  for (const relationship of relationships) {
    if (relationship.relationshipType !== 'biological_parent') continue

    const parents = biologicalParentsByChild.get(relationship.targetPersonId) || []
    parents.push(relationship)
    biologicalParentsByChild.set(relationship.targetPersonId, parents)
  }

  type BiologicalParentFamily = { parentIds: string[]; childIds: string[]; childX: number }
  const familiesByParentPair = new Map<string, BiologicalParentFamily>()
  for (const [childId, parentRelationships] of biologicalParentsByChild) {
    const parentIds = [...new Set(parentRelationships.map(relationship => relationship.sourcePersonId))]
    if (parentIds.length !== 2) continue

    const childPosition = positions.get(childId)
    const parentPositions = parentIds.map(parentId => positions.get(parentId))
    if (!childPosition || !parentPositions[0] || !parentPositions[1] ||
      parentPositions[0]!.x !== parentPositions[1]!.x || childPosition.x <= parentPositions[0]!.x) continue

    parentIds.sort()
    const familyKey = `${parentIds.join(':')}:${childPosition.x}`
    const family = familiesByParentPair.get(familyKey) || { parentIds, childIds: [], childX: childPosition.x }
    family.childIds.push(childId)
    familiesByParentPair.set(familyKey, family)
  }

  const familiesByGenerationGap = new Map<string, BiologicalParentFamily[]>()
  for (const family of familiesByParentPair.values()) {
    const parentX = positions.get(family.parentIds[0]!)!.x
    const gapKey = `${parentX}:${family.childX}`
    const familiesInGap = familiesByGenerationGap.get(gapKey) || []
    familiesInGap.push(family)
    familiesByGenerationGap.set(gapKey, familiesInGap)
  }

  const familyLaneByGroup = new Map<BiologicalParentFamily, { mergeX: number; splitX: number }>()
  for (const familiesInGap of familiesByGenerationGap.values()) {
    familiesInGap.sort((first, second) => {
      const firstCenterY = first.childIds.reduce((total, childId) =>
        total + positions.get(childId)!.y + (cardHeights.get(childId) || nodeHeight) / 2, 0) / first.childIds.length
      const secondCenterY = second.childIds.reduce((total, childId) =>
        total + positions.get(childId)!.y + (cardHeights.get(childId) || nodeHeight) / 2, 0) / second.childIds.length
      return firstCenterY - secondCenterY || first.parentIds.join(':').localeCompare(second.parentIds.join(':'))
    })

    const firstFamily = familiesInGap[0]!
    const gapStart = positions.get(firstFamily.parentIds[0]!)!.x + nodeWidth
    const gapWidth = firstFamily.childX - gapStart
    const routingWidth = gapWidth - 16
    if (routingWidth <= 0) continue

    // Keep merge and split lanes near their cards while leaving room for the shared trunk.
    const endpointRoutingWidth = Math.min(routingWidth, Math.max(24, routingWidth * 0.35))
    const laneWidth = endpointRoutingWidth / (familiesInGap.length + 1)
    familiesInGap.forEach((family, index) => {
      const mergeX = gapStart + 8 + laneWidth * (index + 1)
      const splitX = family.childX - 8 - laneWidth * (familiesInGap.length - index)
      familyLaneByGroup.set(family, {
        mergeX,
        splitX
      })
    })
  }

  const keptParentEdgeByChild = new Map<string, string>()
  const sharedFamilyPathByEdge = new Map<string, string>()
  const hiddenParentEdgeIds = new Set<string>()
  for (const family of familiesByParentPair.values()) {
    const familyLane = familyLaneByGroup.get(family)
    if (!familyLane) continue

    const parentPositions = family.parentIds.map(parentId => positions.get(parentId)!)
    const parentYs = family.parentIds.map(parentId =>
      positions.get(parentId)!.y + (cardHeights.get(parentId) || nodeHeight) / 2)
    const parentRightX = parentPositions[0].x + nodeWidth
    const { mergeX, splitX } = familyLane
    if (mergeX >= splitX) continue

    const children = family.childIds.map(childId => {
      const childPosition = positions.get(childId)!
      const parentEdges = family.parentIds.flatMap(parentId =>
        (biologicalParentsByChild.get(childId) || []).filter(relationship => relationship.sourcePersonId === parentId))
      parentEdges.sort((first, second) => first.id.localeCompare(second.id))
      return {
        childId,
        childY: childPosition.y + (cardHeights.get(childId) || nodeHeight) / 2,
        relationship: parentEdges[0]!
      }
    })
    children.sort((first, second) => first.childY - second.childY || first.childId.localeCompare(second.childId))
    if (children.length === 0) continue

    const splitY = (children[0]!.childY + children[children.length - 1]!.childY) / 2
    const parentJoinY = (parentYs[0]! + parentYs[1]!) / 2
    const parentPrefix =
      `M ${parentRightX} ${parentYs[0]!} H ${mergeX} V ${parentYs[1]!} ` +
      `M ${parentRightX} ${parentYs[1]!} H ${mergeX} ` +
      `M ${mergeX} ${parentJoinY} H ${splitX} V ${splitY}`
    for (const [index, child] of children.entries()) {
      keptParentEdgeByChild.set(child.childId, child.relationship.id)
      const branchPath = `M ${splitX} ${splitY} V ${child.childY} H ${family.childX}`
      sharedFamilyPathByEdge.set(child.relationship.id, index === 0 ? `${parentPrefix} ${branchPath}` : branchPath)
      for (const relationship of biologicalParentsByChild.get(child.childId) || []) {
        if (relationship.id !== child.relationship.id) hiddenParentEdgeIds.add(relationship.id)
      }
    }
  }

  return {
    relationships: relationships.filter(relationship =>
      relationship.relationshipType !== 'biological_parent' ||
      !keptParentEdgeByChild.has(relationship.targetPersonId) ||
      keptParentEdgeByChild.get(relationship.targetPersonId) === relationship.id && !hiddenParentEdgeIds.has(relationship.id)
    ),
    sharedFamilyPathByEdge
  }
}

export function toFamilyGraph(
  people: Person[],
  relationships: Relationship[],
  hiddenTypes: string[] = [],
  relationshipLabel: (type: string) => string = type => type.replaceAll('_', ' '),
  personLabel: (person: Person) => string = person => [person.givenName, person.familyName].filter(Boolean).join(' ') || 'Unnamed person',
  selectedPersonId = '',
  positions: Record<string, XYPosition> = {},
  showIsolatedPeople = true,
  layoutSeed = 0,
  layout: 'network' | 'family-tree' | 'vertical-family-tree' = 'network',
  branchRootId = '',
  interactedEdgeId = ''
): { nodes: Node[]; edges: Edge[] } {
  const peopleById = new Set(people.map(person => person.id))
  const relationshipsByChild = new Map<string, Relationship[]>()
  for (const relationship of relationships) {
    if (relationship.relationshipType !== 'biological_parent') continue
    const parentRelationships = relationshipsByChild.get(relationship.targetPersonId) || []
    parentRelationships.push(relationship)
    relationshipsByChild.set(relationship.targetPersonId, parentRelationships)
  }
  const filteredRelationships = relationships.filter(relationship =>
    !hiddenTypes.includes(relationship.relationshipType) &&
    peopleById.has(relationship.sourcePersonId) && peopleById.has(relationship.targetPersonId)
  )
  const verticalBranch = layout === 'vertical-family-tree'
    ? selectVerticalFamilyTreeBranch(people, relationships, branchRootId || selectedPersonId)
    : { people, hiddenBranchCounts: new Map<string, number>() }
  const branchIds = new Set(verticalBranch.people.map(person => person.id))
  const layoutRelationships = layout === 'vertical-family-tree'
    ? verticalFamilyTreeRelationships(filteredRelationships)
    : filteredRelationships
  const visibleRelationships = layoutRelationships.filter(relationship =>
    layout !== 'vertical-family-tree' ||
    (branchIds.has(relationship.sourcePersonId) && branchIds.has(relationship.targetPersonId))
  )
  const connectedPeople = new Set(visibleRelationships.flatMap(relationship => [relationship.sourcePersonId, relationship.targetPersonId]))
  const visiblePeople = layout === 'vertical-family-tree'
    ? showIsolatedPeople ? verticalBranch.people : verticalBranch.people.filter(person => connectedPeople.has(person.id))
    : showIsolatedPeople ? people : people.filter(person => connectedPeople.has(person.id))
  const visibleIds = new Set(visiblePeople.map(person => person.id))
  const positionsById = layout === 'family-tree'
    ? familyTreePositions(visiblePeople, visibleRelationships, true, personLabel)
    : layout === 'vertical-family-tree'
      ? verticalFamilyTreePositions(visiblePeople, visibleRelationships)
      : layoutPositions(visiblePeople, visibleRelationships, positions, layoutSeed)
  const cardHeights = new Map<string, number>()
  if (layout === 'family-tree') {
    for (const person of visiblePeople) cardHeights.set(person.id, personCardHeight(person, personLabel))
  }
  const horizontalRelationships = layout === 'family-tree'
    ? horizontalFamilyTreeRelationships(visibleRelationships, positionsById, cardHeights)
    : { relationships: visibleRelationships, sharedFamilyPathByEdge: new Map<string, string>() }
  const renderedRelationships = horizontalRelationships.relationships
  const highlightedFamilyEdgeIds = new Set<string>()
  if (layout === 'family-tree' && interactedEdgeId) {
    const interactedEdge = renderedRelationships.find(relationship => relationship.id === interactedEdgeId)
    if (interactedEdge?.relationshipType === 'biological_parent') {
      const parents = (relationshipsByChild.get(interactedEdge.targetPersonId) || [])
        .filter(relationship => relationship.relationshipType === 'biological_parent')
      const parentIds = new Set(parents.map(relationship => relationship.sourcePersonId))
      const isSharedPath = horizontalRelationships.sharedFamilyPathByEdge.has(interactedEdge.id)
      const children = relationships.filter(relationship =>
        relationship.relationshipType === 'biological_parent' &&
        parentIds.has(relationship.sourcePersonId) &&
        (relationshipsByChild.get(relationship.targetPersonId) || [])
          .filter(parent => parent.relationshipType === 'biological_parent')
          .every(parent => parentIds.has(parent.sourcePersonId)) &&
        [...parentIds].every(parentId =>
          (relationshipsByChild.get(relationship.targetPersonId) || []).some(parent =>
            parent.relationshipType === 'biological_parent' && parent.sourcePersonId === parentId
          )
        )
      )
      const highlightedChildren = isSharedPath ? children : children.filter(relationship =>
        relationship.targetPersonId === interactedEdge.targetPersonId
      )
      for (const relationship of highlightedChildren) highlightedFamilyEdgeIds.add(relationship.id)
    } else if (interactedEdge) {
      highlightedFamilyEdgeIds.add(interactedEdge.id)
    }
  }
  const edgeHandles = chooseEdgeHandles(renderedRelationships, positionsById)
  const familyTreeRoutes = layout === 'family-tree'
    ? familyTreeEdgeRoutes(
      renderedRelationships, positionsById,
      Math.max(nodeHeight, ...cardHeights.values())
    )
    : new Map()
  const verticalTreeRoutes = layout === 'vertical-family-tree'
    ? verticalFamilyTreeEdgeRoutes(visibleRelationships, relationships, positionsById)
    : new Map()
  const edgeColors = relationshipEdgeColors(relationships)
  const peopleWithFilteredRelationships = new Set(relationships
    .filter(relationship => hiddenTypes.includes(relationship.relationshipType))
    .flatMap(relationship => [relationship.sourcePersonId, relationship.targetPersonId]))
  const nodes: Node[] = visiblePeople.map((person, index) => ({
    id: person.id,
    type: 'default',
    class: [
      layout === 'vertical-family-tree' && person.gender ? `person-gender-${person.gender}` : '',
      !connectedPeople.has(person.id) && peopleWithFilteredRelationships.has(person.id) ? 'filtered-out' : ''
    ].filter(Boolean).join(' ') || undefined,
    selected: person.id === selectedPersonId,
    position: positionsById.get(person.id) || { x: (index % 5) * 230, y: Math.floor(index / 5) * 150 },
    ...(layout === 'family-tree' ? { style: { width: `${nodeWidth}px` } } : {}),
    data: {
      personId: person.id,
      label: personLabel(person),
      gender: person.gender,
      livingStatus: person.livingStatus,
      hiddenBranchCount: verticalBranch.hiddenBranchCounts.get(person.id) || 0
    }
  }))
  const edges: Edge[] = renderedRelationships
    .filter(relationship => visibleIds.has(relationship.sourcePersonId) && visibleIds.has(relationship.targetPersonId))
    .map(relationship => {
      const familyTreeRoute = familyTreeRoutes.get(relationship.id)
      const verticalTreeRoute = verticalTreeRoutes.get(relationship.id)
      const verticalParentEdge = layout === 'vertical-family-tree' &&
        parentRelationshipTypes.has(relationship.relationshipType)
      const edgeColor = edgeColors.get(relationship.id)!
      return {
        id: relationship.id,
        source: relationship.sourcePersonId,
        target: relationship.targetPersonId,
        ...edgeHandles.get(relationship.id),
        ...(familyTreeRoute ? {
          sourceHandle: familyTreeRoute.sourceHandle,
          targetHandle: familyTreeRoute.targetHandle,
          ...(horizontalRelationships.sharedFamilyPathByEdge.has(relationship.id) ? {
            data: { sharedFamilyPath: horizontalRelationships.sharedFamilyPathByEdge.get(relationship.id) }
          } : familyTreeRoute.routeX === undefined && familyTreeRoute.routeY === undefined ? {} : {
            data: {
              ...(familyTreeRoute.routeX === undefined ? {} : { routeX: familyTreeRoute.routeX }),
              ...(familyTreeRoute.routeY === undefined ? {} : { routeY: familyTreeRoute.routeY })
            }
          })
        } : {}),
        ...(verticalParentEdge ? { sourceHandle: 'bottom', targetHandle: 'top' } : {}),
        ...(verticalTreeRoute ? { data: verticalTreeRoute } : {}),
        label: relationshipLabel(relationship.relationshipType),
        type: verticalTreeRoute ? 'vertical-family-tree' :
          horizontalRelationships.sharedFamilyPathByEdge.has(relationship.id) ? 'family-tree' :
          familyTreeRoute?.routeX === undefined && familyTreeRoute?.routeY === undefined ? 'smoothstep' : 'family-tree',
        animated: false,
        style: {
          ...relationshipStyles[relationship.relationshipType]?.style,
          transition: 'stroke 800ms ease-in-out, opacity 600ms ease-in-out, stroke-width 400ms ease',
          stroke: layout === 'vertical-family-tree' ? 'var(--color-border-strong)' : edgeColor,
          ...(highlightedFamilyEdgeIds.size > 0
            ? highlightedFamilyEdgeIds.has(relationship.id) ? { strokeWidth: 4, opacity: 1 } : { opacity: 0.2 }
            : {})
        },
        ...(layout === 'vertical-family-tree' || relationshipStyles[relationship.relationshipType]?.directed === false
          ? {}
          : { markerEnd: { type: MarkerType.ArrowClosed, color: edgeColor } })
      }
    })

  return { nodes, edges }
}
