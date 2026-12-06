import Dexie, { type Table } from 'dexie'
import type {
  CustomFieldDefinition,
  FamilyEvent,
  FamilyTree,
  Media,
  Person,
  Relationship,
  RelationshipInferenceSuppression,
  Source,
  VisualizerPreference
} from '../domain/family'
import { genderValues, genealogicalDateSchema } from '../domain/family'

function migrateLegacyDate(value: unknown): unknown {
  if (typeof value !== 'string' || !value) return undefined
  if (genealogicalDateSchema.safeParse(value).success) return value

  const approximateYear = value.match(/^(~)?(\d{4})$/)
  if (approximateYear) {
    return { display: value, precision: 'year', year: Number(approximateYear[2]), approximate: Boolean(approximateYear[1]) }
  }

  const month = value.match(/^(\d{4})-(\d{2})$/)
  if (month && Number(month[2]) >= 1 && Number(month[2]) <= 12) {
    return { display: value, precision: 'month', year: Number(month[1]), month: Number(month[2]), approximate: false }
  }

  const range = value.match(/^(\d{4})\s*[-–]\s*(\d{4})$/)
  if (range && Number(range[1]) <= Number(range[2])) {
    return { display: value, precision: 'range', earliest: `${range[1]}-01-01`, latest: `${range[2]}-12-31`, approximate: false }
  }

  return { display: value, precision: 'unknown', approximate: false }
}

export interface SharedTreeSnapshotRecord {
  id: string
  treeId: string
  name: string
  description?: string
  createdAt: string
  updatedAt: string
}

export interface SharedSnapshotRecord {
  id: string
  sourceFileId: string
  sourceCode?: string
  fileName: string
  importedAt: string
  tree: SharedTreeSnapshotRecord
  people: Person[]
  relationships: Relationship[]
  events: FamilyEvent[]
  sources: Source[]
  media: Media[]
  customFields: CustomFieldDefinition[]
  relationshipInferenceSuppressions: RelationshipInferenceSuppression[]
}

export class FamilyTreeDatabase extends Dexie {
  trees!: Table<FamilyTree, string>
  people!: Table<Person, string>
  relationships!: Table<Relationship, string>
  relationshipInferenceSuppressions!: Table<RelationshipInferenceSuppression, string>
  events!: Table<FamilyEvent, string>
  sources!: Table<Source, string>
  media!: Table<Media, string>
  mediaFiles!: Table<{ id: string; blob: Blob }, string>
  customFields!: Table<CustomFieldDefinition, string>
  visualizerPreferences!: Table<VisualizerPreference, string>
  sharedSnapshots!: Table<SharedSnapshotRecord, string>

  constructor() {
    super('family-tree')

    this.version(1).stores({
      trees: 'id, updatedAt',
      people: 'id, treeId, [treeId+givenName], [treeId+familyName], updatedAt',
      relationships: 'id, treeId, sourcePersonId, targetPersonId, relationshipType, [treeId+sourcePersonId], [treeId+targetPersonId]'
    })

    this.version(2).stores({
      trees: 'id, updatedAt',
      people: 'id, treeId, [treeId+givenName], [treeId+familyName], updatedAt',
      relationships: 'id, treeId, sourcePersonId, targetPersonId, relationshipType, [treeId+sourcePersonId], [treeId+targetPersonId]',
      events: 'id, treeId, type, *sourceIds, [treeId+type]',
      sources: 'id, treeId, title',
      media: 'id, treeId, kind, *personIds, *eventIds, *relationshipIds',
      mediaFiles: 'id',
      customFields: 'id, treeId, target, key, [treeId+target]',
      visualizerPreferences: 'id, treeId, visualizer, [treeId+visualizer]'
    }).upgrade(async transaction => {
      await transaction.table('people').toCollection().modify(person => {
        person.birthDate = migrateLegacyDate(person.birthDate)
        person.deathDate = migrateLegacyDate(person.deathDate)
        person.aliases ??= []
        person.languages ??= []
        person.sourceIds ??= []
        person.tags ??= []
        person.customFields ??= {}
        person.livingStatus ??= 'unknown'
      })
      await transaction.table('relationships').toCollection().modify(relationship => {
        relationship.startDate = migrateLegacyDate(relationship.startDate)
        relationship.endDate = migrateLegacyDate(relationship.endDate)
        relationship.sourceIds ??= []
        relationship.customFields ??= {}
      })
    })

    this.version(3).stores({
      trees: 'id, updatedAt',
      people: 'id, treeId, [treeId+givenName], [treeId+familyName], updatedAt',
      relationships: 'id, treeId, sourcePersonId, targetPersonId, relationshipType, [treeId+sourcePersonId], [treeId+targetPersonId]',
      relationshipInferenceSuppressions: 'id, treeId',
      events: 'id, treeId, type, *sourceIds, [treeId+type]',
      sources: 'id, treeId, title',
      media: 'id, treeId, kind, *personIds, *eventIds, *relationshipIds',
      mediaFiles: 'id',
      customFields: 'id, treeId, target, key, [treeId+target]',
      visualizerPreferences: 'id, treeId, visualizer, [treeId+visualizer]'
    })

    this.version(4).stores({
      trees: 'id, updatedAt',
      people: 'id, treeId, [treeId+givenName], [treeId+familyName], updatedAt',
      relationships: 'id, treeId, sourcePersonId, targetPersonId, relationshipType, [treeId+sourcePersonId], [treeId+targetPersonId]',
      relationshipInferenceSuppressions: 'id, treeId',
      events: 'id, treeId, type, *sourceIds, [treeId+type]',
      sources: 'id, treeId, title',
      media: 'id, treeId, kind, *personIds, *eventIds, *relationshipIds',
      mediaFiles: 'id',
      customFields: 'id, treeId, target, key, [treeId+target]',
      visualizerPreferences: 'id, treeId, visualizer, [treeId+visualizer]'
    }).upgrade(async transaction => {
      await transaction.table('people').toCollection().modify(person => {
        if (person.gender !== undefined && !genderValues.includes(person.gender)) delete person.gender
      })
    })

    this.version(5).stores({
      trees: 'id, updatedAt',
      people: 'id, treeId, [treeId+givenName], [treeId+familyName], updatedAt',
      relationships: 'id, treeId, sourcePersonId, targetPersonId, relationshipType, [treeId+sourcePersonId], [treeId+targetPersonId]',
      relationshipInferenceSuppressions: 'id, treeId',
      events: 'id, treeId, type, *sourceIds, [treeId+type]',
      sources: 'id, treeId, title',
      media: 'id, treeId, kind, *personIds, *eventIds, *relationshipIds',
      mediaFiles: 'id',
      customFields: 'id, treeId, target, key, [treeId+target]',
      visualizerPreferences: 'id, treeId, visualizer, [treeId+visualizer]',
      sharedSnapshots: 'id, sourceFileId, importedAt'
    })
  }
}

export const familyTreeDatabase = new FamilyTreeDatabase()