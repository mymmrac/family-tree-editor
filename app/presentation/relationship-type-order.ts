import type { Relationship } from '../domain/family'

export function sortRelationshipTypesByFrequency(
  types: readonly string[], relationships: readonly Pick<Relationship, 'relationshipType'>[]
): string[] {
  const frequencyByType = new Map<string, number>()
  for (const relationship of relationships) {
    frequencyByType.set(relationship.relationshipType, (frequencyByType.get(relationship.relationshipType) || 0) + 1)
  }

  return types
    .map((type, index) => ({ type, index, frequency: frequencyByType.get(type) || 0 }))
    .sort((left, right) => right.frequency - left.frequency || left.index - right.index)
    .map(({ type }) => type)
}