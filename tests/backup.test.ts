import JSZip from 'jszip'
import { beforeEach, describe, expect, it } from 'vitest'
import { familyTreeDatabase } from '../app/persistence/family-database'
import { exportBackup, exportShareSnapshot, inspectBackup, readShareSnapshot, restoreBackup } from '../app/persistence/backup'
import { listPeople, saveFamilyTree, savePerson } from '../app/persistence/family-repository'

const treeId = '10000000-0000-4000-8000-000000000001'
const personId = '10000000-0000-4000-8000-000000000002'

function metadata() {
  const now = new Date().toISOString()
  return { createdAt: now, updatedAt: now }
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

describe('ZIP backup restore', () => {
  it('exports and restores records with binary media intact', async () => {
    await saveFamilyTree({ id: treeId, name: 'Archive family', ...metadata() })
    await savePerson({ id: personId, treeId, givenName: 'Katherine', ...metadata() })
    await familyTreeDatabase.media.put({
      id: '10000000-0000-4000-8000-000000000003', treeId, personIds: [personId],
      eventIds: [], relationshipIds: [], sourceIds: [], kind: 'photo', filename: 'portrait.png',
      mimeType: 'image/png', size: 4, customFields: {}, isPrimary: true, createdAt: new Date().toISOString()
    })
    await familyTreeDatabase.mediaFiles.put({ id: '10000000-0000-4000-8000-000000000003', blob: new Blob(['data']) })

    const backup = await exportBackup()
    expect(await inspectBackup(backup)).toEqual({ treeCount: 1, personCount: 1, relationshipCount: 0, mediaCount: 1 })
    await familyTreeDatabase.people.clear()
    await restoreBackup(backup)

    expect((await listPeople(treeId))[0]?.givenName).toBe('Katherine')
    expect(await familyTreeDatabase.mediaFiles.get('10000000-0000-4000-8000-000000000003')).toMatchObject({ blob: expect.any(Blob) })
  })

  it('exports and restores relationship inference suppressions', async () => {
    await saveFamilyTree({ id: treeId, name: 'Archive family', ...metadata() })
    await savePerson({ id: personId, treeId, givenName: 'Katherine', ...metadata() })
    const suppression = {
      id: `${treeId}:biological_parent:${personId}:10000000-0000-4000-8000-000000000003`,
      treeId,
      relationshipType: 'biological_parent',
      sourcePersonId: personId,
      targetPersonId: '10000000-0000-4000-8000-000000000003'
    }
    await familyTreeDatabase.relationshipInferenceSuppressions.put(suppression)
    await savePerson({ id: suppression.targetPersonId, treeId, givenName: 'Child', ...metadata() })

    const backup = await exportBackup()
    await familyTreeDatabase.relationshipInferenceSuppressions.clear()
    await restoreBackup(backup)

    expect(await familyTreeDatabase.relationshipInferenceSuppressions.get(suppression.id)).toEqual(suppression)
  })

  it('accepts older backups without relationship inference suppressions', async () => {
    await saveFamilyTree({ id: treeId, name: 'Archive family', ...metadata() })
    const zip = await JSZip.loadAsync(await exportBackup())
    zip.remove('data/relationshipInferenceSuppressions.json')

    expect(await inspectBackup(await zip.generateAsync({ type: 'blob' }))).toEqual({
      treeCount: 1,
      personCount: 0,
      relationshipCount: 0,
      mediaCount: 0
    })
  })

  it('rejects invalid relationship references before replacing existing data', async () => {
    await saveFamilyTree({ id: treeId, name: 'Kept family', ...metadata() })
    await savePerson({ id: personId, treeId, givenName: 'Existing', ...metadata() })
    await saveFamilyTree({ id: '10000000-0000-4000-8000-000000000004', name: 'Export family', ...metadata() })
    const backup = await exportBackup()
    const zip = await JSZip.loadAsync(backup)
    zip.file('data/relationships.json', JSON.stringify([{
      id: '10000000-0000-4000-8000-000000000005', treeId,
      relationshipType: 'biological_parent', sourcePersonId: personId,
      targetPersonId: '10000000-0000-4000-8000-000000000006', ...metadata(), sourceIds: [], customFields: {}
    }]))
    const invalidBackup = await zip.generateAsync({ type: 'blob' })

    await expect(restoreBackup(invalidBackup)).rejects.toThrow('Relationship endpoints are missing or belong to another tree')
    expect((await listPeople(treeId))[0]?.givenName).toBe('Existing')
    expect(await familyTreeDatabase.trees.count()).toBe(2)
  })

  it('rejects ZIP entries with unsafe paths', async () => {
    await saveFamilyTree({ id: treeId, name: 'Safe family', ...metadata() })
    const zip = await JSZip.loadAsync(await exportBackup())
    zip.file('../outside.json', '{}')
    const unsafeBackup = await zip.generateAsync({ type: 'blob' })

    await expect(inspectBackup(unsafeBackup)).rejects.toThrow('Unsafe or unsupported archive path')
  })

  it('exports a read-only single-tree share snapshot without media files', async () => {
    await saveFamilyTree({ id: treeId, name: 'Shared family', ...metadata() })
    await savePerson({ id: personId, treeId, givenName: 'Katherine', ...metadata() })
    await familyTreeDatabase.media.put({
      id: '10000000-0000-4000-8000-000000000003', treeId, personIds: [personId],
      eventIds: [], relationshipIds: [], sourceIds: [], kind: 'photo', filename: 'portrait.png',
      mimeType: 'image/png', size: 4, customFields: {}, isPrimary: true, createdAt: new Date().toISOString()
    })
    await familyTreeDatabase.mediaFiles.put({ id: '10000000-0000-4000-8000-000000000003', blob: new Blob(['data']) })

    const snapshot = await exportShareSnapshot(treeId)
    const zip = await JSZip.loadAsync(snapshot)
    expect(zip.file('manifest.json')).not.toBeNull()
    expect(zip.file('media/10000000-0000-4000-8000-000000000003')).toBeNull()

    const { manifest, data } = await readShareSnapshot(snapshot)
    expect(manifest.format).toBe('family-tree-share')
    expect(data.trees).toHaveLength(1)
    expect(data.people[0]?.givenName).toBe('Katherine')
    expect(data.media).toEqual([])

    await expect(restoreBackup(snapshot)).rejects.toThrow('shared tree snapshot')
  })
})