import type { Person, Relationship } from '../domain/family'

export const verticalFamilyTreeLimit = 50

const parentTypes = new Set(['biological_parent', 'adoptive_parent', 'foster_parent', 'step_parent'])
const partnerTypes = new Set(['spouse', 'former_spouse', 'partner'])
const siblingTypes = new Set(['sibling', 'half_sibling', 'step_sibling'])
const treeRelationshipTypes = new Set([...parentTypes, ...partnerTypes])

export function verticalFamilyTreeRelationships(relationships: Relationship[]): Relationship[] {
  const partners = relationships.filter(relationship => partnerTypes.has(relationship.relationshipType))
  const parentRelationships = relationships.filter(relationship => parentTypes.has(relationship.relationshipType))
  const parentsByChild = new Map<string, Relationship[]>()

  for (const relationship of parentRelationships) {
    const parents = parentsByChild.get(relationship.targetPersonId) || []
    parents.push(relationship)
    parentsByChild.set(relationship.targetPersonId, parents)
  }

  const parentOrder = ['biological_parent', 'adoptive_parent', 'foster_parent', 'step_parent']
  const oneParentEdgePerChild = [...parentsByChild.values()].map(parentEdges =>
    [...parentEdges].sort((first, second) =>
      parentOrder.indexOf(first.relationshipType) - parentOrder.indexOf(second.relationshipType)
    )[0]
  )

  return [...partners, ...oneParentEdgePerChild]
}

export function selectVerticalFamilyTreeBranch(
  people: Person[], relationships: Relationship[], focusPersonId: string
): { people: Person[]; hiddenBranchCounts: Map<string, number> } {
  if (people.length <= verticalFamilyTreeLimit) return { people, hiddenBranchCounts: new Map() }

  const peopleById = new Map(people.map(person => [person.id, person]))
  const rootId = peopleById.has(focusPersonId) ? focusPersonId : people[0]?.id
  if (!rootId) return { people: [], hiddenBranchCounts: new Map() }

  const parentsByChild = new Map<string, string[]>()
  const childrenByParent = new Map<string, string[]>()
  const partnersByPerson = new Map<string, string[]>()
  const explicitSiblingsByPerson = new Map<string, string[]>()

  function add(map: Map<string, string[]>, key: string, value: string): void {
    const values = map.get(key) || []
    if (!values.includes(value)) values.push(value)
    map.set(key, values)
  }

  for (const relationship of relationships) {
    if (parentTypes.has(relationship.relationshipType)) {
      add(parentsByChild, relationship.targetPersonId, relationship.sourcePersonId)
      add(childrenByParent, relationship.sourcePersonId, relationship.targetPersonId)
    } else if (partnerTypes.has(relationship.relationshipType)) {
      add(partnersByPerson, relationship.sourcePersonId, relationship.targetPersonId)
      add(partnersByPerson, relationship.targetPersonId, relationship.sourcePersonId)
    } else if (siblingTypes.has(relationship.relationshipType)) {
      add(explicitSiblingsByPerson, relationship.sourcePersonId, relationship.targetPersonId)
      add(explicitSiblingsByPerson, relationship.targetPersonId, relationship.sourcePersonId)
    }
  }

  const siblingsOf = (personId: string): string[] => {
    const siblingIds = new Set(explicitSiblingsByPerson.get(personId) || [])
    for (const parentId of parentsByChild.get(personId) || []) {
      for (const siblingId of childrenByParent.get(parentId) || []) {
        if (siblingId !== personId) siblingIds.add(siblingId)
      }
    }
    return [...siblingIds]
  }

  const orderedIds: string[] = []
  const seenIds = new Set<string>()
  function include(personIds: string[]): void {
    for (const personId of personIds) {
      if (!peopleById.has(personId) || seenIds.has(personId) || orderedIds.length >= verticalFamilyTreeLimit) continue
      seenIds.add(personId)
      orderedIds.push(personId)
    }
  }
  function partners(personIds: string[]): string[] {
    return personIds.flatMap(personId => partnersByPerson.get(personId) || [])
  }

  include([rootId])
  include(partners([rootId]))
  const parents = parentsByChild.get(rootId) || []
  include(parents)
  include(partners(parents))
  const children = childrenByParent.get(rootId) || []
  include(children)
  include(partners(children))
  const siblings = siblingsOf(rootId)
  include(siblings)
  include(partners(siblings))

  const grandparents = parents.flatMap(parentId => parentsByChild.get(parentId) || [])
  include(grandparents)
  include(partners(grandparents))
  const grandchildren = children.flatMap(childId => childrenByParent.get(childId) || [])
  include(grandchildren)
  include(partners(grandchildren))

  const visibleIds = new Set(orderedIds)
  const relativesByPerson = new Map<string, Set<string>>()
  function addRelative(personId: string, relativeId: string): void {
    if (!peopleById.has(personId) || !peopleById.has(relativeId)) return
    const relatives = relativesByPerson.get(personId) || new Set<string>()
    relatives.add(relativeId)
    relativesByPerson.set(personId, relatives)
  }

  for (const relationship of relationships) {
    if (!treeRelationshipTypes.has(relationship.relationshipType) && !siblingTypes.has(relationship.relationshipType)) continue
    addRelative(relationship.sourcePersonId, relationship.targetPersonId)
    addRelative(relationship.targetPersonId, relationship.sourcePersonId)
  }
  const hiddenBranchCounts = new Map<string, number>()
  for (const personId of orderedIds) {
    for (const siblingId of siblingsOf(personId)) addRelative(personId, siblingId)
    const hiddenCount = [...(relativesByPerson.get(personId) || [])].filter(relativeId => !visibleIds.has(relativeId)).length
    if (hiddenCount) hiddenBranchCounts.set(personId, hiddenCount)
  }

  return {
    people: orderedIds.map(personId => peopleById.get(personId)!),
    hiddenBranchCounts
  }
}
