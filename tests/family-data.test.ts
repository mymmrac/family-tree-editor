import { beforeEach, describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import { personSchema } from '../app/domain/family'
import { familyTreeDatabase } from '../app/persistence/family-database'
import {
  deletePerson,
  getVisualizerPreference,
  listEvents,
  listMedia,
  listPeople,
  listRelationships,
  saveCustomField,
  saveEvent,
  saveFamilyTree,
  saveMedia,
  savePerson,
  saveRelationship,
  saveVisualizerPreference
} from '../app/persistence/family-repository'

const treeId = '00000000-0000-4000-8000-000000000001'
const personOneId = '00000000-0000-4000-8000-000000000002'
const personTwoId = '00000000-0000-4000-8000-000000000003'

function metadata() {
  const now = new Date().toISOString()
  return { createdAt: now, updatedAt: now }
}

async function seedFamily(): Promise<void> {
  await saveFamilyTree({ id: treeId, name: 'Test family', ...metadata() })
  await savePerson({ id: personOneId, treeId, givenName: 'Ada', ...metadata() })
  await savePerson({ id: personTwoId, treeId, givenName: 'Grace', ...metadata() })
}

beforeEach(async () => {
  await familyTreeDatabase.open()
  await familyTreeDatabase.transaction('rw', [
    familyTreeDatabase.trees,
    familyTreeDatabase.people,
    familyTreeDatabase.relationships,
    familyTreeDatabase.relationshipInferenceSuppressions,
    familyTreeDatabase.events,
    familyTreeDatabase.sources,
    familyTreeDatabase.media,
    familyTreeDatabase.mediaFiles,
    familyTreeDatabase.customFields,
    familyTreeDatabase.visualizerPreferences
  ], async () => {
    await Promise.all([
      familyTreeDatabase.trees.clear(), familyTreeDatabase.people.clear(),
      familyTreeDatabase.relationships.clear(), familyTreeDatabase.relationshipInferenceSuppressions.clear(), familyTreeDatabase.events.clear(),
      familyTreeDatabase.sources.clear(), familyTreeDatabase.media.clear(),
      familyTreeDatabase.mediaFiles.clear(), familyTreeDatabase.customFields.clear(),
      familyTreeDatabase.visualizerPreferences.clear()
    ])
  })
})

describe('family record integrity', () => {
  it.each([undefined, 'female', 'male', 'other'] as const)('accepts gender value %s', gender => {
    expect(personSchema.parse({
      id: personOneId, treeId, givenName: 'Ada', gender, ...metadata()
    }).gender).toBe(gender)
  })

  it.each(['non_binary', 'unknown', 'agender'])('rejects removed gender value %s', gender => {
    expect(() => personSchema.parse({
      id: personOneId, treeId, givenName: 'Ada', gender, ...metadata()
    })).toThrow()
  })

  it('stores reactive visualizer preference data without IndexedDB clone errors', async () => {
    await seedFamily()
    const hiddenTypes = reactive(['sibling'])

    await saveVisualizerPreference(treeId, 'workspace', {
      visualizer: 'network',
      hiddenRelationshipTypes: hiddenTypes
    })

    expect((await getVisualizerPreference(treeId, 'workspace'))?.data).toEqual({
      visualizer: 'network',
      hiddenRelationshipTypes: ['sibling']
    })
  })

  it('stores symmetric relationships as one normalized pair and rejects endpoints outside the tree', async () => {
    await seedFamily()
    const saved = await saveRelationship({
      id: crypto.randomUUID(), treeId, relationshipType: 'partner',
      sourcePersonId: personTwoId, targetPersonId: personOneId, ...metadata()
    })

    expect(saved.sourcePersonId).toBe(personOneId)
    expect(await listRelationships(treeId)).toHaveLength(1)
    await expect(saveRelationship({
      id: crypto.randomUUID(), treeId, relationshipType: 'partner',
      sourcePersonId: personOneId, targetPersonId: personTwoId, ...metadata()
    })).rejects.toThrow('This relationship already exists')
    await expect(saveRelationship({
      id: crypto.randomUUID(), treeId, relationshipType: 'biological_parent',
      sourcePersonId: personOneId, targetPersonId: '00000000-0000-4000-8000-000000000009', ...metadata()
    })).rejects.toThrow('Both relationship endpoints must exist in the same family tree')
  })

  it('cascades person deletion through relationships, person-only media, and events without deleting shared media', async () => {
    await seedFamily()
    const now = new Date().toISOString()
    await saveRelationship({
      id: '00000000-0000-4000-8000-000000000004', treeId, relationshipType: 'biological_parent',
      sourcePersonId: personOneId, targetPersonId: personTwoId, ...metadata()
    })
    await saveEvent({
      id: '00000000-0000-4000-8000-000000000005', treeId, type: 'birth', title: 'Birth',
      participants: [{ personId: personOneId }], ...metadata()
    })
    await saveEvent({
      id: '00000000-0000-4000-8000-000000000009', treeId, type: 'marriage', title: 'Shared event',
      participants: [{ personId: personOneId }, { personId: personTwoId }], ...metadata()
    })
    await saveMedia({
      id: '00000000-0000-4000-8000-000000000006', treeId, personIds: [personOneId],
      kind: 'photo', filename: 'ada.png', mimeType: 'image/png', size: 3, isPrimary: true, createdAt: now
    }, new Blob(['img'], { type: 'image/png' }))
    await saveMedia({
      id: '00000000-0000-4000-8000-000000000007', treeId, personIds: [personOneId, personTwoId],
      kind: 'photo', filename: 'shared.png', mimeType: 'image/png', size: 3, isPrimary: true, createdAt: now
    }, new Blob(['img'], { type: 'image/png' }))
    await saveMedia({
      id: '00000000-0000-4000-8000-000000000010', treeId, personIds: [personOneId],
      eventIds: ['00000000-0000-4000-8000-000000000009'], kind: 'document',
      filename: 'event-record.pdf', mimeType: 'application/pdf', size: 3, isPrimary: false, createdAt: now
    }, new Blob(['pdf'], { type: 'application/pdf' }))

    const result = await deletePerson(treeId, personOneId)

    expect(result.relationshipsDeleted).toBe(1)
    expect(await listPeople(treeId)).toHaveLength(1)
    expect(await listRelationships(treeId)).toHaveLength(0)
    expect(await listEvents(treeId)).toHaveLength(1)
    expect((await listEvents(treeId))[0]?.participants).toEqual([{ personId: personTwoId }])
    const remainingMedia = await listMedia(treeId)
    expect(remainingMedia.find(item => item.filename === 'shared.png')?.personIds).toEqual([personTwoId])
    expect(remainingMedia.find(item => item.filename === 'event-record.pdf')).toMatchObject({
      personIds: [], eventIds: ['00000000-0000-4000-8000-000000000009']
    })
    expect(await familyTreeDatabase.mediaFiles.get('00000000-0000-4000-8000-000000000006')).toBeUndefined()
  })

  it('preserves custom values when a field key is renamed', async () => {
    await seedFamily()
    const now = new Date().toISOString()
    const fieldId = '00000000-0000-4000-8000-000000000008'
    await saveCustomField({
      id: fieldId, treeId, name: 'Nickname', key: 'nickname', target: 'person', type: 'text',
      options: [], required: false, ...metadata()
    })
    const person = await familyTreeDatabase.people.get(personOneId)
    await savePerson({ ...person!, customFields: { nickname: 'Ada Lovelace' }, updatedAt: now })
    await saveCustomField({
      id: fieldId, treeId, name: 'Preferred alias', key: 'preferred_alias', target: 'person', type: 'text',
      options: [], required: false, ...metadata()
    })

    expect((await familyTreeDatabase.people.get(personOneId))?.customFields).toEqual({ preferred_alias: 'Ada Lovelace' })
  })
})