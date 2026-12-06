import JSZip from 'jszip'
import { z } from 'zod'
import {
  customFieldDefinitionSchema,
  familyEventSchema,
  familyTreeSchema,
  mediaSchema,
  personSchema,
  relationshipSchema,
  relationshipInferenceSuppressionSchema,
  sourceSchema
} from '../domain/family'
import { familyTreeDatabase } from './family-database'

const manifestSchema = z.strictObject({
  format: z.enum(['family-tree-backup', 'family-tree-share']),
  formatVersion: z.literal(1),
  appVersion: z.string(),
  exportedAt: z.iso.datetime(),
  trees: z.array(z.strictObject({ id: z.uuid(), name: z.string() })),
  media: z.array(z.strictObject({ id: z.uuid(), path: z.string(), size: z.number().int().nonnegative() }))
})

const dataFiles = {
  trees: familyTreeSchema.array(),
  people: personSchema.array(),
  relationships: relationshipSchema.array(),
  events: familyEventSchema.array(),
  sources: sourceSchema.array(),
  media: mediaSchema.array(),
  customFields: customFieldDefinitionSchema.array()
}

type ArchiveData = {
  [K in keyof typeof dataFiles]: z.infer<(typeof dataFiles)[K]>
} & { relationshipInferenceSuppressions: z.infer<typeof relationshipInferenceSuppressionSchema>[] }

const safeArchivePath = (path: string): boolean =>
  !path.startsWith('/') && !path.includes('\\') && path.split('/').every(part => part && part !== '.' && part !== '..')

export async function exportBackup(): Promise<Blob> {
  const [trees, people, relationships, events, sources, media, customFields, relationshipInferenceSuppressions, mediaFiles] = await Promise.all([
    familyTreeDatabase.trees.toArray(),
    familyTreeDatabase.people.toArray(),
    familyTreeDatabase.relationships.toArray(),
    familyTreeDatabase.events.toArray(),
    familyTreeDatabase.sources.toArray(),
    familyTreeDatabase.media.toArray(),
    familyTreeDatabase.customFields.toArray(),
    familyTreeDatabase.relationshipInferenceSuppressions.toArray(),
    familyTreeDatabase.mediaFiles.toArray()
  ])
  const filesById = new Map(mediaFiles.map(item => [item.id, item.blob]))
  const inventory = media.map(item => {
    const blob = filesById.get(item.id)
    if (!blob) throw new Error(`Missing original media file for ${item.filename}`)
    return { id: item.id, path: `media/${item.id}`, size: blob.size }
  })

  const zip = new JSZip()
  zip.file('manifest.json', JSON.stringify({
    format: 'family-tree-backup',
    formatVersion: 1,
    appVersion: '1.0.0',
    exportedAt: new Date().toISOString(),
    trees: trees.map(({ id, name }) => ({ id, name })),
    media: inventory
  }))
  const data = { trees, people, relationships, events, sources, media, customFields, relationshipInferenceSuppressions }
  for (const [name, records] of Object.entries(data)) zip.file(`data/${name}.json`, JSON.stringify(records))
  for (const { id, path } of inventory) zip.file(path, filesById.get(id)!)

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } })
}

export async function exportShareSnapshot(treeId: string): Promise<Blob> {
  const [tree, people, relationships, events, sources, customFields, relationshipInferenceSuppressions] = await Promise.all([
    familyTreeDatabase.trees.get(treeId),
    familyTreeDatabase.people.where('treeId').equals(treeId).toArray(),
    familyTreeDatabase.relationships.where('treeId').equals(treeId).toArray(),
    familyTreeDatabase.events.where('treeId').equals(treeId).toArray(),
    familyTreeDatabase.sources.where('treeId').equals(treeId).toArray(),
    familyTreeDatabase.customFields.where('treeId').equals(treeId).toArray(),
    familyTreeDatabase.relationshipInferenceSuppressions.where('treeId').equals(treeId).toArray()
  ])
  if (!tree) throw new Error(`Family tree ${treeId} does not exist`)

  const zip = new JSZip()
  zip.file('manifest.json', JSON.stringify({
    format: 'family-tree-share',
    formatVersion: 1,
    appVersion: '1.0.0',
    exportedAt: new Date().toISOString(),
    trees: [{ id: tree.id, name: tree.name }],
    media: []
  }))
  const data = { trees: [tree], people, relationships, events, sources, media: [], customFields, relationshipInferenceSuppressions }
  for (const [name, records] of Object.entries(data)) zip.file(`data/${name}.json`, JSON.stringify(records))

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } })
}

export async function inspectBackup(file: Blob): Promise<{ treeCount: number; personCount: number; relationshipCount: number; mediaCount: number }> {
  const { data } = await readAndValidateArchive(file)
  return {
    treeCount: data.trees.length,
    personCount: data.people.length,
    relationshipCount: data.relationships.length,
    mediaCount: data.media.length
  }
}

export async function restoreBackup(file: Blob): Promise<void> {
  const { data, blobs, manifest } = await readAndValidateArchive(file)
  if (manifest.format !== 'family-tree-backup') throw new Error('This file is a shared tree snapshot, not a full backup')
  await familyTreeDatabase.transaction(
    'rw',
    [
      familyTreeDatabase.trees,
      familyTreeDatabase.people,
      familyTreeDatabase.relationships,
      familyTreeDatabase.events,
      familyTreeDatabase.sources,
      familyTreeDatabase.media,
      familyTreeDatabase.mediaFiles,
      familyTreeDatabase.customFields,
      familyTreeDatabase.relationshipInferenceSuppressions,
      familyTreeDatabase.visualizerPreferences
    ],
    async () => {
      await Promise.all([
        familyTreeDatabase.trees.clear(),
        familyTreeDatabase.people.clear(),
        familyTreeDatabase.relationships.clear(),
        familyTreeDatabase.events.clear(),
        familyTreeDatabase.sources.clear(),
        familyTreeDatabase.media.clear(),
        familyTreeDatabase.mediaFiles.clear(),
        familyTreeDatabase.customFields.clear(),
        familyTreeDatabase.relationshipInferenceSuppressions.clear(),
        familyTreeDatabase.visualizerPreferences.clear()
      ])
      await Promise.all([
        familyTreeDatabase.trees.bulkPut(data.trees),
        familyTreeDatabase.people.bulkPut(data.people),
        familyTreeDatabase.relationships.bulkPut(data.relationships),
        familyTreeDatabase.events.bulkPut(data.events),
        familyTreeDatabase.sources.bulkPut(data.sources),
        familyTreeDatabase.media.bulkPut(data.media),
        familyTreeDatabase.customFields.bulkPut(data.customFields),
        familyTreeDatabase.relationshipInferenceSuppressions.bulkPut(data.relationshipInferenceSuppressions),
        familyTreeDatabase.mediaFiles.bulkPut(blobs)
      ])
    }
  )
}

export async function readShareSnapshot(file: Blob): Promise<{ manifest: z.infer<typeof manifestSchema>; data: ArchiveData }> {
  const { data, manifest } = await readAndValidateArchive(file)
  if (manifest.format !== 'family-tree-share') throw new Error('The selected file is not a shared tree snapshot')
  if (data.trees.length !== 1) throw new Error('Shared snapshot must contain exactly one tree')
  return { manifest, data }
}

async function readAndValidateArchive(file: Blob): Promise<{ manifest: z.infer<typeof manifestSchema>; data: ArchiveData; blobs: { id: string; blob: Blob }[] }> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(file)
  } catch {
    throw new Error('The selected file is not a valid ZIP backup')
  }

  for (const [path, entry] of Object.entries(zip.files)) {
    const originalPath = entry.unsafeOriginalName || path
    const checkedPath = entry.dir ? originalPath.replace(/\/$/, '') : originalPath
    if (!safeArchivePath(checkedPath)) throw new Error(`Unsafe or unsupported archive path: ${originalPath}`)
  }

  const manifestEntry = zip.file('manifest.json')
  if (!manifestEntry) throw new Error('Backup manifest is missing')
  let manifest: z.infer<typeof manifestSchema>
  try {
    manifest = manifestSchema.parse(JSON.parse(await manifestEntry.async('string')))
  } catch {
    throw new Error('Backup manifest is malformed or uses an unsupported version')
  }

  const dataEntries: Record<string, unknown> = {}
  for (const name of Object.keys(dataFiles) as (keyof typeof dataFiles)[]) {
    const entry = zip.file(`data/${name}.json`)
    if (!entry) throw new Error(`Backup data file data/${name}.json is missing`)
    try {
      dataEntries[name] = JSON.parse(await entry.async('string'))
    } catch {
      throw new Error(`Backup data file data/${name}.json is malformed`)
    }
  }

  let data: ArchiveData
  try {
    const suppressionEntry = zip.file('data/relationshipInferenceSuppressions.json')
    const relationshipInferenceSuppressions = suppressionEntry
      ? relationshipInferenceSuppressionSchema.array().parse(JSON.parse(await suppressionEntry.async('string')))
      : []
    data = {
      ...Object.fromEntries(Object.entries(dataFiles).map(([name, schema]) => [name, schema.parse(dataEntries[name])])),
      relationshipInferenceSuppressions
    } as ArchiveData
  } catch (error) {
    throw new Error(`Backup records failed validation: ${error instanceof Error ? error.message : 'invalid data'}`)
  }

  const treeIds = new Set(data.trees.map(tree => tree.id))
  const peopleById = new Map(data.people.map(person => [person.id, person]))
  const sourcesById = new Map(data.sources.map(source => [source.id, source]))
  const eventsById = new Map(data.events.map(event => [event.id, event]))
  const relationshipsById = new Map(data.relationships.map(relationship => [relationship.id, relationship]))
  const ensureUniqueIds = (records: { id: string }[], entity: string) => {
    if (new Set(records.map(record => record.id)).size !== records.length) throw new Error(`Backup contains duplicate ${entity} IDs`)
  }
  const ensureTree = (treeId: string) => {
    if (!treeIds.has(treeId)) throw new Error(`Record references missing family tree ${treeId}`)
  }
  const ensureSources = (ids: string[], treeId: string) => {
    if (ids.some(id => sourcesById.get(id)?.treeId !== treeId)) throw new Error('Record references a missing source or a source in another tree')
  }
  const ensureCustomValues = (treeId: string, target: 'person' | 'relationship' | 'event' | 'media', values: Record<string, unknown>) => {
    const definitions = data.customFields.filter(field => field.treeId === treeId && field.target === target)
    const byKey = new Map(definitions.map(field => [field.key, field]))
    for (const definition of definitions) {
      if (definition.required && isEmptyCustomValue(values[definition.key])) throw new Error(`Required custom field is missing: ${definition.name}`)
    }
    for (const [key, value] of Object.entries(values)) {
      const field = byKey.get(key)
      if (!field) throw new Error(`Record uses undefined custom field ${key}`)
      const valid = isEmptyCustomValue(value) || (
        ['text', 'long_text'].includes(field.type) ? typeof value === 'string' :
          field.type === 'number' ? typeof value === 'number' && Number.isFinite(value) :
            field.type === 'date' ? typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) :
              field.type === 'boolean' ? typeof value === 'boolean' :
                field.type === 'choice' ? typeof value === 'string' && field.options.includes(value) :
                  field.type === 'multi_choice' ? Array.isArray(value) && value.every(option => typeof option === 'string' && field.options.includes(option)) :
                    typeof value === 'string' && URL.canParse(value)
      )
      if (!valid) throw new Error(`Custom field value is invalid: ${field.name}`)
    }
  }

  const isEmptyCustomValue = (value: unknown) => value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)

  ensureUniqueIds(data.trees, 'tree')
  ensureUniqueIds(data.people, 'person')
  ensureUniqueIds(data.relationships, 'relationship')
  ensureUniqueIds(data.events, 'event')
  ensureUniqueIds(data.sources, 'source')
  ensureUniqueIds(data.media, 'media')
  ensureUniqueIds(data.customFields, 'custom field')
  ensureUniqueIds(data.relationshipInferenceSuppressions, 'relationship inference suppression')
  if (new Set(data.customFields.map(field => `${field.treeId}:${field.target}:${field.key}`)).size !== data.customFields.length) throw new Error('Backup contains duplicate custom field keys')
  for (const person of data.people) {
    ensureTree(person.treeId)
    ensureSources(person.sourceIds, person.treeId)
    ensureCustomValues(person.treeId, 'person', person.customFields)
  }
  for (const source of data.sources) ensureTree(source.treeId)
  for (const field of data.customFields) ensureTree(field.treeId)
  for (const relationship of data.relationships) {
    ensureTree(relationship.treeId)
    if ([relationship.sourcePersonId, relationship.targetPersonId].some(id => peopleById.get(id)?.treeId !== relationship.treeId)) throw new Error('Relationship endpoints are missing or belong to another tree')
    if (['sibling', 'half_sibling', 'step_sibling', 'spouse', 'former_spouse', 'partner'].includes(relationship.relationshipType) && relationship.sourcePersonId > relationship.targetPersonId) throw new Error('Symmetric relationship IDs are not in canonical order')
    ensureSources(relationship.sourceIds, relationship.treeId)
    ensureCustomValues(relationship.treeId, 'relationship', relationship.customFields)
  }
  for (const suppression of data.relationshipInferenceSuppressions) {
    ensureTree(suppression.treeId)
    if ([suppression.sourcePersonId, suppression.targetPersonId].some(id => peopleById.get(id)?.treeId !== suppression.treeId)) throw new Error('Relationship inference suppression endpoints are missing or belong to another tree')
    if (suppression.id !== `${suppression.treeId}:${suppression.relationshipType}:${suppression.sourcePersonId}:${suppression.targetPersonId}`) throw new Error('Relationship inference suppression ID is invalid')
  }
  for (const event of data.events) {
    ensureTree(event.treeId)
    if (event.participants.some(person => peopleById.get(person.personId)?.treeId !== event.treeId)) throw new Error('Event participants are missing or belong to another tree')
    ensureSources(event.sourceIds, event.treeId)
    ensureCustomValues(event.treeId, 'event', event.customFields)
  }
  for (const media of data.media) {
    ensureTree(media.treeId)
    if (media.personIds.some(id => peopleById.get(id)?.treeId !== media.treeId)) throw new Error('Media references a missing person')
    if (media.eventIds.some(id => eventsById.get(id)?.treeId !== media.treeId) || media.relationshipIds.some(id => relationshipsById.get(id)?.treeId !== media.treeId)) throw new Error('Media references a missing event or relationship')
    ensureSources(media.sourceIds, media.treeId)
    ensureCustomValues(media.treeId, 'media', media.customFields)
  }

  if (manifest.trees.length !== data.trees.length || manifest.trees.some(item => !data.trees.some(tree => tree.id === item.id && tree.name === item.name))) throw new Error('Manifest tree inventory does not match backup data')
  if (manifest.media.length !== data.media.length || manifest.media.some(item => !data.media.some(media => media.id === item.id && media.size === item.size))) throw new Error('Manifest media inventory does not match backup data')
  const allowedPaths = new Set([
    'manifest.json', 'data/', 'media/', 'data/relationshipInferenceSuppressions.json',
    ...Object.keys(dataFiles).map(name => `data/${name}.json`),
    ...manifest.media.map(item => `media/${item.id}`)
  ])
  for (const path of Object.keys(zip.files)) {
    if (!allowedPaths.has(path) && !allowedPaths.has(path.replace(/\/$/, ''))) throw new Error(`Unexpected archive entry: ${path}`)
  }
  const blobs: { id: string; blob: Blob }[] = []
  for (const item of manifest.media) {
    const expectedPath = `media/${item.id}`
    if (item.path !== expectedPath || !safeArchivePath(item.path)) throw new Error('Backup contains an invalid media path')
    const entry = zip.file(item.path)
    if (!entry) throw new Error(`Original media file is missing: ${item.id}`)
    const blob = await entry.async('blob')
    const metadata = data.media.find(media => media.id === item.id)!
    if (blob.size !== item.size || blob.size !== metadata.size) throw new Error(`Media size does not match metadata: ${metadata.filename}`)
    blobs.push({ id: item.id, blob })
  }

  return { manifest, data, blobs }
}