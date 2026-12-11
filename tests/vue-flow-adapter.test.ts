import { describe, expect, it } from 'vitest'
import { MarkerType } from '@vue-flow/core'
import { personSchema, relationshipSchema } from '../app/domain/family'
import { familyTreeEdgePath } from '../app/presentation/family-tree-edge'
import { peopleWithinRelationshipHops, retainUnchangedGraphPeople, toFamilyGraph } from '../app/presentation/vue-flow-adapter'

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
      personSchema.parse({ id: personOneId, treeId, givenName: 'Ada', middleName: 'Augusta', familyName: 'Lovelace', preferredName: 'Augusta', gender: 'female', livingStatus: 'deceased', ...metadata() }),
      personSchema.parse({ id: personTwoId, treeId, givenName: 'Grace', gender: 'male', livingStatus: 'living', ...metadata() })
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
    expect(visibleGraph.nodes.map(node => [node.data.gender, node.data.livingStatus])).toEqual([
      ['female', 'deceased'],
      ['male', 'living']
    ])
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
    expect(visibleGraph.edges[0].style?.stroke).not.toBe(visibleGraph.edges[1].style?.stroke)
    expect(visibleGraph.edges[1].markerEnd).toEqual({
      type: MarkerType.ArrowClosed,
      color: visibleGraph.edges[1].style?.stroke
    })
    const reorderedGraph = toFamilyGraph(people, [parentRelationship, relationship])
    expect(reorderedGraph.edges.find(edge => edge.id === parentRelationship.id)?.style?.stroke)
      .toBe(visibleGraph.edges[1].style?.stroke)
    expect(hiddenGraph.edges).toHaveLength(0)
    expect(hiddenGraph.nodes.map(node => node.class)).toEqual(['filtered-out', 'filtered-out'])
    expect(relationship).toMatchObject({ sourcePersonId: personOneId, targetPersonId: personTwoId, relationshipType: 'partner' })
  })

  it('uses clearly distinct colors for spouse, biological parent, and sibling relationships', () => {
    const relationshipTypes = ['spouse', 'biological_parent', 'sibling']
    const relationships = relationshipTypes.map((relationshipType, index) => relationshipSchema.parse({
      id: `30000000-0000-4000-8000-${String(index + 40).padStart(12, '0')}`,
      treeId,
      relationshipType,
      sourcePersonId: personOneId,
      targetPersonId: personTwoId,
      ...metadata()
    }))
    const graph = toFamilyGraph(graphRecords().people.slice(0, 2), relationships)
    const colorsByType = new Map(relationships.map(relationship => [
      relationship.relationshipType,
      graph.edges.find(edge => edge.id === relationship.id)?.style?.stroke
    ]))

    expect(colorsByType).toEqual(new Map([
      ['spouse', 'var(--color-edge-spouse)'],
      ['biological_parent', 'var(--color-edge-biological-parent)'],
      ['sibling', 'var(--color-edge-sibling)']
    ]))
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

  it('reuses graph people when edits do not affect node rendering', () => {
    const person = personSchema.parse({ id: personOneId, treeId, givenName: 'Ada', occupation: 'Mathematician', ...metadata() })
    const previous = [person]
    const next = [{ ...person, occupation: 'Writer', notes: 'Updated notes' }]

    expect(retainUnchangedGraphPeople(previous, next, item => item.givenName)).toBe(previous)
  })

  it.each([
    ['display label', { givenName: 'Augusta' }],
    ['gender', { gender: 'female' as const }],
    ['living status', { livingStatus: 'deceased' as const }]
  ])('replaces graph people when %s changes', (_change, update) => {
    const person = personSchema.parse({ id: personOneId, treeId, givenName: 'Ada', ...metadata() })
    const previous = [person]
    const next = [{ ...person, ...update }]

    expect(retainUnchangedGraphPeople(previous, next, item => item.givenName)).toBe(next)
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

  it('places automatically laid out network nodes farther apart', () => {
    const { people, relationships } = graphRecords()
    const graph = toFamilyGraph(people.slice(0, 2), relationships.slice(0, 1))
    const [firstNode, secondNode] = graph.nodes

    expect(Math.hypot(firstNode.position.x - secondNode.position.x, firstNode.position.y - secondNode.position.y))
      .toBeGreaterThan(250)
  })

  it('prevents overlap between automatically laid out network nodes', () => {
    const people = Array.from({ length: 12 }, (_, index) => personSchema.parse({
      id: `30000000-0000-4000-8000-${String(index + 100).padStart(12, '0')}`,
      treeId,
      givenName: `Person ${index}`,
      ...metadata()
    }))
    const relationships = people.flatMap((person, index) => people.slice(index + 1).map((other, otherIndex) =>
      relationshipSchema.parse({
        id: `30000000-0000-4000-8000-${String(index * people.length + otherIndex + 200).padStart(12, '0')}`,
        treeId,
        relationshipType: 'partner',
        sourcePersonId: person.id,
        targetPersonId: other.id,
        ...metadata()
      })
    ))
    const graph = toFamilyGraph(people, relationships)
    const savedPosition = { x: 0, y: 0 }
    const graphWithSavedPosition = toFamilyGraph(people, relationships, [], undefined, undefined, '', {
      [people[0].id]: savedPosition
    })

    expect(graphWithSavedPosition.nodes[0].position).toEqual(savedPosition)
    for (const currentGraph of [graph, graphWithSavedPosition]) {
      for (let index = 0; index < currentGraph.nodes.length; index++) {
        for (const other of currentGraph.nodes.slice(index + 1)) {
          const node = currentGraph.nodes[index]
          const horizontalDistance = Math.abs(node.position.x - other.position.x)
          const verticalDistance = Math.abs(node.position.y - other.position.y)

          expect(horizontalDistance >= 220 || verticalDistance >= 64).toBe(true)
        }
      }
    }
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

  it('aligns partner families by generation despite uneven ancestor depths', () => {
    const personIds = {
      self: '30000000-0000-4000-8000-000000000030',
      spouse: '30000000-0000-4000-8000-000000000031',
      sibling: '30000000-0000-4000-8000-000000000032',
      parentA: '30000000-0000-4000-8000-000000000033',
      parentB: '30000000-0000-4000-8000-000000000034',
      spouseParentA: '30000000-0000-4000-8000-000000000035',
      spouseParentB: '30000000-0000-4000-8000-000000000036',
      grandparentA: '30000000-0000-4000-8000-000000000037',
      grandparentB: '30000000-0000-4000-8000-000000000038',
      spouseGrandparentA: '30000000-0000-4000-8000-000000000039',
      spouseGrandparentB: '30000000-0000-4000-8000-000000000040',
      greatGrandparent: '30000000-0000-4000-8000-000000000041',
      child: '30000000-0000-4000-8000-000000000042'
    }
    const people = Object.entries(personIds).map(([givenName, id]) =>
      personSchema.parse({ id, treeId, givenName, ...metadata() }))
    const links = [
      ['spouse', 'self', 'spouse'],
      ['sibling', 'self', 'sibling'],
      ['biological_parent', 'parentA', 'self'],
      ['biological_parent', 'parentB', 'self'],
      ['biological_parent', 'parentA', 'sibling'],
      ['biological_parent', 'parentB', 'sibling'],
      ['biological_parent', 'spouseParentA', 'spouse'],
      ['biological_parent', 'spouseParentB', 'spouse'],
      ['biological_parent', 'grandparentA', 'parentA'],
      ['biological_parent', 'grandparentB', 'parentB'],
      ['biological_parent', 'spouseGrandparentA', 'spouseParentA'],
      ['biological_parent', 'spouseGrandparentB', 'spouseParentB'],
      ['biological_parent', 'greatGrandparent', 'grandparentA'],
      ['biological_parent', 'self', 'child'],
      ['biological_parent', 'spouse', 'child']
    ]
    const relationships = links.map(([relationshipType, source, target], index) => relationshipSchema.parse({
      id: `30000000-0000-4000-8000-${String(index + 50).padStart(12, '0')}`,
      treeId,
      relationshipType,
      sourcePersonId: personIds[source as keyof typeof personIds],
      targetPersonId: personIds[target as keyof typeof personIds],
      ...metadata()
    }))
    const graph = toFamilyGraph(people, relationships, [], undefined, undefined, '', {}, true, 0, 'family-tree')
    const positions = new Map(graph.nodes.map(node => [node.id, node.position]))
    const assertSameGeneration = (...personKeys: (keyof typeof personIds)[]) => {
      expect(new Set(personKeys.map(key => positions.get(personIds[key])?.x)).size).toBe(1)
    }

    assertSameGeneration('self', 'spouse', 'sibling')
    assertSameGeneration('parentA', 'parentB', 'spouseParentA', 'spouseParentB')
    assertSameGeneration('grandparentA', 'grandparentB', 'spouseGrandparentA', 'spouseGrandparentB')

    const topByGeneration = new Map<number, number>()
    for (const position of positions.values()) {
      topByGeneration.set(position.x, Math.min(topByGeneration.get(position.x) ?? Number.POSITIVE_INFINITY, position.y))
    }
    expect(new Set(topByGeneration.values()).size).toBeGreaterThan(1)
  })

  it('routes cross-generation edges outside occupied generations when they skip a column', () => {
    const personIds = {
      parent: '30000000-0000-4000-8000-000000000060',
      child: '30000000-0000-4000-8000-000000000061',
      sibling: '30000000-0000-4000-8000-000000000062',
      grandchild: '30000000-0000-4000-8000-000000000063'
    }
    const people = Object.entries(personIds).map(([givenName, id]) =>
      personSchema.parse({ id, treeId, givenName, ...metadata() }))
    const relationships = [
      ['biological_parent', 'parent', 'child'],
      ['biological_parent', 'parent', 'sibling'],
      ['sibling', 'child', 'sibling'],
      ['biological_parent', 'child', 'grandchild'],
      ['guardian', 'parent', 'grandchild'],
      ['guardian', 'grandchild', 'parent']
    ].map(([relationshipType, source, target], index) => relationshipSchema.parse({
      id: `30000000-0000-4000-8000-${String(index + 60).padStart(12, '0')}`,
      treeId,
      relationshipType,
      sourcePersonId: personIds[source as keyof typeof personIds],
      targetPersonId: personIds[target as keyof typeof personIds],
      ...metadata()
    }))
    const graph = toFamilyGraph(people, relationships, [], undefined, undefined, '', {}, true, 0, 'family-tree')
    const positions = new Map(graph.nodes.map(node => [node.id, node.position]))
    const adjacentEdge = graph.edges.find(edge => edge.id === relationships[0].id)
    const skippedGenerationEdge = graph.edges.find(edge => edge.id === relationships[4].id)
    const reverseSkippedGenerationEdge = graph.edges.find(edge => edge.id === relationships[5].id)

    expect(positions.get(personIds.sibling)?.x).toBeGreaterThan(positions.get(personIds.parent)!.x)
    expect(positions.get(personIds.sibling)?.x).toBeLessThan(positions.get(personIds.grandchild)!.x)
    expect(adjacentEdge).toMatchObject({ sourceHandle: 'right', targetHandle: 'left', type: 'family-tree' })
    expect(adjacentEdge?.data?.routeX).toBeGreaterThan(positions.get(personIds.parent)!.x + 220)
    expect(adjacentEdge?.data?.routeX).toBeLessThan(positions.get(personIds.child)!.x)
    expect(skippedGenerationEdge).toMatchObject({ sourceHandle: 'right', targetHandle: 'left', type: 'family-tree' })
    expect(skippedGenerationEdge?.data?.routeY).toBeLessThan(Math.min(...[...positions.values()].map(position => position.y)))
    expect(reverseSkippedGenerationEdge).toMatchObject({ sourceHandle: 'left', targetHandle: 'right', type: 'family-tree' })
    expect(reverseSkippedGenerationEdge?.data?.routeY).toBeGreaterThan(Math.max(...[...positions.values()].map(position => position.y)))
    expect(familyTreeEdgePath(220, 32, 820, 32, 'right', 'left', -80))
      .toBe('M 220 32 H 244 V -80 H 796 V 32 H 820')
    expect(familyTreeEdgePath(820, 32, 220, 32, 'left', 'right', 500))
      .toBe('M 820 32 H 796 V 500 H 244 V 32 H 220')
    expect(familyTreeEdgePath(220, 32, 300, 120, 'right', 'left', undefined, 260))
      .toBe('M 220 32 H 260 V 120 H 300')
  })

  it('distributes adjacent-generation edges across lanes in their generation gap', () => {
    const personIds = {
      parent: '30000000-0000-4000-8000-000000000070',
      childA: '30000000-0000-4000-8000-000000000071',
      childB: '30000000-0000-4000-8000-000000000072',
      childC: '30000000-0000-4000-8000-000000000073',
      childD: '30000000-0000-4000-8000-000000000074',
      childE: '30000000-0000-4000-8000-000000000075'
    }
    const people = Object.entries(personIds).map(([givenName, id]) =>
      personSchema.parse({ id, treeId, givenName, ...metadata() }))
    const relationships = Object.entries(personIds).slice(1).map(([, targetPersonId], index) => relationshipSchema.parse({
      id: `30000000-0000-4000-8000-${String(index + 70).padStart(12, '0')}`,
      treeId,
      relationshipType: 'biological_parent',
      sourcePersonId: personIds.parent,
      targetPersonId,
      ...metadata()
    }))
    const graph = toFamilyGraph(people, relationships, [], undefined, undefined, '', {}, true, 0, 'family-tree')
    const positions = new Map(graph.nodes.map(node => [node.id, node.position]))
    const edgeRoutes = graph.edges.map(edge => edge.data?.routeX)
    const gapStart = positions.get(personIds.parent)!.x + 220
    const gapEnd = positions.get(personIds.childA)!.x

    // Every cross-generation relationship gets its own route lane.
    expect(new Set(edgeRoutes).size).toBe(5)
    expect(edgeRoutes.every(routeX => routeX! > gapStart && routeX! < gapEnd)).toBe(true)
  })

  it('groups recorded spouse pairs and gives same-generation relationships separate edge lanes', () => {
    const siblingIds = ['30000000-0000-4000-8000-000000000020', '30000000-0000-4000-8000-000000000021', '30000000-0000-4000-8000-000000000022']
    const spouseIds = ['30000000-0000-4000-8000-000000000023', '30000000-0000-4000-8000-000000000024', '30000000-0000-4000-8000-000000000025']
    const people = [
      ...siblingIds.map((id, index) => personSchema.parse({ id, treeId, givenName: `Sibling ${index}`, ...metadata() })),
      ...spouseIds.map((id, index) => personSchema.parse({ id, treeId, givenName: `Spouse ${index}`, ...metadata() }))
    ]
    const relationships = [
      ['sibling', siblingIds[0], siblingIds[1]],
      ['sibling', siblingIds[1], siblingIds[2]],
      ['spouse', siblingIds[0], spouseIds[0]],
      ['spouse', siblingIds[1], spouseIds[1]],
      ['spouse', siblingIds[2], spouseIds[2]]
    ].map(([relationshipType, sourcePersonId, targetPersonId], index) => relationshipSchema.parse({
      id: `30000000-0000-4000-8000-${String(index + 30).padStart(12, '0')}`,
      treeId,
      relationshipType,
      sourcePersonId,
      targetPersonId,
      ...metadata()
    }))
    const graph = toFamilyGraph(people, relationships, [], undefined, undefined, '', {}, true, 0, 'family-tree')
    const positions = new Map(graph.nodes.map(node => [node.id, node.position]))
    const spouseEdges = relationships.filter(relationship => relationship.relationshipType === 'spouse')

    for (const relationship of spouseEdges) {
      const sourceY = positions.get(relationship.sourcePersonId)!.y
      const targetY = positions.get(relationship.targetPersonId)!.y
      // Partners stack compactly inside their household: one card height (64) plus the 20px partner gap.
      expect(Math.abs(sourceY - targetY)).toBe(84)
      expect(graph.edges.find(edge => edge.id === relationship.id)).toMatchObject({ sourceHandle: 'bottom', targetHandle: 'top' })
    }
    expect(new Set(spouseEdges.map(relationship => graph.edges.find(edge => edge.id === relationship.id)?.style?.stroke)).size).toBe(1)

    // Sibling edges share a column, so they route on opposite sides with their own lanes.
    const siblingHandles = relationships
      .filter(relationship => relationship.relationshipType === 'sibling')
      .map(relationship => {
        const edge = graph.edges.find(edge => edge.id === relationship.id)
        return `${edge?.sourceHandle}:${edge?.targetHandle}`
      })
    expect(siblingHandles).toEqual(['right:right', 'left:left'])
    expect(new Set(relationships
      .filter(relationship => relationship.relationshipType === 'sibling')
      .map(relationship => graph.edges.find(edge => edge.id === relationship.id)?.data?.routeX)).size).toBe(2)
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
