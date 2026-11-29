import { describe, expect, it } from 'vitest'
import { personSchema, relationshipSchema } from '../app/domain/family'
import { toFamilyGraph } from '../app/presentation/vue-flow-adapter'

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
      personSchema.parse({ id: personOneId, treeId, givenName: 'Ada', ...metadata() }),
      personSchema.parse({ id: personTwoId, treeId, givenName: 'Grace', ...metadata() })
    ]
    const relationship = relationshipSchema.parse({
      id: '30000000-0000-4000-8000-000000000004', treeId,
      relationshipType: 'partner', sourcePersonId: personOneId, targetPersonId: personTwoId, ...metadata()
    })

    const visibleGraph = toFamilyGraph(people, [relationship], [], type => `label:${type}`)
    const hiddenGraph = toFamilyGraph(people, [relationship], ['partner'])

    expect(visibleGraph.nodes.map(node => node.id)).toEqual([personOneId, personTwoId])
    expect(visibleGraph.edges).toMatchObject([{ source: personOneId, target: personTwoId, label: 'label:partner' }])
    expect(hiddenGraph.edges).toHaveLength(0)
    expect(relationship).toMatchObject({ sourcePersonId: personOneId, targetPersonId: personTwoId, relationshipType: 'partner' })
  })
})