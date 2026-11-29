import { describe, expect, it } from 'vitest'
import { MarkerType } from '@vue-flow/core'
import { personSchema, relationshipSchema } from '../app/domain/family'
import { peopleWithinRelationshipHops, toFamilyGraph } from '../app/presentation/vue-flow-adapter'

const treeId = '30000000-0000-4000-8000-000000000001'
const personOneId = '30000000-0000-4000-8000-000000000002'
const personTwoId = '30000000-0000-4000-8000-000000000003'

function metadata() {
  const now = new Date().toISOString()
  return { createdAt: now, updatedAt: now }
}

describe('Vue Flow presentation adapter', () => {
  it('maps domain relationships and applies visual filters without changing domain records', () => {
    const people = [
      personSchema.parse({ id: personOneId, treeId, givenName: 'Ada', middleName: 'Augusta', familyName: 'Lovelace', ...metadata() }),
      personSchema.parse({ id: personTwoId, treeId, givenName: 'Grace', ...metadata() })
    ]
    const relationship = relationshipSchema.parse({
      id: '30000000-0000-4000-8000-000000000004', treeId,
      relationshipType: 'partner', sourcePersonId: personOneId, targetPersonId: personTwoId, ...metadata()
    })
    const parentRelationship = relationshipSchema.parse({
      id: '30000000-0000-4000-8000-000000000005', treeId,
      relationshipType: 'biological_parent', sourcePersonId: personOneId, targetPersonId: personTwoId, ...metadata()
    })

    const visibleGraph = toFamilyGraph(people, [relationship, parentRelationship], [], type => `label:${type}`, undefined, personOneId)
    const hiddenGraph = toFamilyGraph(people, [relationship], ['partner'])

    expect(visibleGraph.nodes.map(node => node.id)).toEqual([personOneId, personTwoId])
    expect(visibleGraph.nodes.map(node => node.data.label)).toEqual(['Ada Lovelace', 'Grace'])
    expect(visibleGraph.nodes.map(node => node.selected)).toEqual([true, false])
    expect(visibleGraph.edges).toMatchObject([
      {
        source: personOneId,
        target: personTwoId,
        label: 'label:partner'
      },
      {
        source: personOneId,
        target: personTwoId,
        label: 'label:biological_parent',
        markerEnd: { type: MarkerType.ArrowClosed }
      }
    ])
    expect(visibleGraph.edges[0]).not.toHaveProperty('markerStart')
    expect(visibleGraph.edges[0]).not.toHaveProperty('markerEnd')
    expect(visibleGraph.edges[1].markerEnd).toEqual({ type: MarkerType.ArrowClosed, color: 'var(--color-accent)' })
    expect(hiddenGraph.edges).toHaveLength(0)
    expect(hiddenGraph.nodes.map(node => node.class)).toEqual(['filtered-out', 'filtered-out'])
    expect(relationship).toMatchObject({ sourcePersonId: personOneId, targetPersonId: personTwoId, relationshipType: 'partner' })
  })

  it('expands a focus by the requested number of visible relationship hops', () => {
    const { people, relationships } = graphRecords()

    expect(peopleWithinRelationshipHops(people, relationships, personOneId, 1).map(person => person.id))
      .toEqual([personOneId, personTwoId])
    expect(peopleWithinRelationshipHops(people, relationships, personOneId, 2).map(person => person.id))
      .toEqual([personOneId, personTwoId, '30000000-0000-4000-8000-000000000006'])
    expect(peopleWithinRelationshipHops(people, relationships, personOneId, 2, ['partner']).map(person => person.id))
      .toEqual([personOneId])
  })

  it('uses saved positions and can omit people isolated by visible relationship filters', () => {
    const { people, relationships } = graphRecords()
    const savedPosition = { x: 42, y: 84 }
    const graph = toFamilyGraph(people, relationships, ['biological_parent'], undefined, undefined, '', {
      [personOneId]: savedPosition
    }, false)

    expect(graph.nodes.map(node => node.id)).toEqual([personOneId, personTwoId])
    expect(graph.nodes[0].position).toEqual(savedPosition)
    expect(graph.nodes[0].position).not.toBe(savedPosition)
  })

  it('rearranges automatically positioned nodes while preserving saved positions', () => {
    const { people, relationships } = graphRecords()
    const savedPosition = { x: 42, y: 84 }
    const initialGraph = toFamilyGraph(people, relationships)
    const rearrangedGraph = toFamilyGraph(people, relationships, [], undefined, undefined, '', {
      [personOneId]: savedPosition
    }, true, 1)

    expect(rearrangedGraph.nodes[0].position).toEqual(savedPosition)
    expect(rearrangedGraph.nodes[1].position).not.toEqual(initialGraph.nodes[1].position)
  })

  it('places parent generations left to right and spouses in the same generation', () => {
    const { people, relationships } = graphRecords()
    const siblingId = '30000000-0000-4000-8000-000000000009'
    const sibling = personSchema.parse({ id: siblingId, treeId, givenName: 'Dorothy', ...metadata() })
    const otherParentRelationship = relationshipSchema.parse({
      id: '30000000-0000-4000-8000-000000000010', treeId,
      relationshipType: 'biological_parent', sourcePersonId: personOneId,
      targetPersonId: '30000000-0000-4000-8000-000000000006', ...metadata()
    })
    const siblingRelationship = relationshipSchema.parse({
      id: '30000000-0000-4000-8000-000000000011', treeId,
      relationshipType: 'sibling', sourcePersonId: personTwoId, targetPersonId: siblingId, ...metadata()
    })
    const graph = toFamilyGraph([...people, sibling], [...relationships, otherParentRelationship, siblingRelationship], [], undefined, undefined, '', {
      [personOneId]: { x: 900, y: 0 },
      [personTwoId]: { x: 450, y: 0 },
      ['30000000-0000-4000-8000-000000000006']: { x: 0, y: 0 }
    }, true, 0, 'family-tree')
    const positions = new Map(graph.nodes.map(node => [node.id, node.position]))

    expect(positions.get(personOneId)?.x).toBe(positions.get(personTwoId)?.x)
    expect(positions.get(personTwoId)?.x).toBe(positions.get(siblingId)?.x)
    expect(positions.get(personTwoId)?.x).toBeLessThan(positions.get('30000000-0000-4000-8000-000000000006')!.x)
    expect(graph.edges.find(edge => edge.id === relationships[1].id)).toMatchObject({
      source: personTwoId,
      target: '30000000-0000-4000-8000-000000000006',
      sourceHandle: 'right',
      targetHandle: 'left'
    })
  })

  it('places people without visible relationships in a separate column', () => {
    const { people, relationships } = graphRecords()
    const isolatedPeople = [
      personSchema.parse({ id: '30000000-0000-4000-8000-000000000013', treeId, givenName: 'Dorothy', ...metadata() }),
      personSchema.parse({ id: '30000000-0000-4000-8000-000000000014', treeId, givenName: 'Alan', ...metadata() })
    ]
    const graph = toFamilyGraph([...people, ...isolatedPeople], relationships, [], undefined, undefined, '', {}, true, 0, 'family-tree')
    const positions = new Map(graph.nodes.map(node => [node.id, node.position]))
    const isolatedColumn = positions.get(isolatedPeople[0].id)!.x

    expect(positions.get(isolatedPeople[1].id)?.x).toBe(isolatedColumn)
    expect(isolatedColumn).toBeGreaterThan(positions.get(personOneId)!.x)
    expect(isolatedColumn).toBeGreaterThan(positions.get('30000000-0000-4000-8000-000000000006')!.x)

    const isolatedGraph = toFamilyGraph(isolatedPeople, [], [], undefined, undefined, '', {}, true, 0, 'family-tree')
    expect(isolatedGraph.nodes.map(node => node.position.x)).toEqual([0, 0])
  })

  it('does not use guardian relationships to determine generations', () => {
    const { people } = graphRecords()
    const guardianRelationship = relationshipSchema.parse({
      id: '30000000-0000-4000-8000-000000000012', treeId,
      relationshipType: 'guardian', sourcePersonId: personOneId, targetPersonId: personTwoId, ...metadata()
    })
    const graph = toFamilyGraph(people.slice(0, 2), [guardianRelationship], [], undefined, undefined, '', {}, true, 0, 'family-tree')

    expect(graph.nodes[0].position.x).toBe(graph.nodes[1].position.x)
    expect(graph.edges[0]).toMatchObject({ source: personOneId, target: personTwoId, markerEnd: { type: MarkerType.ArrowClosed } })
  })

  it('chooses edge handles from the current node arrangement without changing relationship direction', () => {
    const { people, relationships } = graphRecords()
    const horizontalGraph = toFamilyGraph(people.slice(0, 2), relationships.slice(0, 1), [], undefined, undefined, '', {
      [personOneId]: { x: 0, y: 0 },
      [personTwoId]: { x: 300, y: 0 }
    })
    const verticalGraph = toFamilyGraph(people.slice(0, 2), relationships.slice(0, 1), [], undefined, undefined, '', {
      [personOneId]: { x: 0, y: 0 },
      [personTwoId]: { x: 0, y: 240 }
    })

    expect(horizontalGraph.edges[0]).toMatchObject({
      source: personOneId,
      target: personTwoId,
      sourceHandle: 'right',
      targetHandle: 'left'
    })
    expect(verticalGraph.edges[0]).toMatchObject({
      source: personOneId,
      target: personTwoId,
      sourceHandle: 'bottom',
      targetHandle: 'top'
    })
  })
})

function graphRecords() {
  const personThreeId = '30000000-0000-4000-8000-000000000006'
  const people = [
    personSchema.parse({ id: personOneId, treeId, givenName: 'Ada', ...metadata() }),
    personSchema.parse({ id: personTwoId, treeId, givenName: 'Grace', ...metadata() }),
    personSchema.parse({ id: personThreeId, treeId, givenName: 'Katherine', ...metadata() })
  ]
  const relationships = [
    relationshipSchema.parse({
      id: '30000000-0000-4000-8000-000000000007', treeId,
      relationshipType: 'partner', sourcePersonId: personOneId, targetPersonId: personTwoId, ...metadata()
    }),
    relationshipSchema.parse({
      id: '30000000-0000-4000-8000-000000000008', treeId,
      relationshipType: 'biological_parent', sourcePersonId: personTwoId, targetPersonId: personThreeId, ...metadata()
    })
  ]
  return { people, relationships }
}