import type { Relationship } from './family'

export interface AutomaticRelationshipCandidate {
  relationshipType: string
  sourcePersonId: string
  targetPersonId: string
}

const spouseType = 'spouse'
const biologicalParentType = 'biological_parent'
const siblingParentTypes = ['biological_parent', 'adoptive_parent', 'foster_parent']
const parentTypes = [...siblingParentTypes, 'step_parent']

function personPairKey(firstPersonId: string, secondPersonId: string): string {
  return firstPersonId < secondPersonId
    ? `${firstPersonId}:${secondPersonId}`
    : `${secondPersonId}:${firstPersonId}`
}

function candidatePriority(relationshipType: string): number {
  return relationshipType === biologicalParentType ? 0 : relationshipType === 'sibling' ? 1 : 2
}

function addCandidate(
  candidates: Map<string, AutomaticRelationshipCandidate>,
  relationshipType: string,
  sourcePersonId: string,
  targetPersonId: string
): void {
  if (['sibling', 'step_sibling'].includes(relationshipType) && sourcePersonId > targetPersonId) {
    [sourcePersonId, targetPersonId] = [targetPersonId, sourcePersonId]
  }

  const key = personPairKey(sourcePersonId, targetPersonId)
  const candidate = { relationshipType, sourcePersonId, targetPersonId }
  const existing = candidates.get(key)
  if (!existing || candidatePriority(relationshipType) < candidatePriority(existing.relationshipType)) {
    candidates.set(key, candidate)
  }
}

export function inferAutomaticRelationships(relationships: readonly Relationship[]): AutomaticRelationshipCandidate[] {
  const candidates = new Map<string, AutomaticRelationshipCandidate>()
  const spouses = relationships.filter(relationship => relationship.relationshipType === spouseType)
  const biologicalParents = relationships.filter(relationship => relationship.relationshipType === biologicalParentType)

  for (const spouse of spouses) {
    for (const parent of biologicalParents) {
      if (parent.sourcePersonId === spouse.sourcePersonId && parent.targetPersonId !== spouse.targetPersonId) {
        addCandidate(candidates, biologicalParentType, spouse.targetPersonId, parent.targetPersonId)
      } else if (parent.sourcePersonId === spouse.targetPersonId && parent.targetPersonId !== spouse.sourcePersonId) {
        addCandidate(candidates, biologicalParentType, spouse.sourcePersonId, parent.targetPersonId)
      }
    }
  }

  const parentRelationships = relationships.filter(relationship => parentTypes.includes(relationship.relationshipType))
  const relationshipsByParent = new Map<string, Relationship[]>()
  for (const relationship of parentRelationships) {
    const siblings = relationshipsByParent.get(relationship.sourcePersonId) ?? []
    siblings.push(relationship)
    relationshipsByParent.set(relationship.sourcePersonId, siblings)
  }

  for (const parentRelationships of relationshipsByParent.values()) {
    const childIds = [...new Set(parentRelationships.map(relationship => relationship.targetPersonId))].sort()
    for (let firstIndex = 0; firstIndex < childIds.length; firstIndex++) {
      const firstChildId = childIds[firstIndex]!
      const firstChildRelationships = parentRelationships.filter(relationship => relationship.targetPersonId === firstChildId)

      for (let secondIndex = firstIndex + 1; secondIndex < childIds.length; secondIndex++) {
        const secondChildId = childIds[secondIndex]!
        const secondChildRelationships = parentRelationships.filter(relationship => relationship.targetPersonId === secondChildId)
        const shareParentAsNonStep = firstChildRelationships.some(relationship => siblingParentTypes.includes(relationship.relationshipType)) &&
          secondChildRelationships.some(relationship => siblingParentTypes.includes(relationship.relationshipType))

        if (shareParentAsNonStep) {
          addCandidate(candidates, 'sibling', firstChildId, secondChildId)
        } else if (firstChildRelationships.some(relationship => relationship.relationshipType === 'step_parent') &&
          secondChildRelationships.some(relationship => relationship.relationshipType === 'step_parent')) {
          addCandidate(candidates, 'step_sibling', firstChildId, secondChildId)
        }
      }
    }
  }

  return [...candidates.values()].sort((first, second) =>
    candidatePriority(first.relationshipType) - candidatePriority(second.relationshipType) ||
    personPairKey(first.sourcePersonId, first.targetPersonId).localeCompare(personPairKey(second.sourcePersonId, second.targetPersonId))
  )
}