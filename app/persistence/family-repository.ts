import { z } from 'zod'
import { toRaw } from 'vue'
import {
  customFieldDefinitionSchema,
  familyEventSchema,
  familyTreeSchema,
  mediaSchema,
  personSchema,
  relationshipSchema,
  sourceSchema,
  type CustomFieldDefinition,
  type FamilyEvent,
  type FamilyTree,
  type Media,
  type Person,
  type Relationship,
  type RelationshipInferenceSuppression,
  type Source,
  type VisualizerPreference,
  visualizerPreferenceSchema
} from '../domain/family'
import { inferAutomaticRelationships } from '../domain/automatic-relationships'
import { familyTreeDatabase } from './family-database'

export async function saveFamilyTree(input: unknown): Promise<FamilyTree> {
  const tree = familyTreeSchema.parse(input)
  await familyTreeDatabase.trees.put(tree)
  return tree
}

async function touchFamilyTree(treeId: string): Promise<void> {
  await familyTreeDatabase.trees.update(treeId, { updatedAt: new Date().toISOString() })
}

export async function savePerson(input: unknown): Promise<Person> {
  const person = personSchema.parse(input)

  await familyTreeDatabase.transaction('rw', [
    familyTreeDatabase.trees, familyTreeDatabase.people, familyTreeDatabase.sources, familyTreeDatabase.customFields
  ], async () => {
    if (!await familyTreeDatabase.trees.get(person.treeId)) {
      throw new Error(`Family tree ${person.treeId} does not exist`)
    }

    const existingPerson = await familyTreeDatabase.people.get(person.id)
    if (existingPerson && existingPerson.treeId !== person.treeId) {
      throw new Error(`Person ${person.id} already belongs to another family tree`)
    }

    await validateSources(person.treeId, person.sourceIds)
    await validateCustomValues(person.treeId, 'person', person.customFields)
    await familyTreeDatabase.people.put(person)
    await touchFamilyTree(person.treeId)
  })

  return person
}

export async function saveRelationship(input: unknown): Promise<Relationship> {
  const parsed = relationshipSchema.parse(input)
  const symmetricTypes = new Set(['sibling', 'half_sibling', 'step_sibling', 'spouse', 'former_spouse', 'partner'])
  const normalized = symmetricTypes.has(parsed.relationshipType) && parsed.sourcePersonId > parsed.targetPersonId
    ? { ...parsed, sourcePersonId: parsed.targetPersonId, targetPersonId: parsed.sourcePersonId }
    : parsed
  const relationship = { ...normalized, origin: 'manual' as const }

  await familyTreeDatabase.transaction(
    'rw',
    [
      familyTreeDatabase.trees,
      familyTreeDatabase.people,
      familyTreeDatabase.relationships,
      familyTreeDatabase.relationshipInferenceSuppressions,
      familyTreeDatabase.sources,
      familyTreeDatabase.customFields
    ],
    async () => {
      if (!await familyTreeDatabase.trees.get(relationship.treeId)) {
        throw new Error(`Family tree ${relationship.treeId} does not exist`)
      }

      const existingRelationship = await familyTreeDatabase.relationships.get(relationship.id)
      if (existingRelationship && existingRelationship.treeId !== relationship.treeId) throw new Error('Relationship already belongs to another family tree')

      const endpoints = await familyTreeDatabase.people.bulkGet([
        relationship.sourcePersonId,
        relationship.targetPersonId
      ])

      if (endpoints.some(person => !person || person.treeId !== relationship.treeId)) {
        throw new Error('Both relationship endpoints must exist in the same family tree')
      }

      const existingRelationships = await familyTreeDatabase.relationships.where('treeId').equals(relationship.treeId).toArray()
      if (existingRelationships.some(item => item.id !== relationship.id && item.relationshipType === relationship.relationshipType &&
        item.sourcePersonId === relationship.sourcePersonId && item.targetPersonId === relationship.targetPersonId)) {
        throw new Error('This relationship already exists')
      }

      await validateSources(relationship.treeId, relationship.sourceIds)
      await validateCustomValues(relationship.treeId, 'relationship', relationship.customFields)

      if (existingRelationship?.origin === 'automatic' && (
        existingRelationship.relationshipType !== relationship.relationshipType ||
        existingRelationship.sourcePersonId !== relationship.sourcePersonId ||
        existingRelationship.targetPersonId !== relationship.targetPersonId
      )) {
        await familyTreeDatabase.relationshipInferenceSuppressions.put(createRelationshipInferenceSuppression(existingRelationship))
      }

      await familyTreeDatabase.relationships.put(relationship)

      const currentRelationships = existingRelationships.filter(item => item.id !== relationship.id)
      currentRelationships.push(relationship)
      const suppressions = await familyTreeDatabase.relationshipInferenceSuppressions.where('treeId').equals(relationship.treeId).toArray()
      const suppressedIds = new Set(suppressions.map(suppression => suppression.id))
      const hasRequiredRelationshipCustomFields = await familyTreeDatabase.customFields
        .where('[treeId+target]')
        .equals([relationship.treeId, 'relationship'])
        .filter(field => field.required)
        .count() > 0

      while (true) {
        let inferredAny = false
        for (const candidate of inferAutomaticRelationships(currentRelationships)) {
          const pairKey = relationshipPairKey(candidate.sourcePersonId, candidate.targetPersonId)
          if (currentRelationships.some(item => relationshipPairKey(item.sourcePersonId, item.targetPersonId) === pairKey)) continue

          const suppression = createRelationshipInferenceSuppression({ treeId: relationship.treeId, ...candidate })
          if (suppressedIds.has(suppression.id) || hasRequiredRelationshipCustomFields) continue

          const now = new Date().toISOString()
          const inferred = relationshipSchema.parse({
            id: crypto.randomUUID(),
            treeId: relationship.treeId,
            ...candidate,
            origin: 'automatic',
            createdAt: now,
            updatedAt: now
          })

          await familyTreeDatabase.relationships.put(inferred)
          currentRelationships.push(inferred)
          inferredAny = true
        }

        if (!inferredAny) break
      }

      await touchFamilyTree(relationship.treeId)
    }
  )

  return relationship
}

function relationshipPairKey(sourcePersonId: string, targetPersonId: string): string {
  return sourcePersonId < targetPersonId
    ? `${sourcePersonId}:${targetPersonId}`
    : `${targetPersonId}:${sourcePersonId}`
}

function createRelationshipInferenceSuppression(
  relationship: Pick<Relationship, 'treeId' | 'relationshipType' | 'sourcePersonId' | 'targetPersonId'>
): RelationshipInferenceSuppression {
  const symmetricTypes = new Set(['sibling', 'half_sibling', 'step_sibling', 'spouse', 'former_spouse', 'partner'])
  const [sourcePersonId, targetPersonId] = symmetricTypes.has(relationship.relationshipType) && relationship.sourcePersonId > relationship.targetPersonId
    ? [relationship.targetPersonId, relationship.sourcePersonId]
    : [relationship.sourcePersonId, relationship.targetPersonId]

  return {
    id: `${relationship.treeId}:${relationship.relationshipType}:${sourcePersonId}:${targetPersonId}`,
    treeId: relationship.treeId,
    relationshipType: relationship.relationshipType,
    sourcePersonId,
    targetPersonId
  }
}

export async function listPeople(treeId: string): Promise<Person[]> {
  return familyTreeDatabase.people.where('treeId').equals(treeId).toArray()
}

export async function listFamilyTrees(): Promise<FamilyTree[]> {
  return familyTreeDatabase.trees.orderBy('updatedAt').reverse().toArray()
}

export async function listRelationships(treeId: string): Promise<Relationship[]> {
  return familyTreeDatabase.relationships.where('treeId').equals(treeId).toArray()
}

async function validateSources(treeId: string, sourceIds: string[]): Promise<void> {
  const sources = await familyTreeDatabase.sources.bulkGet(sourceIds)
  if (sources.some(source => !source || source.treeId !== treeId)) throw new Error('Sources must belong to the same family tree')
}

async function validateCustomValues(
  treeId: string,
  target: 'person' | 'relationship' | 'event' | 'media',
  values: Record<string, unknown>
): Promise<void> {
  const definitions = await familyTreeDatabase.customFields.where('[treeId+target]').equals([treeId, target]).toArray()
  const byKey = new Map(definitions.map(field => [field.key, field]))
  for (const definition of definitions) {
    if (definition.required && isEmptyCustomValue(values[definition.key])) throw new Error(`Custom field ${definition.name} is required`)
  }
  for (const [key, value] of Object.entries(values)) {
    const definition = byKey.get(key)
    if (!definition) throw new Error(`Custom field ${key} is not defined for ${target}`)
    if (!isEmptyCustomValue(value) && !isValidCustomValue(definition, value)) throw new Error(`Custom field ${definition.name} has an invalid value`)
  }
}

function isEmptyCustomValue(value: unknown): boolean {
  return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)
}

function isValidCustomValue(field: CustomFieldDefinition, value: unknown): boolean {
  return ['text', 'long_text'].includes(field.type) ? typeof value === 'string' :
    field.type === 'number' ? typeof value === 'number' && Number.isFinite(value) :
      field.type === 'date' ? typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) :
        field.type === 'boolean' ? typeof value === 'boolean' :
          field.type === 'choice' ? typeof value === 'string' && field.options.includes(value) :
            field.type === 'multi_choice' ? Array.isArray(value) && value.every(option => typeof option === 'string' && field.options.includes(option)) :
              typeof value === 'string' && z.url().safeParse(value).success
}

export async function deleteRelationship(treeId: string, relationshipId: string): Promise<void> {
  await familyTreeDatabase.transaction('rw', [
    familyTreeDatabase.trees,
    familyTreeDatabase.relationships,
    familyTreeDatabase.relationshipInferenceSuppressions,
    familyTreeDatabase.media,
    familyTreeDatabase.mediaFiles
  ], async () => {
    const relationship = await familyTreeDatabase.relationships.get(relationshipId)
    if (!relationship || relationship.treeId !== treeId) throw new Error('Relationship does not exist')
    if (relationship.origin === 'automatic') {
      await familyTreeDatabase.relationshipInferenceSuppressions.put(createRelationshipInferenceSuppression(relationship))
    }
    const media = await familyTreeDatabase.media.where('treeId').equals(treeId).toArray()
    const removeMedia = media.filter(item => item.relationshipIds.includes(relationshipId) && !item.personIds.length && !item.eventIds.length && item.relationshipIds.length === 1)
    await familyTreeDatabase.media.bulkDelete(removeMedia.map(item => item.id))
    await familyTreeDatabase.mediaFiles.bulkDelete(removeMedia.map(item => item.id))
    await Promise.all(media.filter(item => item.relationshipIds.includes(relationshipId) && !removeMedia.some(removed => removed.id === item.id)).map(item => familyTreeDatabase.media.update(item.id, {
      relationshipIds: item.relationshipIds.filter(id => id !== relationshipId)
    })))
    await familyTreeDatabase.relationships.delete(relationshipId)
    await touchFamilyTree(treeId)
  })
}

export async function saveEvent(input: unknown): Promise<FamilyEvent> {
  const event = familyEventSchema.parse(input)

  await familyTreeDatabase.transaction('rw', [
    familyTreeDatabase.trees, familyTreeDatabase.people, familyTreeDatabase.events,
    familyTreeDatabase.sources, familyTreeDatabase.customFields
  ], async () => {
    if (!await familyTreeDatabase.trees.get(event.treeId)) throw new Error('Family tree does not exist')
    const existing = await familyTreeDatabase.events.get(event.id)
    if (existing && existing.treeId !== event.treeId) throw new Error('Event already belongs to another family tree')
    const participants = await familyTreeDatabase.people.bulkGet(event.participants.map(participant => participant.personId))
    if (participants.some(person => !person || person.treeId !== event.treeId)) throw new Error('Event participants must belong to the same family tree')
    await validateSources(event.treeId, event.sourceIds)
    await validateCustomValues(event.treeId, 'event', event.customFields)
    await familyTreeDatabase.events.put(event)
    await touchFamilyTree(event.treeId)
  })

  return event
}

export async function listEvents(treeId: string): Promise<FamilyEvent[]> {
  return familyTreeDatabase.events.where('treeId').equals(treeId).toArray()
}

export async function deleteEvent(treeId: string, eventId: string): Promise<void> {
  await familyTreeDatabase.transaction('rw', [familyTreeDatabase.trees, familyTreeDatabase.events, familyTreeDatabase.media, familyTreeDatabase.mediaFiles], async () => {
    const event = await familyTreeDatabase.events.get(eventId)
    if (!event || event.treeId !== treeId) throw new Error('Event does not exist')
    const media = await familyTreeDatabase.media.where('treeId').equals(treeId).toArray()
    const removeMedia = media.filter(item => item.eventIds.includes(eventId) && !item.personIds.length && !item.relationshipIds.length && item.eventIds.length === 1)
    await familyTreeDatabase.media.bulkDelete(removeMedia.map(item => item.id))
    await familyTreeDatabase.mediaFiles.bulkDelete(removeMedia.map(item => item.id))
    await Promise.all(media.filter(item => item.eventIds.includes(eventId) && !removeMedia.some(removed => removed.id === item.id)).map(item => familyTreeDatabase.media.update(item.id, {
      eventIds: item.eventIds.filter(id => id !== eventId)
    })))
    await familyTreeDatabase.events.delete(eventId)
    await touchFamilyTree(treeId)
  })
}

export async function saveSource(input: unknown): Promise<Source> {
  const source = sourceSchema.parse(input)
  await familyTreeDatabase.transaction('rw', familyTreeDatabase.trees, familyTreeDatabase.sources, async () => {
    if (!await familyTreeDatabase.trees.get(source.treeId)) throw new Error('Family tree does not exist')
    const existing = await familyTreeDatabase.sources.get(source.id)
    if (existing && existing.treeId !== source.treeId) throw new Error('Source already belongs to another family tree')
    await familyTreeDatabase.sources.put(source)
    await touchFamilyTree(source.treeId)
  })
  return source
}

export async function listSources(treeId: string): Promise<Source[]> {
  return familyTreeDatabase.sources.where('treeId').equals(treeId).toArray()
}

export async function deleteSource(treeId: string, sourceId: string): Promise<void> {
  await familyTreeDatabase.transaction('rw', [
    familyTreeDatabase.trees, familyTreeDatabase.sources, familyTreeDatabase.people, familyTreeDatabase.relationships,
    familyTreeDatabase.events, familyTreeDatabase.media
  ], async () => {
    const source = await familyTreeDatabase.sources.get(sourceId)
    if (!source || source.treeId !== treeId) throw new Error('Source does not exist')
    await familyTreeDatabase.sources.delete(sourceId)
    const [people, relationships, events, media] = await Promise.all([
      familyTreeDatabase.people.where('treeId').equals(treeId).toArray(),
      familyTreeDatabase.relationships.where('treeId').equals(treeId).toArray(),
      familyTreeDatabase.events.where('treeId').equals(treeId).toArray(),
      familyTreeDatabase.media.where('treeId').equals(treeId).toArray()
    ])
    await Promise.all([
      ...people.filter(record => record.sourceIds.includes(sourceId)).map(record => familyTreeDatabase.people.update(record.id, { sourceIds: record.sourceIds.filter(id => id !== sourceId) })),
      ...relationships.filter(record => record.sourceIds.includes(sourceId)).map(record => familyTreeDatabase.relationships.update(record.id, { sourceIds: record.sourceIds.filter(id => id !== sourceId) })),
      ...events.filter(record => record.sourceIds.includes(sourceId)).map(record => familyTreeDatabase.events.update(record.id, { sourceIds: record.sourceIds.filter(id => id !== sourceId) })),
      ...media.filter(record => record.sourceIds.includes(sourceId)).map(record => familyTreeDatabase.media.update(record.id, { sourceIds: record.sourceIds.filter(id => id !== sourceId) }))
    ])
    await touchFamilyTree(treeId)
  })
}

export async function saveCustomField(input: unknown): Promise<CustomFieldDefinition> {
  const field = customFieldDefinitionSchema.parse(input)
  const targetTables = [familyTreeDatabase.people, familyTreeDatabase.relationships, familyTreeDatabase.events, familyTreeDatabase.media]
  await familyTreeDatabase.transaction('rw', [familyTreeDatabase.trees, familyTreeDatabase.customFields, ...targetTables], async () => {
    if (!await familyTreeDatabase.trees.get(field.treeId)) throw new Error('Family tree does not exist')
    const existingField = await familyTreeDatabase.customFields.get(field.id)
    if (existingField && existingField.treeId !== field.treeId) throw new Error('Custom field already belongs to another family tree')
    const existing = await familyTreeDatabase.customFields.where('[treeId+target]').equals([field.treeId, field.target]).toArray()
    if (existing.some(item => item.key === field.key && item.id !== field.id)) throw new Error(`Custom field key ${field.key} already exists`)
    const previous = await familyTreeDatabase.customFields.get(field.id)
    if (previous && previous.treeId === field.treeId && previous.target !== field.target) throw new Error('A custom field target cannot be changed')
    const table = field.target === 'person' ? familyTreeDatabase.people
      : field.target === 'relationship' ? familyTreeDatabase.relationships
        : field.target === 'event' ? familyTreeDatabase.events : familyTreeDatabase.media
    const records = await table.where('treeId').equals(field.treeId).toArray()
    for (const record of records) {
      const currentValue = record.customFields[previous?.key || field.key]
      if (field.required && isEmptyCustomValue(currentValue)) throw new Error(`Custom field ${field.name} is required for every existing record`)
      if (!isEmptyCustomValue(currentValue) && !isValidCustomValue(field, currentValue)) throw new Error(`Existing values do not match custom field ${field.name}`)
    }
    if (previous && previous.key !== field.key) {
      await Promise.all(records.filter(record => field.key in record.customFields || previous.key in record.customFields).map(record => {
        const { [previous.key]: priorValue, ...customFields } = record.customFields
        return table.update(record.id, { customFields: { ...customFields, ...(priorValue === undefined ? {} : { [field.key]: priorValue }) } })
      }))
    }
    await familyTreeDatabase.customFields.put(field)
    await touchFamilyTree(field.treeId)
  })
  return field
}

export async function listCustomFields(treeId: string): Promise<CustomFieldDefinition[]> {
  return familyTreeDatabase.customFields.where('treeId').equals(treeId).toArray()
}

function toPlainPreferenceData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toPlainPreferenceData)
  if (value && typeof value === 'object') {
    const raw = toRaw(value)
    if (raw instanceof Date) return new Date(raw)
    return Object.fromEntries(Object.entries(raw).map(([key, item]) => [key, toPlainPreferenceData(item)]))
  }
  return value
}

export async function saveVisualizerPreference(treeId: string, visualizer: string, data: Record<string, unknown>): Promise<VisualizerPreference> {
  const preference = visualizerPreferenceSchema.parse({ id: `${treeId}:${visualizer}`, treeId, visualizer, data: toPlainPreferenceData(data) })
  await familyTreeDatabase.transaction('rw', familyTreeDatabase.trees, familyTreeDatabase.visualizerPreferences, async () => {
    if (!await familyTreeDatabase.trees.get(treeId)) throw new Error('Family tree does not exist')
    await familyTreeDatabase.visualizerPreferences.put(preference)
  })
  return preference
}

export async function getVisualizerPreference(treeId: string, visualizer: string): Promise<VisualizerPreference | undefined> {
  return familyTreeDatabase.visualizerPreferences.get(`${treeId}:${visualizer}`)
}

export async function deleteCustomField(treeId: string, fieldId: string): Promise<void> {
  await familyTreeDatabase.transaction('rw', [familyTreeDatabase.trees, familyTreeDatabase.customFields, familyTreeDatabase.people, familyTreeDatabase.relationships, familyTreeDatabase.events, familyTreeDatabase.media], async () => {
    const field = await familyTreeDatabase.customFields.get(fieldId)
    if (!field || field.treeId !== treeId) throw new Error('Custom field does not exist')
    await familyTreeDatabase.customFields.delete(fieldId)
    const [people, relationships, events, media] = await Promise.all([
      familyTreeDatabase.people.where('treeId').equals(treeId).toArray(),
      familyTreeDatabase.relationships.where('treeId').equals(treeId).toArray(),
      familyTreeDatabase.events.where('treeId').equals(treeId).toArray(),
      familyTreeDatabase.media.where('treeId').equals(treeId).toArray()
    ])
    const records = field.target === 'person' ? people : field.target === 'relationship' ? relationships : field.target === 'event' ? events : media
    await Promise.all(records.filter(record => field.key in record.customFields).map(record => {
      const { [field.key]: _removed, ...customFields } = record.customFields
      return field.target === 'person'
        ? familyTreeDatabase.people.update(record.id, { customFields })
        : field.target === 'relationship'
          ? familyTreeDatabase.relationships.update(record.id, { customFields })
          : field.target === 'event'
            ? familyTreeDatabase.events.update(record.id, { customFields })
            : familyTreeDatabase.media.update(record.id, { customFields })
    }))
    await touchFamilyTree(treeId)
  })
}

export async function saveMedia(input: unknown, blob: Blob): Promise<Media> {
  const media = mediaSchema.parse(input)
  if (blob.size !== media.size) throw new Error('Media file size does not match its metadata')

  await familyTreeDatabase.transaction('rw', [
    familyTreeDatabase.trees, familyTreeDatabase.people, familyTreeDatabase.events,
    familyTreeDatabase.relationships, familyTreeDatabase.sources, familyTreeDatabase.media,
    familyTreeDatabase.mediaFiles, familyTreeDatabase.customFields
  ], async () => {
    if (!await familyTreeDatabase.trees.get(media.treeId)) throw new Error('Family tree does not exist')
    const existingMedia = await familyTreeDatabase.media.get(media.id)
    if (existingMedia && existingMedia.treeId !== media.treeId) throw new Error('Media already belongs to another family tree')
    const people = await familyTreeDatabase.people.bulkGet(media.personIds)
    if (people.some(person => !person || person.treeId !== media.treeId)) throw new Error('Media people must belong to the same family tree')
    const [events, relationships] = await Promise.all([
      familyTreeDatabase.events.bulkGet(media.eventIds),
      familyTreeDatabase.relationships.bulkGet(media.relationshipIds)
    ])
    if (events.some(event => !event || event.treeId !== media.treeId) || relationships.some(relationship => !relationship || relationship.treeId !== media.treeId)) throw new Error('Media associations must belong to the same family tree')
    await validateSources(media.treeId, media.sourceIds)
    await validateCustomValues(media.treeId, 'media', media.customFields)
    if (media.isPrimary) {
      const primary = await familyTreeDatabase.media.where('treeId').equals(media.treeId).toArray()
      await Promise.all(primary.filter(item => item.isPrimary && item.personIds.some(id => media.personIds.includes(id))).map(item => familyTreeDatabase.media.update(item.id, { isPrimary: false })))
    }
    await familyTreeDatabase.media.put(media)
    await familyTreeDatabase.mediaFiles.put({ id: media.id, blob })
    await touchFamilyTree(media.treeId)
  })

  return media
}

export async function listMedia(treeId: string): Promise<Media[]> {
  return familyTreeDatabase.media.where('treeId').equals(treeId).toArray()
}

export async function getMediaBlob(mediaId: string): Promise<Blob | undefined> {
  return (await familyTreeDatabase.mediaFiles.get(mediaId))?.blob
}

export async function deleteMedia(treeId: string, mediaId: string): Promise<void> {
  await familyTreeDatabase.transaction('rw', [familyTreeDatabase.trees, familyTreeDatabase.media, familyTreeDatabase.mediaFiles], async () => {
    const media = await familyTreeDatabase.media.get(mediaId)
    if (!media || media.treeId !== treeId) throw new Error('Media does not exist')
    await familyTreeDatabase.media.delete(mediaId)
    await familyTreeDatabase.mediaFiles.delete(mediaId)
    await touchFamilyTree(treeId)
  })
}

export async function deletePerson(treeId: string, personId: string): Promise<{ relationshipsDeleted: number }> {
  return familyTreeDatabase.transaction(
    'rw',
    [
      familyTreeDatabase.trees,
      familyTreeDatabase.people,
      familyTreeDatabase.relationships,
      familyTreeDatabase.events,
      familyTreeDatabase.media,
      familyTreeDatabase.mediaFiles
    ],
    async () => {
      const person = await familyTreeDatabase.people.get(personId)
      if (!person || person.treeId !== treeId) {
        throw new Error(`Person ${personId} does not exist in family tree ${treeId}`)
      }

      const relatedRelationships = await familyTreeDatabase.relationships
        .where('treeId')
        .equals(treeId)
        .filter(relationship => relationship.sourcePersonId === personId || relationship.targetPersonId === personId)
        .toArray()

      await familyTreeDatabase.relationships.bulkDelete(relatedRelationships.map(relationship => relationship.id))
      const [events, media] = await Promise.all([
        familyTreeDatabase.events.where('treeId').equals(treeId).toArray(),
        familyTreeDatabase.media.where('treeId').equals(treeId).toArray()
      ])
      const affectedEvents = events.filter(event => event.participants.some(participant => participant.personId === personId))
      const removedEvents = affectedEvents.filter(event => event.participants.length === 1)
      const retainedEvents = affectedEvents.filter(event => event.participants.length > 1)
      const removedEventIds = new Set(removedEvents.map(event => event.id))
      const removedRelationshipIds = new Set(relatedRelationships.map(relationship => relationship.id))
      await familyTreeDatabase.events.bulkDelete([...removedEventIds])
      await Promise.all(retainedEvents.map(event => familyTreeDatabase.events.update(event.id, {
        participants: event.participants.filter(participant => participant.personId !== personId)
      })))
      const removedMedia = media.filter(item => item.personIds.includes(personId) && item.personIds.length === 1 &&
        item.eventIds.every(id => removedEventIds.has(id)) && item.relationshipIds.every(id => removedRelationshipIds.has(id)))
      await familyTreeDatabase.media.bulkDelete(removedMedia.map(item => item.id))
      await familyTreeDatabase.mediaFiles.bulkDelete(removedMedia.map(item => item.id))
      await Promise.all(media.filter(item => !removedMedia.some(removed => removed.id === item.id) && (
        item.personIds.includes(personId) || item.eventIds.some(id => removedEventIds.has(id)) || item.relationshipIds.some(id => removedRelationshipIds.has(id))
      )).map(item => familyTreeDatabase.media.update(item.id, {
        personIds: item.personIds.filter(id => id !== personId),
        eventIds: item.eventIds.filter(id => !removedEventIds.has(id)),
        relationshipIds: item.relationshipIds.filter(id => !removedRelationshipIds.has(id)),
        isPrimary: item.personIds.includes(personId) ? false : item.isPrimary
      })))
      await familyTreeDatabase.people.delete(personId)
      await touchFamilyTree(treeId)

      return { relationshipsDeleted: relatedRelationships.length }
    }
  )
}

export async function deleteFamilyTree(treeId: string): Promise<{ peopleDeleted: number; relationshipsDeleted: number }> {
  return familyTreeDatabase.transaction(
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
      familyTreeDatabase.visualizerPreferences
    ],
    async () => {
      const [people, relationships] = await Promise.all([
        familyTreeDatabase.people.where('treeId').equals(treeId).toArray(),
        familyTreeDatabase.relationships.where('treeId').equals(treeId).toArray()
      ])

      await familyTreeDatabase.relationships.where('treeId').equals(treeId).delete()
      const media = await familyTreeDatabase.media.where('treeId').equals(treeId).toArray()
      await familyTreeDatabase.mediaFiles.bulkDelete(media.map(item => item.id))
      await familyTreeDatabase.events.where('treeId').equals(treeId).delete()
      await familyTreeDatabase.sources.where('treeId').equals(treeId).delete()
      await familyTreeDatabase.media.where('treeId').equals(treeId).delete()
      await familyTreeDatabase.customFields.where('treeId').equals(treeId).delete()
      await familyTreeDatabase.visualizerPreferences.where('treeId').equals(treeId).delete()
      await familyTreeDatabase.people.where('treeId').equals(treeId).delete()
      await familyTreeDatabase.trees.delete(treeId)

      return { peopleDeleted: people.length, relationshipsDeleted: relationships.length }
    }
  )
}