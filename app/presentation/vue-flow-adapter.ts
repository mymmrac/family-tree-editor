import type { Edge, Node } from '@vue-flow/core'
import type { Person, Relationship } from '../domain/family'

export function toFamilyGraph(
  people: Person[],
  relationships: Relationship[],
  hiddenTypes: string[] = [],
  relationshipLabel: (type: string) => string = type => type.replaceAll('_', ' '),
  personLabel: (person: Person) => string = person => [person.preferredName || person.givenName, person.middleName, person.familyName].filter(Boolean).join(' ') || 'Unnamed person'
): { nodes: Node[]; edges: Edge[] } {
  const visiblePeople = people
  const visibleIds = new Set(visiblePeople.map(person => person.id))
  const nodes: Node[] = visiblePeople.map((person, index) => ({
    id: person.id,
    type: 'default',
    position: { x: (index % 5) * 230, y: Math.floor(index / 5) * 150 },
    data: {
      label: personLabel(person)
    }
  }))
  const edges: Edge[] = relationships
    .filter(relationship => !hiddenTypes.includes(relationship.relationshipType))
    .filter(relationship => visibleIds.has(relationship.sourcePersonId) && visibleIds.has(relationship.targetPersonId))
    .map(relationship => ({
      id: relationship.id,
      source: relationship.sourcePersonId,
      target: relationship.targetPersonId,
      label: relationshipLabel(relationship.relationshipType),
      type: 'smoothstep',
      animated: false
    }))

  return { nodes, edges }
}