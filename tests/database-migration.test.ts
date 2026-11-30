import Dexie from 'dexie'
import { expect, it } from 'vitest'
import { familyTreeDatabase } from '../app/persistence/family-database'

const treeId = '20000000-0000-4000-8000-000000000001'
const personId = '20000000-0000-4000-8000-000000000002'
const relationshipId = '20000000-0000-4000-8000-000000000003'

it('migrates existing records and preserves legacy date expressions', async () => {
  const legacyDatabase = new Dexie('family-tree')
  legacyDatabase.version(1).stores({
    trees: 'id, updatedAt',
    people: 'id, treeId, [treeId+givenName], [treeId+familyName], updatedAt',
    relationships: 'id, treeId, sourcePersonId, targetPersonId, relationshipType, [treeId+sourcePersonId], [treeId+targetPersonId]'
  })
  await legacyDatabase.open()
  const now = new Date().toISOString()
  await legacyDatabase.table('trees').put({ id: treeId, name: 'Legacy', createdAt: now, updatedAt: now })
  await legacyDatabase.table('people').put({
    id: personId, treeId, givenName: 'Legacy person', birthDate: 'circa 1900', tags: ['old'], gender: 'non_binary', createdAt: now, updatedAt: now
  })
  await legacyDatabase.table('people').put({
    id: '20000000-0000-4000-8000-000000000005', treeId, givenName: 'Other person', gender: 'other', createdAt: now, updatedAt: now
  })
  await legacyDatabase.table('relationships').put({
    id: relationshipId, treeId, relationshipType: 'partner', sourcePersonId: personId,
    targetPersonId: '20000000-0000-4000-8000-000000000004', startDate: '1900', createdAt: now, updatedAt: now
  })
  legacyDatabase.close()

  await familyTreeDatabase.open()
  const migratedPerson = await familyTreeDatabase.people.get(personId)
  const migratedOtherPerson = await familyTreeDatabase.people.get('20000000-0000-4000-8000-000000000005')
  const migratedRelationship = await familyTreeDatabase.relationships.get(relationshipId)

  expect(migratedPerson).toMatchObject({
    birthDate: { display: 'circa 1900', precision: 'unknown' }, aliases: [], languages: [], sourceIds: [], livingStatus: 'unknown'
  })
  expect(migratedPerson).not.toHaveProperty('gender')
  expect(migratedOtherPerson?.gender).toBe('other')
  expect(migratedRelationship?.startDate).toMatchObject({ display: '1900', precision: 'year', year: 1900 })

  familyTreeDatabase.close()
  await Dexie.delete('family-tree')
})