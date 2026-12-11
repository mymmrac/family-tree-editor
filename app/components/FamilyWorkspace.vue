<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import type { XYPosition } from '@vue-flow/core'
import type { CustomFieldDefinition, FamilyEvent, FamilyTree, GenealogicalDate, Media, Person, Relationship, Source } from '../domain/family'
import { defaultHiddenRelationshipTypes, genderValues, relationshipTypes } from '../domain/family'
import TagInput from './TagInput.vue'
import { autocompleteValues } from '../presentation/autocomplete'
import { dateFromDraft, dateToDraft, formatGenealogicalDate } from '../presentation/genealogical-dates'
import { isEditPersonShortcut } from '../presentation/keyboard-shortcuts'
import { relationshipDisplayKey, relationshipSection, type RelationshipSection } from '../presentation/relationship-display'
import { buildTimelineEntries, type TimelineEntry } from '../presentation/timeline'
import { sortRelationshipTypesByFrequency } from '../presentation/relationship-type-order'
import { peopleWithinRelationshipHops, retainUnchangedGraphPeople } from '../presentation/vue-flow-adapter'
import { selectVerticalFamilyTreeBranch } from '../presentation/vertical-family-tree'
import { ArrowLeftRight, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CircleAlert, Copy, Download, Ellipsis, Focus, Image as ImageIcon, ImagePlus, Info, LogOut, Moon, Pencil, Plus, Search, Settings, Share2, Sun, Trash2, Upload, X } from '@lucide/vue'
import {
  deleteCustomField,
  deleteEvent,
  deleteFamilyTree,
  deleteMedia,
  deletePerson,
  deleteRelationship,
  deleteSource,
  getMediaBlob,
  getVisualizerPreference,
  listCustomFields,
  listEvents,
  listFamilyTrees,
  listMedia,
  listPeople,
  listRelationships,
  listSources,
  saveCustomField,
  saveEvent,
  saveFamilyTree,
  saveMedia,
  savePerson,
  saveRelationship,
  saveSource,
  saveVisualizerPreference
} from '../persistence/family-repository'

import { clearShareGuestToken, createShareLink, getShareTokens, loadSharedSnapshot, parseShareHash, saveShareUserToken } from '../persistence/share'

const { t, locale, setLocale } = useI18n()
const FamilyNetwork = defineAsyncComponent(() => import('./FamilyNetwork.vue'))
const loading = ref(true)
const trees = ref<FamilyTree[]>([])
const activeTreeId = ref('')
const people = ref<Person[]>([])
const relationships = ref<Relationship[]>([])
const events = ref<FamilyEvent[]>([])
const sources = ref<Source[]>([])
const media = ref<Media[]>([])
const customFields = ref<CustomFieldDefinition[]>([])
const selectedPersonId = ref('')
const verticalBranchRootId = ref('')
const verticalBranchHistory = ref<string[]>([])
const searchQuery = ref('')
const peopleDisplayLimit = ref(200)
const hiddenRelationshipTypes = ref<string[]>([])
const relationshipFiltersCustomized = ref(false)
const focusHops = ref(2)
const layoutSeed = ref(0)
const personAdditionToken = ref(0)
const nodePositions = ref<Record<string, XYPosition>>({})
const showIsolatedPeople = ref(true)
const focusedView = ref(false)
const visualizer = ref<'network' | 'family-tree' | 'vertical-family-tree' | 'timeline'>('family-tree')
const panel = ref<'person' | 'relationship' | 'event' | 'source' | 'field' | null>(null)
const pendingRelatedPerson = ref<{ relationshipType: 'parent' | 'child' | 'spouse'; personId: string } | null>(null)
const errorMessage = ref('')
const notice = ref('')
const storageText = ref('')
const mediaUrls = ref<Record<string, string>>({})
const lightboxPhotoId = ref('')
const photoViewerCloseButton = ref<HTMLButtonElement | null>(null)
const photoTrigger = ref<HTMLButtonElement | null>(null)
const isFileDragActive = ref(false)
let fileDragDepth = 0

// Mobile viewer shell: the people rail is a full-screen overlay, the details panel a
// bottom sheet (peek/expanded), and all edit actions hide behind the FAB and menu.
const peopleOpen = ref(false)
const sheetExpanded = ref(false)
const fabOpen = ref(false)
const topMenuOpen = ref(false)

const addMenuOpen = ref(false)
const searchInput = ref<HTMLInputElement | null>(null)

const importInput = ref<HTMLInputElement | null>(null)
const restoreSummary = ref('')
const pendingRestore = ref<Blob | null>(null)
const shareBusy = ref(false)
const shareLink = ref('')
const shareUserToken = ref('')
const shareGuestToken = ref('')
const showShareModal = ref(false)
const sharedMode = ref(false)
const sharedSnapshotId = ref('')
const sharedTreeName = ref('')
const sharedImportedAt = ref('')
const treeDraft = reactive({ name: '', description: '' })
const personDraft = reactive({
  id: '', givenName: '', middleName: '', familyName: '', birthName: '', preferredName: '', aliases: '',
  title: '', suffix: '', gender: '', pronouns: '',
  birthDate: '', birthPlace: '', deathDate: '', deathPlace: '', livingStatus: 'unknown',
  occupation: '', education: '', nationality: '', religion: '', deathCause: '',
  biography: '', notes: '', tags: [] as string[], sourceIds: [] as string[]
})
const customValues = reactive<Record<string, string | number | boolean | string[]>>({})
const lastSelectValues = reactive({
  personGender: '', personStatus: 'unknown', relationshipSource: '', relationshipTarget: '',
  relationshipType: 'biological_parent', relationshipCustomType: '', eventType: 'other', eventCustomType: '',
  fieldTarget: 'person', fieldType: 'text'
})
const lastCustomSelectValues = reactive<Record<string, string | string[]>>({})
const relationshipDraft = reactive({ id: '', sourcePersonId: '', targetPersonId: '', relationshipType: 'biological_parent', customType: '', startDate: '', endDate: '', notes: '', sourceIds: [] as string[] })
const relationshipCustomValues = reactive<Record<string, string | number | boolean | string[]>>({})
const eventDraft = reactive({ id: '', type: 'other', customType: '', title: '', date: '', place: '', description: '', personIds: [] as string[], sourceIds: [] as string[] })
const eventCustomValues = reactive<Record<string, string | number | boolean | string[]>>({})
const mediaCustomValues = reactive<Record<string, Record<string, unknown>>>({})
const sourceDraft = reactive({ id: '', title: '', author: '', publication: '', url: '', archiveReference: '', notes: '' })
const fieldDraft = reactive({ id: '', name: '', key: '', target: 'person', type: 'text', options: '', required: false, description: '' })
const personAutocompleteFields = [
  'givenName', 'middleName', 'familyName', 'birthName', 'preferredName', 'aliases', 'title', 'suffix', 'pronouns',
  'birthDate', 'birthPlace', 'deathDate', 'deathPlace', 'deathCause', 'occupation', 'education', 'nationality', 'religion'
]
const relationshipAutocompleteFields = ['startDate', 'endDate']
const eventAutocompleteFields = ['title', 'date', 'place']
const sourceAutocompleteFields = ['title', 'author', 'publication', 'url', 'archiveReference']
const customDefinitionAutocompleteFields = ['name', 'key', 'options', 'description']

const activeTree = computed(() => trees.value.find(tree => tree.id === activeTreeId.value))
const selectedPerson = computed(() => people.value.find(person => person.id === selectedPersonId.value))
const relationshipSectionKeys: RelationshipSection[] = ['parents', 'children', 'siblings', 'other']
const selectedRelationships = computed(() => relationships.value.filter(relationship =>
  relationship.sourcePersonId === selectedPersonId.value || relationship.targetPersonId === selectedPersonId.value
))
const selectedRelationshipGroups = computed(() => relationshipSectionKeys
  .map(key => ({
    key,
    relationships: selectedRelationships.value.filter(relationship =>
      relationshipSection(relationship, selectedPersonId.value) === key
    )
  }))
  .filter(group => group.relationships.length))
const selectedEvents = computed(() => events.value.filter(event => event.participants.some(person => person.personId === selectedPersonId.value)))
const selectedMedia = computed(() => {
  const eventIds = new Set(selectedEvents.value.map(event => event.id))
  const relationshipIds = new Set(selectedRelationships.value.map(relationship => relationship.id))
  return media.value.filter(item => item.personIds.includes(selectedPersonId.value) ||
    item.eventIds.some(id => eventIds.has(id)) || item.relationshipIds.some(id => relationshipIds.has(id)))
})
const selectedPhotos = computed(() => selectedMedia.value.filter(item => item.mimeType.startsWith('image/')))
const lightboxPhotoIndex = computed(() => selectedPhotos.value.findIndex(item => item.id === lightboxPhotoId.value))
const lightboxPhoto = computed(() => selectedPhotos.value[lightboxPhotoIndex.value])
const visiblePeople = computed(() => {
  const query = searchQuery.value.trim().toLocaleLowerCase(locale.value)
  if (!query) return people.value
  return people.value.filter(person => [person.givenName, person.middleName, person.familyName, person.birthName, person.preferredName, ...person.aliases, person.birthPlace, person.occupation, ...person.tags]
    .filter(Boolean).join(' ').toLocaleLowerCase(locale.value).includes(query))
})
const visiblePeoplePage = computed(() => visiblePeople.value.slice(0, peopleDisplayLimit.value))
const graphPeople = computed(previous => {
  const next = !focusedView.value || !selectedPersonId.value
    ? visiblePeople.value.slice(0, 250)
    : peopleWithinRelationshipHops(
      visiblePeople.value, relationships.value, selectedPersonId.value, focusHops.value, hiddenRelationshipTypes.value
    ).slice(0, 250)
  return retainUnchangedGraphPeople(previous, next, graphPersonLabel)
})
const graphIsLimited = computed(() => graphPeople.value.length === 250 && visiblePeople.value.length > graphPeople.value.length)
const relationshipLabels = computed(() => Object.fromEntries(visibleRelationshipTypes.value.map(type => [type, relationshipTypeLabel(type)])))
const personLabels = computed(() => Object.fromEntries(graphPeople.value.map(person => [
  person.id, graphPersonLabel(person)
])))
const verticalPersonLabels = computed(() => Object.fromEntries(people.value.map(person => [
  person.id, graphPersonLabel(person)
])))
const verticalBranchPath = computed(() => [
  ...verticalBranchHistory.value.filter(personId => people.value.some(person => person.id === personId)),
  ...(people.value.some(person => person.id === verticalBranchRootId.value) ? [verticalBranchRootId.value] : [])
])
const relationshipTypesByFrequency = computed(() => sortRelationshipTypesByFrequency(relationshipTypes, relationships.value))
const visibleRelationshipTypes = computed(() => sortRelationshipTypesByFrequency([...new Set([
  ...relationshipTypes.filter(type => type !== 'custom'),
  ...relationships.value.map(relationship => relationship.relationshipType)
])], relationships.value))
const timelineEvents = computed(() => buildTimelineEntries(people.value, relationships.value, events.value))
const personFields = computed(() => customFields.value.filter(field => field.target === 'person'))
const relationshipFields = computed(() => customFields.value.filter(field => field.target === 'relationship'))
const eventFields = computed(() => customFields.value.filter(field => field.target === 'event'))
const mediaFields = computed(() => customFields.value.filter(field => field.target === 'media'))
const eventTypeLabels = ['birth', 'death', 'marriage', 'adoption', 'baptism', 'education', 'residence', 'migration', 'military_service', 'other', 'custom']
const genderOptions = genderValues

function displayName(person: Person): string {
  return [person.givenName, person.familyName].filter(Boolean).join(' ') || t('common.unnamedPerson')
}

function relationshipTypeLabel(type: string): string {
  return relationshipTypes.includes(type as (typeof relationshipTypes)[number])
    ? t(`relationships.${type}`)
    : type.replaceAll('_', ' ')
}

function relationshipOtherPersonId(relationship: Relationship): string {
  return relationship.sourcePersonId === selectedPersonId.value ? relationship.targetPersonId : relationship.sourcePersonId
}

function relationshipPersonLabel(relationship: Relationship): string {
  const relatedPerson = people.value.find(person => person.id === relationshipOtherPersonId(relationship))
  const displayKey = relationshipDisplayKey(relationship, selectedPersonId.value, relatedPerson?.gender)
  return displayKey ? t(`relationships.${displayKey}`) : relationshipTypeLabel(relationship.relationshipType)
}

function eventTypeLabel(type: string): string {
  return eventTypeLabels.includes(type) ? t(`events.${type}`) : type.replaceAll('_', ' ')
}

function timelineEntryTitle(entry: TimelineEntry): string {
  if (entry.kind === 'event') return entry.event.title
  if (entry.kind === 'person') return t(`events.${entry.fact}`)

  return t(`visualizer.relationship${entry.milestone === 'start' ? 'Began' : 'Ended'}`, {
    relationship: relationshipTypeLabel(entry.relationshipType)
  })
}

function removeTagLabel(tag: string): string {
  return t('people.removeTag', { tag })
}

function displayDate(date?: GenealogicalDate): string {
  return formatGenealogicalDate(date)
}

function personLifeDates(person: Person): string {
  return [person.birthDate, person.deathDate].filter(Boolean).map(displayDate).join(' – ')
}

function graphPersonLabel(person: Person): string {
  return [displayName(person), personLifeDates(person)].filter(Boolean).join('\n')
}

function autocompleteListId(target: string, field: string): string {
  return `autocomplete-${target}-${field}`
}

function recordAutocompleteValues(records: object[], field: string): string[] {
  return autocompleteValues(records, field)
}

function displayDetailValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(displayDetailValue).filter(Boolean).join(', ')
  if (value && typeof value === 'object') return JSON.stringify(value) || ''
  return value == null ? '' : String(value)
}

function genderLabel(gender?: Person['gender']): string {
  return gender ? t(`people.gender_${gender}`) : ''
}

function livingStatusLabel(status: string): string {
  return status === 'living' || status === 'deceased' || status === 'unknown' ? t(`people.${status}`) : status
}

function customSelectCacheKey(field: CustomFieldDefinition): string {
  return `${activeTreeId.value}:${field.target}:${field.key}`
}

function isValidCustomSelectValue(field: CustomFieldDefinition, value: unknown): value is string | string[] {
  if (field.type === 'choice') return typeof value === 'string' && field.options.includes(value)
  return field.type === 'multi_choice' && Array.isArray(value) && value.every(option => typeof option === 'string' && field.options.includes(option))
}

function restoreCustomSelectValues(
  fields: CustomFieldDefinition[], values: Record<string, string | number | boolean | string[]>
): void {
  for (const field of fields) {
    if (field.type !== 'choice' && field.type !== 'multi_choice') continue
    if (values[field.key] !== undefined) continue

    const previousValue = lastCustomSelectValues[customSelectCacheKey(field)]
    if (isValidCustomSelectValue(field, previousValue)) {
      values[field.key] = Array.isArray(previousValue) ? [...previousValue] : previousValue
    }
  }
}

function rememberCustomSelectValues(
  fields: CustomFieldDefinition[], values: Record<string, string | number | boolean | string[]>
): void {
  for (const field of fields) {
    if ((field.type !== 'choice' && field.type !== 'multi_choice') || !isValidCustomSelectValue(field, values[field.key])) continue
    const value = values[field.key]
    lastCustomSelectValues[customSelectCacheKey(field)] = Array.isArray(value) ? [...value] : value as string
  }
}

function humanSize(bytes: number): string {
  const size = bytes < 1024 * 1024
    ? bytes / 1024
    : bytes < 1024 * 1024 * 1024
      ? bytes / (1024 * 1024)
      : bytes / (1024 * 1024 * 1024)
  const unit = bytes < 1024 * 1024 ? 'KB' : bytes < 1024 * 1024 * 1024 ? 'MB' : 'GB'
  return `${new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(size)} ${unit}`
}

function clearValues(values: Record<string, string | number | boolean | string[]>): void {
  Object.keys(values).forEach(key => delete values[key])
}

async function updateStorageEstimate(): Promise<void> {
  if (!navigator.storage?.estimate) {
    storageText.value = t('app.storageUnavailable')
    return
  }
  try {
    const estimate = await navigator.storage.estimate()
    storageText.value = estimate.usage !== undefined && estimate.quota !== undefined
      ? t('app.quota', { usage: humanSize(estimate.usage), quota: humanSize(estimate.quota) })
      : t('app.storageUnavailable')
  } catch {
    storageText.value = t('app.storageUnavailable')
  }
}

function applySnapshotData(snapshot: { tree: { id: string; name: string }; people: Person[]; relationships: Relationship[]; events: FamilyEvent[]; sources: Source[]; media: Media[]; customFields: CustomFieldDefinition[] }) {
  people.value = snapshot.people
  relationships.value = snapshot.relationships
  events.value = snapshot.events
  sources.value = snapshot.sources
  media.value = snapshot.media
  customFields.value = snapshot.customFields
  Object.keys(mediaCustomValues).forEach(id => delete mediaCustomValues[id])
  snapshot.media.forEach(item => { mediaCustomValues[item.id] = { ...item.customFields } })
  if (selectedPersonId.value && !snapshot.people.some(person => person.id === selectedPersonId.value)) {
    selectedPersonId.value = ''
    focusedView.value = false
  }
  if (!snapshot.people.some(person => person.id === verticalBranchRootId.value)) {
    verticalBranchRootId.value = selectedPersonId.value || defaultVerticalBranchRoot(snapshot.people, snapshot.relationships)
    verticalBranchHistory.value = []
  }
}

async function refresh(): Promise<void> {
  errorMessage.value = ''
  trees.value = await listFamilyTrees()
  if (sharedMode.value) {
    return
  }
  if (!activeTreeId.value || !trees.value.some(tree => tree.id === activeTreeId.value)) activeTreeId.value = trees.value[0]?.id || ''
  if (!activeTreeId.value) {
    people.value = []
    relationships.value = []
    events.value = []
    sources.value = []
    media.value = []
    customFields.value = []
    selectedPersonId.value = ''
    verticalBranchRootId.value = ''
    verticalBranchHistory.value = []
    focusedView.value = false
    return
  }
  const treeId = activeTreeId.value
  const preference = await getVisualizerPreference(treeId, 'workspace')
  const savedVisualizer = preference?.data.visualizer
  visualizer.value = savedVisualizer === 'timeline' || savedVisualizer === 'network' ||
    savedVisualizer === 'family-tree' || savedVisualizer === 'vertical-family-tree'
    ? savedVisualizer
    : 'family-tree'
  const relationshipFiltersCustomizedSaved = preference?.data?.relationshipFiltersCustomized === true
  relationshipFiltersCustomized.value = relationshipFiltersCustomizedSaved
  const savedHiddenTypes = preference?.data?.hiddenRelationshipTypes
  hiddenRelationshipTypes.value = relationshipFiltersCustomizedSaved && Array.isArray(savedHiddenTypes)
    ? savedHiddenTypes.filter((type): type is string => typeof type === 'string')
    : [...defaultHiddenRelationshipTypes]
  const savedFocusHops = preference?.data?.focusHops
  focusHops.value = typeof savedFocusHops === 'number' && Number.isFinite(savedFocusHops)
    ? Math.max(1, Math.min(5, Math.floor(savedFocusHops)))
    : 2
  const savedLayoutSeed = preference?.data?.layoutSeed
  layoutSeed.value = typeof savedLayoutSeed === 'number' && Number.isSafeInteger(savedLayoutSeed) && savedLayoutSeed >= 0
    ? savedLayoutSeed
    : 0
  showIsolatedPeople.value = preference?.data?.showIsolatedPeople !== false
  const savedNodePositions = preference?.data?.nodePositions
  nodePositions.value = savedNodePositions && typeof savedNodePositions === 'object' && !Array.isArray(savedNodePositions)
    ? Object.fromEntries(Object.entries(savedNodePositions as Record<string, unknown>).flatMap(([personId, value]) => {
      if (!value || typeof value !== 'object') return []
      const position = value as Record<string, unknown>
      return typeof position.x === 'number' && Number.isFinite(position.x) &&
        typeof position.y === 'number' && Number.isFinite(position.y)
        ? [[personId, { x: position.x, y: position.y }]]
        : []
    }))
    : {}
  const recordQueries: Promise<unknown>[] = [
    listPeople(treeId), listRelationships(treeId), listEvents(treeId), listSources(treeId), listMedia(treeId), listCustomFields(treeId)
  ]
  const recordResults = await Promise.all(recordQueries)
  const nextPeople = recordResults[0] as Person[]
  const nextRelationships = recordResults[1] as Relationship[]
  const nextEvents = recordResults[2] as FamilyEvent[]
  const nextSources = recordResults[3] as Source[]
  const nextMedia = recordResults[4] as Media[]
  const nextFields = recordResults[5] as CustomFieldDefinition[]
  applySnapshotData({ tree: { id: treeId, name: activeTree.value?.name || '' }, people: nextPeople, relationships: nextRelationships, events: nextEvents, sources: nextSources, media: nextMedia, customFields: nextFields })
  const savedBranchRoot = preference?.data?.verticalBranchRootId
  verticalBranchRootId.value = typeof savedBranchRoot === 'string' && nextPeople.some(person => person.id === savedBranchRoot)
    ? savedBranchRoot
    : selectedPersonId.value || defaultVerticalBranchRoot(nextPeople, nextRelationships)
  const savedBranchHistory = preference?.data?.verticalBranchHistory
  verticalBranchHistory.value = Array.isArray(savedBranchHistory)
    ? savedBranchHistory.filter((personId): personId is string =>
      typeof personId === 'string' && personId !== verticalBranchRootId.value && nextPeople.some(person => person.id === personId))
    : []
  await refreshMediaUrls()
  await updateStorageEstimate()
}

async function refreshMediaUrls(): Promise<void> {
  Object.values(mediaUrls.value).forEach(url => URL.revokeObjectURL(url))
  const nextUrls: Record<string, string> = {}
  for (const item of selectedMedia.value.filter(item => item.mimeType.startsWith('image/'))) {
    const blob = await getMediaBlob(item.id)
    if (blob) nextUrls[item.id] = URL.createObjectURL(blob)
  }
  mediaUrls.value = nextUrls
}

async function safely(action: () => Promise<void>, refreshWorkspace = true): Promise<void> {
  errorMessage.value = ''
  notice.value = ''
  try {
    if (sharedMode.value) throw new Error(t('share.readOnly'))
    await action()
    if (refreshWorkspace) await refresh()
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    errorMessage.value = t('errors.save', { reason })
  }
}

async function createTree(): Promise<void> {
  if (!treeDraft.name.trim()) return
  await safely(async () => {
    const now = new Date().toISOString()
    const tree = await saveFamilyTree({ id: crypto.randomUUID(), name: treeDraft.name, description: treeDraft.description, createdAt: now, updatedAt: now })
    activeTreeId.value = tree.id
    treeDraft.name = ''
    treeDraft.description = ''
  })
}

async function createAdditionalTree(): Promise<void> {
  const name = window.prompt(t('tree.name'))?.trim()
  if (!name) return
  await safely(async () => {
    const now = new Date().toISOString()
    const tree = await saveFamilyTree({ id: crypto.randomUUID(), name, createdAt: now, updatedAt: now })
    activeTreeId.value = tree.id
    selectedPersonId.value = ''
  })
}

async function savePersonDraft(): Promise<void> {
  if (!activeTreeId.value) return
  const personId = personDraft.id || crypto.randomUUID()
  await safely(async () => {
    const existing = people.value.find(person => person.id === personDraft.id)
    const now = new Date().toISOString()
    const savedPerson = await savePerson({
      id: personId, treeId: activeTreeId.value,
      givenName: personDraft.givenName.trim(), middleName: personDraft.middleName || undefined,
      familyName: personDraft.familyName || undefined, birthName: personDraft.birthName || undefined,
      preferredName: personDraft.preferredName || undefined, aliases: personDraft.aliases.split(',').map(value => value.trim()).filter(Boolean),
      title: personDraft.title || undefined, suffix: personDraft.suffix || undefined,
      gender: personDraft.gender || undefined, pronouns: personDraft.pronouns || undefined,
      birthDate: dateFromDraft(personDraft.birthDate),
      birthPlace: personDraft.birthPlace || undefined, deathDate: dateFromDraft(personDraft.deathDate),
      deathPlace: personDraft.deathPlace || undefined, livingStatus: personDraft.livingStatus,
      occupation: personDraft.occupation || undefined, education: personDraft.education || undefined,
      nationality: personDraft.nationality || undefined, religion: personDraft.religion || undefined,
      deathCause: personDraft.deathCause || undefined,
      biography: personDraft.biography || undefined, notes: personDraft.notes || undefined,
      tags: [...personDraft.tags], customFields: { ...customValues }, sourceIds: [...personDraft.sourceIds],
      createdAt: existing?.createdAt || now, updatedAt: now
    })
    const pendingRelationship = pendingRelatedPerson.value
    if (pendingRelationship) {
      const relationshipEndpoints = pendingRelationship.relationshipType === 'parent'
        ? { sourcePersonId: personId, targetPersonId: pendingRelationship.personId, relationshipType: 'biological_parent' }
        : pendingRelationship.relationshipType === 'child'
          ? { sourcePersonId: pendingRelationship.personId, targetPersonId: personId, relationshipType: 'biological_parent' }
          : { sourcePersonId: pendingRelationship.personId, targetPersonId: personId, relationshipType: 'spouse' }
      await saveRelationship({
        id: crypto.randomUUID(), treeId: activeTreeId.value, ...relationshipEndpoints,
        createdAt: now, updatedAt: now
      })
      relationships.value = await listRelationships(activeTreeId.value)
      pendingRelatedPerson.value = null
    }
    people.value = existing
      ? people.value.map(person => person.id === savedPerson.id ? savedPerson : person)
      : [...people.value, savedPerson]
    selectedPersonId.value = personId
    panel.value = null
    await updateStorageEstimate()
  }, false)
}

function openRelatedPerson(
  relationshipType: 'parent' | 'child' | 'spouse', personId: string
): void {
  if (sharedMode.value) return
  pendingRelatedPerson.value = { relationshipType, personId }
  openPerson()
}

function openPerson(person?: Person): void {
  if (sharedMode.value) return
  if (!person) personAdditionToken.value++

  Object.assign(personDraft, {
    id: person?.id || '', givenName: person?.givenName || '', middleName: person?.middleName || '',
    familyName: person?.familyName || '', birthName: person?.birthName || '', preferredName: person?.preferredName || '',
    aliases: person?.aliases.join(', ') || '', title: person?.title || '', suffix: person?.suffix || '',
    gender: person ? person.gender || '' : lastSelectValues.personGender, pronouns: person?.pronouns || '',
    birthDate: dateToDraft(person?.birthDate), birthPlace: person?.birthPlace || '',
    deathDate: dateToDraft(person?.deathDate), deathPlace: person?.deathPlace || '',
    livingStatus: person?.livingStatus || lastSelectValues.personStatus, occupation: person?.occupation || '', education: person?.education || '',
    nationality: person?.nationality || '', religion: person?.religion || '', deathCause: person?.deathCause || '',
    biography: person?.biography || '', notes: person?.notes || '', tags: [...(person?.tags || [])], sourceIds: [...(person?.sourceIds || [])]
  })
  clearValues(customValues)
  Object.assign(customValues, person?.customFields || {})
  restoreCustomSelectValues(personFields.value, customValues)
  panel.value = 'person'
}

function openRelationship(relationship?: Relationship, sourcePersonId?: string, targetPersonId?: string): void {
  if (sharedMode.value) return
  const isPersonInTree = (personId: string): boolean => people.value.some(person => person.id === personId)
  const defaultSourcePersonId = (sourcePersonId && isPersonInTree(sourcePersonId) ? sourcePersonId : '') ||
    (isPersonInTree(selectedPersonId.value) ? selectedPersonId.value : '') ||
    (isPersonInTree(lastSelectValues.relationshipSource) ? lastSelectValues.relationshipSource : '') || people.value[0]?.id || ''
  const defaultTargetPersonId = (targetPersonId && isPersonInTree(targetPersonId) && targetPersonId !== defaultSourcePersonId ? targetPersonId : '') ||
    (isPersonInTree(lastSelectValues.relationshipTarget) && lastSelectValues.relationshipTarget !== defaultSourcePersonId ? lastSelectValues.relationshipTarget : '') ||
    people.value.find(person => person.id !== defaultSourcePersonId)?.id || ''
  const relationshipType = relationship
    ? relationshipTypes.includes(relationship.relationshipType as (typeof relationshipTypes)[number]) ? relationship.relationshipType : 'custom'
    : relationshipTypes.includes(lastSelectValues.relationshipType as (typeof relationshipTypes)[number]) ? lastSelectValues.relationshipType : 'custom'

  Object.assign(relationshipDraft, {
    id: relationship?.id || '',
    sourcePersonId: relationship?.sourcePersonId || defaultSourcePersonId,
    targetPersonId: relationship?.targetPersonId || defaultTargetPersonId,
    relationshipType,
    customType: relationship && !relationshipTypes.includes(relationship.relationshipType as (typeof relationshipTypes)[number])
      ? relationship.relationshipType : relationship ? '' : lastSelectValues.relationshipCustomType,
    startDate: dateToDraft(relationship?.startDate), endDate: dateToDraft(relationship?.endDate),
    notes: relationship?.notes || '', sourceIds: relationship?.sourceIds || []
  })
  clearValues(relationshipCustomValues)
  Object.assign(relationshipCustomValues, relationship?.customFields || {})
  restoreCustomSelectValues(relationshipFields.value, relationshipCustomValues)
  panel.value = 'relationship'
}

function openRelationshipFromConnection(sourcePersonId: string, targetPersonId: string): void {
  if (sourcePersonId === targetPersonId) return

  openRelationship(undefined, sourcePersonId, targetPersonId)
}

function swapRelationshipPeople(): void {
  const sourcePersonId = relationshipDraft.sourcePersonId
  relationshipDraft.sourcePersonId = relationshipDraft.targetPersonId
  relationshipDraft.targetPersonId = sourcePersonId
}

function handleFormEnter(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.isComposing) return

  const target = event.target
  if (target instanceof HTMLTextAreaElement) return
  if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return
  if (target instanceof HTMLInputElement && ['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit'].includes(target.type)) return

  const form = event.currentTarget
  if (!(form instanceof HTMLFormElement)) return

  event.preventDefault()
  form.requestSubmit()
}

async function saveRelationshipDraft(): Promise<void> {
  if (!activeTreeId.value) return
  await safely(async () => {
    const existing = relationships.value.find(item => item.id === relationshipDraft.id)
    const now = new Date().toISOString()
    await saveRelationship({
      id: relationshipDraft.id || crypto.randomUUID(), treeId: activeTreeId.value,
      sourcePersonId: relationshipDraft.sourcePersonId, targetPersonId: relationshipDraft.targetPersonId,
      relationshipType: relationshipDraft.relationshipType === 'custom' ? relationshipDraft.customType.trim() : relationshipDraft.relationshipType,
      notes: relationshipDraft.notes || undefined,
      startDate: dateFromDraft(relationshipDraft.startDate), endDate: dateFromDraft(relationshipDraft.endDate),
      sourceIds: relationshipDraft.sourceIds, customFields: { ...relationshipCustomValues },
      createdAt: existing?.createdAt || now, updatedAt: now
    })
    panel.value = null
  })
}

function openEvent(event?: FamilyEvent): void {
  if (sharedMode.value) return
  Object.assign(eventDraft, {
    id: event?.id || '',
    type: event ? eventTypeLabels.includes(event.type) ? event.type : 'custom' : eventTypeLabels.includes(lastSelectValues.eventType) ? lastSelectValues.eventType : 'other',
    customType: event ? !eventTypeLabels.includes(event.type) ? event.type : '' : lastSelectValues.eventCustomType, title: event?.title || '',
    date: dateToDraft(event?.date), place: event?.place || '',
    description: event?.description || '', personIds: event?.participants.map(person => person.personId) || (selectedPersonId.value ? [selectedPersonId.value] : []), sourceIds: event?.sourceIds || []
  })
  clearValues(eventCustomValues)
  Object.assign(eventCustomValues, event?.customFields || {})
  restoreCustomSelectValues(eventFields.value, eventCustomValues)
  panel.value = 'event'
}

async function saveEventDraft(): Promise<void> {
  if (!activeTreeId.value) return
  await safely(async () => {
    const existing = events.value.find(item => item.id === eventDraft.id)
    const now = new Date().toISOString()
    await saveEvent({
      id: eventDraft.id || crypto.randomUUID(), treeId: activeTreeId.value,
      type: eventDraft.type === 'custom' ? eventDraft.customType.trim() : eventDraft.type,
      title: eventDraft.title, date: dateFromDraft(eventDraft.date), place: eventDraft.place || undefined,
      description: eventDraft.description || undefined, participants: eventDraft.personIds.map(personId => ({ personId })),
      sourceIds: eventDraft.sourceIds, customFields: { ...eventCustomValues },
      createdAt: existing?.createdAt || now, updatedAt: now
    })
    panel.value = null
  })
}

function openSource(source?: Source): void {
  if (sharedMode.value) return
  Object.assign(sourceDraft, {
    id: source?.id || '', title: source?.title || '', author: source?.author || '',
    publication: source?.publication || '', url: source?.url || '', archiveReference: source?.archiveReference || '', notes: source?.notes || ''
  })
  panel.value = 'source'
}

async function saveSourceDraft(): Promise<void> {
  if (!activeTreeId.value) return
  await safely(async () => {
    const existing = sources.value.find(item => item.id === sourceDraft.id)
    const now = new Date().toISOString()
    await saveSource({
      id: sourceDraft.id || crypto.randomUUID(), treeId: activeTreeId.value,
      title: sourceDraft.title, author: sourceDraft.author || undefined,
      publication: sourceDraft.publication || undefined, url: sourceDraft.url || undefined,
      archiveReference: sourceDraft.archiveReference || undefined, notes: sourceDraft.notes || undefined,
      createdAt: existing?.createdAt || now, updatedAt: now
    })
    panel.value = null
  })
}

function openField(field?: CustomFieldDefinition): void {
  if (sharedMode.value) return
  Object.assign(fieldDraft, {
    id: field?.id || '', name: field?.name || '', key: field?.key || '',
    target: field?.target || lastSelectValues.fieldTarget, type: field?.type || lastSelectValues.fieldType,
    options: field?.options.join(', ') || '', required: field?.required || false,
    description: field?.description || ''
  })
  panel.value = 'field'
}

watch(panel, (_, previous) => {
  if (previous === 'person') {
    pendingRelatedPerson.value = null
    lastSelectValues.personGender = personDraft.gender
    lastSelectValues.personStatus = personDraft.livingStatus
    rememberCustomSelectValues(personFields.value, customValues)
  } else if (previous === 'relationship') {
    lastSelectValues.relationshipSource = relationshipDraft.sourcePersonId
    lastSelectValues.relationshipTarget = relationshipDraft.targetPersonId
    lastSelectValues.relationshipType = relationshipDraft.relationshipType
    lastSelectValues.relationshipCustomType = relationshipDraft.customType
    rememberCustomSelectValues(relationshipFields.value, relationshipCustomValues)
  } else if (previous === 'event') {
    lastSelectValues.eventType = eventDraft.type
    lastSelectValues.eventCustomType = eventDraft.customType
    rememberCustomSelectValues(eventFields.value, eventCustomValues)
  } else if (previous === 'field') {
    lastSelectValues.fieldTarget = fieldDraft.target
    lastSelectValues.fieldType = fieldDraft.type
  }
})

async function saveFieldDraft(): Promise<void> {
  if (!activeTreeId.value) return
  await safely(async () => {
    const existing = customFields.value.find(field => field.id === fieldDraft.id)
    const now = new Date().toISOString()
    const savedField = await saveCustomField({
      id: fieldDraft.id || crypto.randomUUID(), treeId: activeTreeId.value, name: fieldDraft.name,
      key: fieldDraft.key, target: fieldDraft.target, type: fieldDraft.type,
      options: fieldDraft.options.split(',').map(value => value.trim()).filter(Boolean),
      required: fieldDraft.required, description: fieldDraft.description || undefined,
      createdAt: existing?.createdAt || now, updatedAt: now
    })
    customFields.value = existing
      ? customFields.value.map(field => field.id === savedField.id ? savedField : field)
      : [...customFields.value, savedField]
    panel.value = null
  }, false)
}

async function deleteSelectedPerson(): Promise<void> {
  if (!selectedPerson.value || !activeTreeId.value) return
  if (!window.confirm(t('people.confirmDelete', { name: displayName(selectedPerson.value) }))) return
  await safely(async () => {
    await deletePerson(activeTreeId.value, selectedPerson.value!.id)
  })
}

async function removeRelationshipRecord(relationshipId: string): Promise<void> {
  if (!window.confirm(t('relationships.confirmDelete'))) return
  await safely(async () => { await deleteRelationship(activeTreeId.value, relationshipId) })
}

async function removeEventRecord(eventId: string): Promise<void> {
  if (!window.confirm(t('events.confirmDelete'))) return
  await safely(async () => { await deleteEvent(activeTreeId.value, eventId) })
}

async function removeSourceRecord(sourceId: string): Promise<void> {
  if (!window.confirm(t('sources.confirmDelete'))) return
  await safely(async () => { await deleteSource(activeTreeId.value, sourceId) })
}

async function removeTree(): Promise<void> {
  if (!activeTree.value || !window.confirm(`${t('tree.delete')}: ${activeTree.value.name}?`)) return
  await safely(async () => {
    await deleteFamilyTree(activeTreeId.value)
    activeTreeId.value = ''
  })
}

function isFileDrag(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types || []).includes('Files')
}

function startSidebarFileDrag(event: DragEvent): void {
  if (!isFileDrag(event)) return
  fileDragDepth++
  isFileDragActive.value = Boolean(selectedPerson.value)
}

function continueSidebarFileDrag(event: DragEvent): void {
  const transfer = event.dataTransfer
  if (!transfer || !isFileDrag(event)) return
  transfer.dropEffect = selectedPerson.value ? 'copy' : 'none'
}

function leaveSidebarFileDrag(event: DragEvent): void {
  if (!isFileDrag(event)) return
  fileDragDepth = Math.max(0, fileDragDepth - 1)
  if (fileDragDepth === 0) isFileDragActive.value = false
}

async function dropSidebarFiles(event: DragEvent): Promise<void> {
  if (!isFileDrag(event)) return
  fileDragDepth = 0
  isFileDragActive.value = false
  if (sharedMode.value) return
  const files = Array.from(event.dataTransfer?.files || [])
  if (selectedPerson.value) await uploadFiles(files)
}

async function uploadMedia(event: Event, association: { eventId?: string; relationshipId?: string } = {}): Promise<void> {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files || [])
  await uploadFiles(files, association)
  input.value = ''
}

async function uploadFiles(files: File[], association: { eventId?: string; relationshipId?: string } = {}): Promise<void> {
  if (!activeTreeId.value || !selectedPerson.value || !files.length) return
  await safely(async () => {
    for (const file of files) {
      const now = new Date().toISOString()
      const id = crypto.randomUUID()
      const savedMedia = await saveMedia({
        id, treeId: activeTreeId.value, personIds: [selectedPersonId.value],
        eventIds: association.eventId ? [association.eventId] : [],
        relationshipIds: association.relationshipId ? [association.relationshipId] : [],
        kind: file.type.startsWith('image/') ? 'photo' : file.type.startsWith('audio/') ? 'audio' : file.type.startsWith('video/') ? 'video' : 'document',
        filename: file.name, mimeType: file.type || 'application/octet-stream', size: file.size,
        createdAt: now
      }, file)
      media.value = [...media.value, savedMedia]
      mediaCustomValues[savedMedia.id] = { ...savedMedia.customFields }
    }
  }, false)
  await refreshMediaUrls()
  await updateStorageEstimate()
}

async function updateMediaCaption(item: Media, event: Event): Promise<void> {
  const blob = await getMediaBlob(item.id)
  if (!blob) return
  const caption = (event.target as HTMLInputElement).value.trim()
  await safely(async () => {
    await saveMedia({ ...item, caption: caption || undefined }, blob)
  })
}

function updateMediaCustomValues(mediaId: string, values: Record<string, unknown>): void {
  mediaCustomValues[mediaId] = values
}

async function saveMediaCustomFields(item: Media): Promise<void> {
  const blob = await getMediaBlob(item.id)
  if (!blob) return
  await safely(async () => {
    await saveMedia({ ...item, customFields: mediaCustomValues[item.id] || {} }, blob)
  })
}

async function downloadBackup(): Promise<void> {
  try {
    const { exportBackup } = await import('../persistence/backup')
    const blob = await exportBackup()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `family-tree-${new Date().toISOString().slice(0, 10)}.zip`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    notice.value = t('backup.exportDone')
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    errorMessage.value = t('errors.save', { reason })
  }
}

async function shareActiveTree(): Promise<void> {
  if (!activeTreeId.value || sharedMode.value) return
  showShareModal.value = true
  shareBusy.value = true
  errorMessage.value = ''
  notice.value = ''
  try {
    shareLink.value = await createShareLink(activeTreeId.value)
    const tokens = getShareTokens()
    shareGuestToken.value = tokens.guestToken
    shareUserToken.value = tokens.userToken
    notice.value = t('share.created')
  } catch (error) {
    errorMessage.value = t('share.failed', { reason: error instanceof Error ? error.message : String(error) })
  } finally {
    shareBusy.value = false
  }
}

async function copyShareLink(): Promise<void> {
  if (!shareLink.value) return
  try {
    await navigator.clipboard.writeText(shareLink.value)
    notice.value = t('share.copied')
  } catch {
    errorMessage.value = t('share.copyFailed')
  }
}

function saveShareSettings(): void {
  saveShareUserToken(shareUserToken.value)
  const tokens = getShareTokens()
  shareGuestToken.value = tokens.guestToken
  shareUserToken.value = tokens.userToken
  notice.value = t('share.settingsSaved')
}

function resetGuestToken(): void {
  clearShareGuestToken()
  shareGuestToken.value = ''
  notice.value = t('share.guestTokenReset')
}

async function openSharedLink(): Promise<void> {
  const payload = parseShareHash(window.location.hash)
  if (!payload) return

  loading.value = true
  errorMessage.value = ''
  notice.value = ''
  try {
    const snapshot = await loadSharedSnapshot(payload)
    sharedMode.value = true
    sharedSnapshotId.value = snapshot.id
    sharedTreeName.value = snapshot.tree.name
    sharedImportedAt.value = snapshot.importedAt
    activeTreeId.value = ''
    trees.value = []
    applySnapshotData(snapshot)
    // A shared tree opens with no context: no person is selected until the viewer picks one.
    selectedPersonId.value = ''
    verticalBranchRootId.value = ''
    verticalBranchHistory.value = []
    showIsolatedPeople.value = true
    hiddenRelationshipTypes.value = [...defaultHiddenRelationshipTypes]
    relationshipFiltersCustomized.value = false
    focusHops.value = 2
    layoutSeed.value = 0
    nodePositions.value = {}
    visualizer.value = 'family-tree'
    await refreshMediaUrls()
    await updateStorageEstimate()
    notice.value = t('share.readOnlyNotice', { name: sharedTreeName.value || t('common.unnamedPerson') })
  } catch (error) {
    errorMessage.value = t('share.openFailed', { reason: error instanceof Error ? error.message : String(error) })
  } finally {
    loading.value = false
  }
}

function exitSharedMode(): void {
  const url = new URL(window.location.href)
  url.hash = ''
  window.history.replaceState({}, '', url.toString())
  sharedMode.value = false
  sharedSnapshotId.value = ''
  sharedTreeName.value = ''
  sharedImportedAt.value = ''
  shareLink.value = ''
  void refresh()
}

async function chooseBackup(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const { inspectBackup } = await import('../persistence/backup')
    const summary = await inspectBackup(file)
    restoreSummary.value = t('backup.importSummary', {
      trees: summary.treeCount, people: summary.personCount,
      relationships: summary.relationshipCount, media: summary.mediaCount
    })
    pendingRestore.value = file
  } catch (error) {
    errorMessage.value = t('backup.invalid', { reason: error instanceof Error ? error.message : String(error) })
  }
}

async function confirmRestore(): Promise<void> {
  if (!pendingRestore.value) return
  try {
    const { restoreBackup } = await import('../persistence/backup')
    await restoreBackup(pendingRestore.value)
    pendingRestore.value = null
    notice.value = t('backup.importDone')
    await refresh()
  } catch (error) {
    errorMessage.value = t('backup.invalid', { reason: error instanceof Error ? error.message : String(error) })
  }
}

async function selectVisualizerPerson(id: string): Promise<void> {
  peopleOpen.value = false
  if (visualizer.value === 'vertical-family-tree' && id &&
    !selectVerticalFamilyTreeBranch(people.value, relationships.value, verticalBranchRootId.value).people.some(person => person.id === id)) {
    openVerticalFamilyBranch(id)
  }
  selectedPersonId.value = id
  if (!id) focusedView.value = false
  else if (!visiblePeople.value.some(person => person.id === id)) searchQuery.value = ''
  await refreshMediaUrls()
}

// The default vertical branch root opens the widest possible tree:
// the person with the most relationships, ties broken by list order.
function defaultVerticalBranchRoot(people: Person[], relationships: Relationship[]): string {
  const degree = new Map<string, number>()
  for (const relationship of relationships) {
    degree.set(relationship.sourcePersonId, (degree.get(relationship.sourcePersonId) || 0) + 1)
    degree.set(relationship.targetPersonId, (degree.get(relationship.targetPersonId) || 0) + 1)
  }
  let bestId = people[0]?.id || ''
  let bestDegree = -1
  for (const person of people) {
    const count = degree.get(person.id) || 0
    if (count > bestDegree) {
      bestDegree = count
      bestId = person.id
    }
  }
  return bestId
}

function openVerticalFamilyBranch(personId: string): void {
  if (!personId || personId === verticalBranchRootId.value) return
  verticalBranchHistory.value = [...verticalBranchPath.value]
  verticalBranchRootId.value = personId
  selectedPersonId.value = personId
  focusedView.value = false
  void persistVisualizerPreference()
}

function navigateVerticalFamilyBranch(personId: string): void {
  const branchIndex = verticalBranchPath.value.indexOf(personId)
  if (branchIndex < 0 || personId === verticalBranchRootId.value) return

  verticalBranchHistory.value = verticalBranchPath.value.slice(0, branchIndex)
  verticalBranchRootId.value = personId
  selectedPersonId.value = personId
  focusedView.value = false
  void persistVisualizerPreference()
}

function focusSelectedPerson(): void {
  focusedView.value = true
}

// Mobile viewer shell helpers. Everything hides/shows through CSS breakpoints, so
// these only toggle state and are harmless on desktop where the elements are hidden.
function toggleDetailsSheet(): void {
  sheetExpanded.value = !sheetExpanded.value
}

function openPeopleOverlay(): void {
  fabOpen.value = false
  topMenuOpen.value = false
  addMenuOpen.value = false
  peopleOpen.value = true
  void nextTick(() => searchInput.value?.focus())
}

function fabAction(action: () => void): void {
  fabOpen.value = false
  action()
}

function showAllPeople(): void {
  focusedView.value = false
}

function toggleRelationshipType(type: string, checked: boolean): void {
  relationshipFiltersCustomized.value = true
  hiddenRelationshipTypes.value = checked
    ? hiddenRelationshipTypes.value.filter(value => value !== type)
    : [...hiddenRelationshipTypes.value, type]
  void persistVisualizerPreference()
}

function updateFocusHops(hops: number): void {
  focusHops.value = Math.max(1, Math.min(5, Math.floor(hops)))
  void persistVisualizerPreference()
}

function updateNodePositions(positions: Record<string, XYPosition>): void {
  nodePositions.value = positions
  void persistVisualizerPreference()
}

function updateShowIsolatedPeople(show: boolean): void {
  showIsolatedPeople.value = show
  void persistVisualizerPreference()
}

function rearrangeGraph(): void {
  nodePositions.value = {}
  layoutSeed.value++
  void persistVisualizerPreference()
}

function loadMorePeople(): void {
  peopleDisplayLimit.value += 200
}

function selectVisualizer(value: 'network' | 'family-tree' | 'vertical-family-tree' | 'timeline'): void {
  visualizer.value = value
  if (value === 'vertical-family-tree' && !people.value.some(person => person.id === verticalBranchRootId.value)) {
    verticalBranchRootId.value = selectedPersonId.value || defaultVerticalBranchRoot(people.value, relationships.value)
    verticalBranchHistory.value = []
  }
  void persistVisualizerPreference()
}

async function persistVisualizerPreference(): Promise<void> {
  if (!activeTreeId.value || sharedMode.value) return
  try {
    await saveVisualizerPreference(activeTreeId.value, 'workspace', {
      visualizer: visualizer.value,
      hiddenRelationshipTypes: hiddenRelationshipTypes.value,
      relationshipFiltersCustomized: relationshipFiltersCustomized.value,
      focusHops: focusHops.value,
      layoutSeed: layoutSeed.value,
      nodePositions: nodePositions.value,
      showIsolatedPeople: showIsolatedPeople.value,
      verticalBranchRootId: verticalBranchRootId.value,
      verticalBranchHistory: verticalBranchHistory.value
    })
  } catch (error) {
    errorMessage.value = t('errors.save', { reason: error instanceof Error ? error.message : String(error) })
  }
}

async function downloadMedia(item: Media): Promise<void> {
  const blob = await getMediaBlob(item.id)
  if (!blob) {
    errorMessage.value = t('errors.save', { reason: item.filename })
    return
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = item.filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function openPhoto(item: Media, event: MouseEvent): Promise<void> {
  photoTrigger.value = event.currentTarget as HTMLButtonElement
  lightboxPhotoId.value = item.id
  await nextTick()
  photoViewerCloseButton.value?.focus()
}

function closePhotoViewer(): void {
  lightboxPhotoId.value = ''
  void nextTick(() => {
    if (photoTrigger.value?.isConnected) photoTrigger.value.focus()
  })
}

function movePhotoViewer(direction: -1 | 1): void {
  const nextPhoto = selectedPhotos.value[lightboxPhotoIndex.value + direction]
  if (nextPhoto) lightboxPhotoId.value = nextPhoto.id
}


async function removeMediaItem(item: Media): Promise<void> {
  if (!window.confirm(`${t('actions.delete')}: ${item.filename}?`)) return
  await safely(async () => deleteMedia(activeTreeId.value, item.id))
}

async function removeField(fieldId: string): Promise<void> {
  if (!window.confirm(t('custom.deleteConfirm'))) return
  await safely(async () => deleteCustomField(activeTreeId.value, fieldId))
}

watch(locale, value => {
  if (import.meta.client) localStorage.setItem('family-tree-locale', value)
})

// Theme defaults to dark; light mode is an opt-in persisted like the locale.
// The inline head script applies the saved theme before first paint, this only syncs state.
const theme = ref<'dark' | 'light'>('dark')
watch(theme, value => {
  if (!import.meta.client) return
  if (value === 'light') document.documentElement.dataset.theme = 'light'
  else delete document.documentElement.dataset.theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', value === 'light' ? '#ffffff' : '#000000')
  localStorage.setItem('family-tree-theme', value)
})
watch(searchQuery, () => { peopleDisplayLimit.value = 200 })

// Toasts auto-dismiss so they never push content around; errors stay up longer.
const noticeTimeoutMs = 8000
const errorTimeoutMs = 12000
let noticeTimer = 0
let errorTimer = 0
watch(notice, value => {
  window.clearTimeout(noticeTimer)
  if (value) noticeTimer = window.setTimeout(() => { notice.value = '' }, noticeTimeoutMs)
})
watch(errorMessage, value => {
  window.clearTimeout(errorTimer)
  if (value) errorTimer = window.setTimeout(() => { errorMessage.value = '' }, errorTimeoutMs)
})

function handleKeydown(event: KeyboardEvent): void {
  if (lightboxPhoto.value) {
    if (event.key === 'Escape') closePhotoViewer()
    if (event.key === 'ArrowLeft') movePhotoViewer(-1)
    if (event.key === 'ArrowRight') movePhotoViewer(1)
    if (['Escape', 'ArrowLeft', 'ArrowRight'].includes(event.key)) event.preventDefault()
    return
  }

  if (event.key === 'Escape') {
    if (panel.value) panel.value = null
    else if (showShareModal.value) showShareModal.value = false
    else if (fabOpen.value) fabOpen.value = false
    else if (topMenuOpen.value) topMenuOpen.value = false
    else if (addMenuOpen.value) addMenuOpen.value = false
    else if (peopleOpen.value) peopleOpen.value = false
    else if (sheetExpanded.value) sheetExpanded.value = false
  }

  const target = event.target
  const isTextEntryTarget = target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('input, textarea, select'))
  if (
    !isEditPersonShortcut(event) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
    panel.value || isTextEntryTarget
  ) return

  if (selectedPerson.value) openPerson(selectedPerson.value)
}

watch(selectedPersonId, () => {
  if (lightboxPhotoId.value) lightboxPhotoId.value = ''
  sheetExpanded.value = false
})

onMounted(async () => {
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('hashchange', () => { void openSharedLink() })
  // First visit: fall back to the browser language when nothing is saved yet.
  const savedLocale = localStorage.getItem('family-tree-locale')
  if (savedLocale === 'en' || savedLocale === 'uk') await setLocale(savedLocale)
  else await setLocale(navigator.language?.toLowerCase().startsWith('uk') ? 'uk' : 'en')
  // First visit: fall back to the system color scheme when nothing is saved yet.
  const savedTheme = localStorage.getItem('family-tree-theme')
  if (savedTheme === 'light' || savedTheme === 'dark') theme.value = savedTheme
  else {
    theme.value = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
    localStorage.setItem('family-tree-theme', theme.value)
  }
  try {
    await navigator.storage?.persist?.()
    const tokens = getShareTokens()
    shareGuestToken.value = tokens.guestToken
    shareUserToken.value = tokens.userToken
    const sharedPayload = parseShareHash(window.location.hash)
    if (sharedPayload) {
      await openSharedLink()
    } else {
      await refresh()
    }
  } catch (error) {
    errorMessage.value = t('errors.storage', { reason: error instanceof Error ? error.message : String(error) })
  } finally {
    loading.value = false
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  window.clearTimeout(noticeTimer)
  window.clearTimeout(errorTimer)
  Object.values(mediaUrls.value).forEach(url => URL.revokeObjectURL(url))
})
</script>

<template>
  <main class="workspace">
    <header class="topbar">
      <div class="brand">
        <img class="brand-mark" src="/tree-logo.svg" alt="">
        <strong>{{ t('app.title') }}</strong>
        <span class="topbar-tree-name">{{ activeTree?.name || sharedTreeName }}</span>
      </div>
      <div class="top-actions" :class="{ open: topMenuOpen }">
        <div v-if="!sharedMode" class="topbar-tree-block">
          <select v-model="activeTreeId" :aria-label="t('tree.choose')" @change="refresh">
            <option v-for="tree in trees" :key="tree.id" :value="tree.id">{{ tree.name }}</option>
          </select>
          <div class="topbar-tree-actions">
            <button type="button" @click="topMenuOpen = false; createAdditionalTree()"><AppIcon :icon="Plus" />{{ t('tree.add') }}</button>
            <button type="button" @click="topMenuOpen = false; removeTree()"><AppIcon :icon="Trash2" />{{ t('tree.delete') }}</button>
          </div>
        </div>
        <label class="language-label"><span class="sr-only">{{ t('common.language') }}</span><select :value="locale" @change="setLocale(($event.target as HTMLSelectElement).value as 'en' | 'uk')">
          <option value="en">English</option><option value="uk">Українська</option>
        </select></label>
        <button v-if="!sharedMode" type="button" @click="topMenuOpen = false; importInput?.click()"><AppIcon :icon="Upload" />{{ t('actions.import') }}</button>
        <input v-if="!sharedMode" ref="importInput" class="sr-only" type="file" accept=".zip,application/zip" @change="chooseBackup">
        <button v-if="!sharedMode" type="button" class="menu-export" @click="topMenuOpen = false; downloadBackup()"><AppIcon :icon="Download" />{{ t('actions.export') }}</button>
        <button v-if="!sharedMode" type="button" @click="topMenuOpen = false; showShareModal = true"><AppIcon :icon="Settings" />{{ t('share.settings') }}</button>
        <button v-if="!sharedMode" type="button" :disabled="!activeTreeId || shareBusy" @click="topMenuOpen = false; shareActiveTree()"><AppIcon :icon="Share2" />{{ t('actions.share') }}</button>
        <button v-if="sharedMode" type="button" @click="topMenuOpen = false; exitSharedMode()"><AppIcon :icon="LogOut" />{{ t('share.exit') }}</button>
        <div class="topbar-meta"><span>{{ storageText }}</span><span v-if="!sharedMode">{{ t('app.backupReminder') }}</span></div>
      </div>
      <button v-if="!sharedMode" type="button" class="topbar-export" @click="downloadBackup()"><AppIcon :icon="Download" />{{ t('actions.export') }}</button>
      <div class="topbar-controls">
        <button v-if="!sharedMode && trees.length" type="button" class="topbar-add" :aria-label="t('actions.add')" :aria-expanded="addMenuOpen" @click="topMenuOpen = false; addMenuOpen = !addMenuOpen"><AppIcon :icon="addMenuOpen ? X : Plus" /></button>
        <button type="button" class="topbar-search" :aria-label="t('people.search')" @click="openPeopleOverlay"><AppIcon :icon="Search" /></button>
        <button type="button" class="topbar-menu-btn" :aria-label="t('actions.menu')" :aria-expanded="topMenuOpen" @click="addMenuOpen = false; fabOpen = false; topMenuOpen = !topMenuOpen"><AppIcon :icon="topMenuOpen ? X : Ellipsis" /></button>
        <button type="button" class="theme-toggle" :aria-label="theme === 'dark' ? t('common.lightTheme') : t('common.darkTheme')" @click="theme = theme === 'dark' ? 'light' : 'dark'"><AppIcon :icon="theme === 'dark' ? Sun : Moon" /></button>
      </div>
    </header>

    <section v-if="loading" class="empty-state"><p>{{ t('app.loading') }}</p></section>
    <section v-else-if="!sharedMode && !trees.length" class="empty-state setup-state">
      <p class="eyebrow">{{ t('app.title') }}</p><h1>{{ t('tree.empty') }}</h1>
      <form class="tree-create" data-bwignore="true" data-lpignore="true" @submit.prevent="createTree" @keydown.enter="handleFormEnter">
        <label><span>{{ t('tree.name') }} <span class="required-marker" aria-hidden="true">*</span></span><input v-model="treeDraft.name" data-bwignore="true" data-lpignore="true" required autofocus></label>
        <label>{{ t('tree.description') }}<textarea v-model="treeDraft.description" data-bwignore="true" data-lpignore="true" rows="3" /></label>
        <button class="primary" type="submit">{{ t('tree.create') }}</button>
      </form>
    </section>

    <template v-else>
      <div class="workspace-grid">
        <aside class="people-rail" :class="{ open: peopleOpen }" :aria-label="t('people.title')">
          <label class="search-box"><span class="sr-only">{{ t('people.search') }}</span><input ref="searchInput" v-model="searchQuery" type="search" data-bwignore="true" data-lpignore="true" :placeholder="t('people.search')"></label>
          <div class="rail-heading"><h2>{{ t('people.title') }}</h2><span>{{ visiblePeople.length }}</span><button type="button" class="rail-close" :aria-label="t('common.dismiss')" @click="peopleOpen = false"><AppIcon :icon="X" /></button></div>
          <p v-if="!people.length" class="muted">{{ t('people.empty') }}</p>
          <p v-else-if="!visiblePeople.length" class="muted">{{ t('visualizer.noResults') }}</p>
          <button v-for="person in visiblePeoplePage" :key="person.id" class="person-row" :class="{ selected: person.id === selectedPersonId }" @click="selectVisualizerPerson(person.id)">
            <span class="avatar">{{ (person.givenName || '?').slice(0, 1).toLocaleUpperCase(locale) }}</span>
            <span class="person-row-copy"><strong>{{ displayName(person) }}</strong><small>{{ personLifeDates(person) || person.occupation || ' ' }}</small></span>
          </button>
          <button v-if="visiblePeople.length > peopleDisplayLimit" class="load-more" @click="loadMorePeople">{{ t('people.loadMore', { count: Math.min(visiblePeople.length - peopleDisplayLimit, 200) }) }}</button>
        </aside>

        <section class="visualization" :aria-label="t('visualizer.title')">
          <div class="visualization-header">
            <div class="view-tabs" role="tablist" :aria-label="t('visualizer.title')">
              <button role="tab" :aria-selected="visualizer === 'family-tree'" :class="{ active: visualizer === 'family-tree' }" @click="selectVisualizer('family-tree')">{{ t('visualizer.familyTree') }}</button>
              <button role="tab" :aria-selected="visualizer === 'vertical-family-tree'" :class="{ active: visualizer === 'vertical-family-tree' }" @click="selectVisualizer('vertical-family-tree')">{{ t('visualizer.verticalFamilyTree') }}</button>
              <button role="tab" :aria-selected="visualizer === 'network'" :class="{ active: visualizer === 'network' }" @click="selectVisualizer('network')">{{ t('visualizer.network') }}</button>
              <button role="tab" :aria-selected="visualizer === 'timeline'" :class="{ active: visualizer === 'timeline' }" @click="selectVisualizer('timeline')">{{ t('visualizer.timeline') }}</button>
            </div>
            <button type="button" :disabled="(!selectedPersonId && !focusedView) || visualizer === 'timeline'" :aria-label="visualizer === 'vertical-family-tree' ? t('visualizer.openBranch') : focusedView ? t('actions.showAll') : t('actions.center')" @click="visualizer === 'vertical-family-tree' ? openVerticalFamilyBranch(selectedPersonId) : focusedView ? showAllPeople() : focusSelectedPerson()"><span class="view-toggle-icon" aria-hidden="true"><AppIcon :icon="Focus" /></span><span class="view-toggle-label">{{ visualizer === 'vertical-family-tree' ? t('visualizer.openBranch') : focusedView ? t('actions.showAll') : t('actions.center') }}</span></button>
          </div>

          <FamilyNetwork
            v-if="visualizer !== 'timeline'"
            :layout="visualizer === 'family-tree' ? 'family-tree' : visualizer === 'vertical-family-tree' ? 'vertical-family-tree' : 'network'"
            :branch-root-id="verticalBranchRootId"
            :branch-path="verticalBranchPath"
            :people="visualizer === 'vertical-family-tree' ? people : graphPeople"
            :relationships="relationships"
            :relationship-types="visibleRelationshipTypes"
            :hidden-relationship-types="hiddenRelationshipTypes"
            :relationship-labels="relationshipLabels"
            :person-labels="visualizer === 'vertical-family-tree' ? verticalPersonLabels : personLabels"
            :selected-person-id="selectedPersonId"
            :focused="focusedView"
            :focus-hops="focusHops"
            :person-addition-token="personAdditionToken"
            :layout-seed="layoutSeed"
            :node-positions="nodePositions"
            :show-isolated-people="showIsolatedPeople"
            :filters-label="t('visualizer.filters')"
            :branch-navigation-label="t('visualizer.branchNavigation')"
            :open-branch-label="t('visualizer.openBranch')"
            :focus-hops-label="t('graph.focusHops')"
            :show-isolated-label="t('graph.showIsolated')"
            :show-more-label="t('visualizer.showMoreFilters')"
            :show-less-label="t('visualizer.showLessFilters')"
            :rearrange-label="t('graph.rearrange')"
            :canvas-menu-label="t('graph.canvasMenu')"
            :add-person-label="t('actions.addPerson')"
            :add-relationship-label="t('actions.addRelationship')"
            :add-parent-label="t('graph.addParent')"
            :add-child-label="t('graph.addChild')"
            :add-spouse-label="t('graph.addSpouse')"
            :relationship-limit-reached-label="t('graph.relationshipLimitReached')"
            :large-graph-hint="t('visualizer.largeGraph')"
            :show-large-graph-hint="visualizer !== 'vertical-family-tree' && graphIsLimited"
            :read-only="sharedMode"
            @select-person="selectVisualizerPerson"
            @open-branch="openVerticalFamilyBranch"
            @navigate-branch="navigateVerticalFamilyBranch"
            @toggle-relationship-type="toggleRelationshipType"
            @update-focus-hops="updateFocusHops"
            @update-node-positions="updateNodePositions"
            @update-show-isolated-people="updateShowIsolatedPeople"
            @rearrange="rearrangeGraph"
            @add-person="openPerson()"
            @add-related-person="openRelatedPerson"
            @add-relationship="openRelationship(undefined, $event)"
            @create-relationship="openRelationshipFromConnection"
          />
          <div v-else class="timeline-view">
            <p v-if="!timelineEvents.length" class="muted">{{ t('visualizer.noEvents') }}</p>
            <article v-for="entry in timelineEvents" :key="entry.id" class="timeline-event">
              <time v-if="entry.date">{{ displayDate(entry.date) }}</time>
              <span class="timeline-dot" aria-hidden="true" />
              <div><h3>{{ timelineEntryTitle(entry) }}</h3><p>{{ entry.place }}<span v-if="entry.place && entry.description"> · </span>{{ entry.description }}</p>
                <button v-for="personId in entry.participantIds" :key="personId" class="text-button" @click="selectVisualizerPerson(personId)">{{ displayName(people.find(person => person.id === personId)!) }}</button>
                <button v-if="entry.kind === 'event' && !sharedMode" class="text-button" @click="openEvent(entry.event)">{{ t('actions.edit') }}</button>
              </div>
            </article>
          </div>

          <template v-if="!sharedMode">
            <div v-if="fabOpen" class="fab-backdrop" aria-hidden="true" @click="fabOpen = false" />
            <div class="fab-cluster" :class="{ 'sheet-up': sheetExpanded, 'no-sheet': !selectedPerson }">
              <div v-if="fabOpen" class="fab-menu" role="menu" :aria-label="t('actions.add')">
                <button type="button" role="menuitem" @click="fabAction(openPerson)"><AppIcon :icon="Plus" />{{ t('actions.addPerson') }}</button>
                <button type="button" role="menuitem" :disabled="people.length < 2" @click="fabAction(openRelationship)"><AppIcon :icon="Plus" />{{ t('actions.addRelationship') }}</button>
                <button type="button" role="menuitem" @click="fabAction(openEvent)"><AppIcon :icon="Plus" />{{ t('actions.addEvent') }}</button>
                <button type="button" role="menuitem" @click="fabAction(openSource)"><AppIcon :icon="Plus" />{{ t('actions.addSource') }}</button>
                <button type="button" role="menuitem" @click="fabAction(openField)"><AppIcon :icon="Plus" />{{ t('actions.addField') }}</button>
              </div>
              <button type="button" class="fab" :aria-label="t('actions.add')" :aria-expanded="fabOpen" @click="fabOpen = !fabOpen"><AppIcon :icon="fabOpen ? X : Plus" /></button>
            </div>
          </template>
        </section>

        <aside
          class="details-panel"
          :class="{ 'no-selection': !selectedPerson, expanded: sheetExpanded }"
          :aria-label="t('people.title')"
          @dragenter.prevent="startSidebarFileDrag"
          @dragover.prevent="continueSidebarFileDrag"
          @dragleave="leaveSidebarFileDrag"
          @drop.prevent="dropSidebarFiles"
        >
          <div v-if="isFileDragActive" class="file-drop-overlay" role="status">{{ t('media.dropToAdd') }}</div>
          <template v-if="selectedPerson">
            <div class="sheet-grab" aria-hidden="true" @click="toggleDetailsSheet"><span /></div>
            <div class="detail-heading"><div><p class="eyebrow">{{ t('people.title') }}</p><h1>{{ displayName(selectedPerson) }}</h1></div><div class="detail-tools"><button type="button" class="sheet-toggle" :aria-label="t('actions.toggleDetails')" :aria-expanded="sheetExpanded" @click="toggleDetailsSheet"><AppIcon :icon="sheetExpanded ? ChevronDown : ChevronUp" /></button><div v-if="!sharedMode" class="compact-actions"><button :aria-label="t('actions.edit')" @click="openPerson(selectedPerson)"><AppIcon :icon="Pencil" /></button><button :aria-label="t('actions.delete')" @click="deleteSelectedPerson"><AppIcon :icon="Trash2" /></button></div></div></div>
            <p v-if="selectedPerson.deathPlace" class="detail-line"><strong>{{ t('people.deathPlace') }}:</strong> {{ selectedPerson.deathPlace }}</p>
            <dl class="person-facts">
              <div v-if="selectedPerson.middleName"><dt>{{ t('people.middleName') }}</dt><dd>{{ selectedPerson.middleName }}</dd></div>
              <div v-if="selectedPerson.birthDate"><dt>{{ t('people.birthDate') }}</dt><dd>{{ displayDate(selectedPerson.birthDate) }}</dd></div>
              <div v-if="selectedPerson.birthPlace"><dt>{{ t('people.birthPlace') }}</dt><dd>{{ selectedPerson.birthPlace }}</dd></div>
              <div v-if="selectedPerson.deathDate"><dt>{{ t('people.deathDate') }}</dt><dd>{{ displayDate(selectedPerson.deathDate) }}</dd></div>
              <div v-if="selectedPerson.birthName"><dt>{{ t('people.birthName') }}</dt><dd>{{ selectedPerson.birthName }}</dd></div>
              <div v-if="selectedPerson.preferredName"><dt>{{ t('people.preferredName') }}</dt><dd>{{ selectedPerson.preferredName }}</dd></div>
              <div v-if="selectedPerson.aliases.length"><dt>{{ t('people.aliases') }}</dt><dd>{{ selectedPerson.aliases.join(', ') }}</dd></div>
              <div v-if="selectedPerson.title"><dt>{{ t('people.titleField') }}</dt><dd>{{ selectedPerson.title }}</dd></div>
              <div v-if="selectedPerson.suffix"><dt>{{ t('people.suffix') }}</dt><dd>{{ selectedPerson.suffix }}</dd></div>
              <div v-if="selectedPerson.gender"><dt>{{ t('people.gender') }}</dt><dd>{{ genderLabel(selectedPerson.gender) }}</dd></div>
              <div v-if="selectedPerson.pronouns"><dt>{{ t('people.pronouns') }}</dt><dd>{{ selectedPerson.pronouns }}</dd></div>
              <div><dt>{{ t('people.status') }}</dt><dd>{{ livingStatusLabel(selectedPerson.livingStatus) }}</dd></div>
              <div v-if="selectedPerson.occupation"><dt>{{ t('people.occupation') }}</dt><dd>{{ selectedPerson.occupation }}</dd></div>
              <div v-if="selectedPerson.education"><dt>{{ t('people.education') }}</dt><dd>{{ selectedPerson.education }}</dd></div>
              <div v-if="selectedPerson.nationality"><dt>{{ t('people.nationality') }}</dt><dd>{{ selectedPerson.nationality }}</dd></div>
              <div v-if="selectedPerson.religion"><dt>{{ t('people.religion') }}</dt><dd>{{ selectedPerson.religion }}</dd></div>
              <div v-if="selectedPerson.deathCause"><dt>{{ t('people.deathCause') }}</dt><dd>{{ selectedPerson.deathCause }}</dd></div>
              <div v-if="selectedPerson.languages.length"><dt>{{ t('people.languages') }}</dt><dd>{{ selectedPerson.languages.join(', ') }}</dd></div>
              <div v-if="selectedPerson.tags.length"><dt>{{ t('people.tags') }}</dt><dd>{{ selectedPerson.tags.join(', ') }}</dd></div>
              <div v-if="selectedPerson.sourceIds.length"><dt>{{ t('people.sourcesAndCitations') }}</dt><dd>{{ selectedPerson.sourceIds.map(id => sources.find(source => source.id === id)?.title || id).join(', ') }}</dd></div>
              <template v-for="[key, value] in Object.entries(selectedPerson.customFields)" :key="key">
                <div v-if="value != null"><dt>{{ personFields.find(field => field.key === key)?.name || key }}</dt><dd>{{ displayDetailValue(value) }}</dd></div>
              </template>
            </dl>
            <p v-if="selectedPerson.biography" class="bio">{{ selectedPerson.biography }}</p>

            <section class="detail-section">
              <div class="section-heading"><h2>{{ t('relationships.title') }}</h2><button v-if="!sharedMode" :aria-label="t('actions.addRelationship')" @click="openRelationship()"><AppIcon :icon="Plus" /></button></div>
              <p v-if="!selectedRelationships.length" class="muted">{{ t('relationships.empty') }}</p>
              <div v-for="group in selectedRelationshipGroups" :key="group.key" class="relationship-group">
                <h3 class="relationship-group-title">{{ t(`relationships.${group.key}`) }}</h3>
                <div v-for="relationship in group.relationships" :key="relationship.id" class="record-row">
                  <button class="record-copy" @click="selectVisualizerPerson(relationshipOtherPersonId(relationship))">
                    <strong>{{ displayName(people.find(person => person.id === relationshipOtherPersonId(relationship))!) }}</strong>
                    <small>{{ relationshipPersonLabel(relationship) }}</small>
                  </button>
                  <button v-if="!sharedMode" :aria-label="t('actions.edit')" @click="openRelationship(relationship)"><AppIcon :icon="Pencil" /></button>
                  <button v-if="!sharedMode" :aria-label="t('actions.delete')" @click="removeRelationshipRecord(relationship.id)"><AppIcon :icon="Trash2" /></button>
                </div>
              </div>
            </section>

            <section class="detail-section">
              <div class="section-heading"><h2>{{ t('events.title') }}</h2><button v-if="!sharedMode" :aria-label="t('actions.addEvent')" @click="openEvent()"><AppIcon :icon="Plus" /></button></div>
              <p v-if="!selectedEvents.length" class="muted">{{ t('events.empty') }}</p>
              <div v-for="event in selectedEvents" :key="event.id" class="record-row">
                <button class="record-copy" @click="openEvent(event)"><strong>{{ event.title }}</strong><small>{{ displayDate(event.date) }}<span v-if="event.date && event.place"> · </span>{{ event.place }}</small></button>
                <label v-if="!sharedMode" class="icon-upload" :aria-label="t('actions.uploadMedia')"><AppIcon :icon="ImagePlus" /><input class="sr-only" type="file" multiple @change="uploadMedia($event, { eventId: event.id })"></label>
                <button v-if="!sharedMode" :aria-label="t('actions.delete')" @click="removeEventRecord(event.id)"><AppIcon :icon="Trash2" /></button>
              </div>
            </section>

            <section class="detail-section">
              <div class="section-heading"><h2>{{ t('media.title') }}</h2><label v-if="!sharedMode" class="icon-upload" :aria-label="t('actions.uploadMedia')"><AppIcon :icon="ImagePlus" /><input class="sr-only" type="file" multiple @change="uploadMedia"></label></div>
              <p v-if="!selectedMedia.length" class="muted">{{ t('media.empty') }}</p>
              <div v-for="item in selectedMedia" :key="item.id" class="media-item">
                <div class="media-row">
                  <button
                    v-if="mediaUrls[item.id]"
                    class="media-photo-button"
                    type="button"
                    :aria-label="t('media.viewFullScreen')"
                    @click="openPhoto(item, $event)"
                  ><img :src="mediaUrls[item.id]" :alt="item.caption || item.filename"></button>
                  <span v-else class="media-placeholder" aria-hidden="true"><AppIcon :icon="ImageIcon" :size="20" /></span>
                  <div class="media-copy"><strong>{{ item.filename }}</strong><small>{{ humanSize(item.size) }} · {{ item.kind }}</small></div>
                  <button :aria-label="t('media.download')" @click="downloadMedia(item)"><AppIcon :icon="Download" /></button>
                  <button v-if="!sharedMode" :aria-label="t('actions.delete')" @click="removeMediaItem(item)"><AppIcon :icon="Trash2" /></button>
                </div>
                <input v-if="!sharedMode" class="media-caption" :aria-label="t('media.caption')" :value="item.caption" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('media', 'caption')" :placeholder="t('media.caption')" @change="updateMediaCaption(item, $event)">
                <details v-if="!sharedMode && mediaFields.length" class="media-custom-fields">
                  <summary>{{ t('people.customFields') }}</summary>
                  <CustomFieldEditor
                    :values="mediaCustomValues[item.id] || item.customFields"
                    :fields="mediaFields"
                    :records="media"
                    :list-id-prefix="`media-${item.id}`"
                    :title="t('people.customFields')"
                    @update:values="updateMediaCustomValues(item.id, $event)"
                  />
                  <button type="button" @click="saveMediaCustomFields(item)">{{ t('actions.save') }}</button>
                </details>
              </div>
              <datalist :id="autocompleteListId('media', 'caption')"><option v-for="value in recordAutocompleteValues(media, 'caption')" :key="value" :value="value" /></datalist>
            </section>

            <section class="detail-section">
              <div class="section-heading"><h2>{{ t('sources.title') }}</h2><button v-if="!sharedMode" :aria-label="t('actions.addSource')" @click="openSource()"><AppIcon :icon="Plus" /></button></div>
              <p v-if="!sources.length" class="muted">{{ t('sources.empty') }}</p>
              <div v-for="source in sources" :key="source.id" class="record-row"><button class="record-copy" @click="sharedMode ? undefined : openSource(source)"><strong>{{ source.title }}</strong><small>{{ source.author || source.archiveReference }}</small></button><button v-if="!sharedMode" :aria-label="t('actions.delete')" @click="removeSourceRecord(source.id)"><AppIcon :icon="Trash2" /></button></div>
            </section>
            <p v-if="selectedPerson.notes" class="notes-block"><strong>{{ t('people.notes') }}</strong><br>{{ selectedPerson.notes }}</p>
          </template>
          <div v-else class="empty-inspector"><p class="eyebrow">{{ activeTree?.name || sharedTreeName }}</p><h2>{{ t('people.title') }}</h2><p class="muted">{{ t('people.empty') }}</p><button v-if="!sharedMode" @click="openPerson()"><AppIcon :icon="Plus" />{{ t('actions.addPerson') }}</button></div>
        </aside>
      </div>

      <footer class="statusbar"><span>{{ storageText }}</span><span class="backup-reminder">{{ sharedMode ? t('share.readOnly') : t('app.backupReminder') }}</span></footer>
    </template>

    <div v-if="topMenuOpen" class="fab-backdrop" aria-hidden="true" @click="topMenuOpen = false" />
    <template v-if="!sharedMode && addMenuOpen">
      <div class="fab-backdrop" aria-hidden="true" @click="addMenuOpen = false" />
      <div class="add-menu" role="menu" :aria-label="t('actions.add')">
        <button type="button" role="menuitem" @click="addMenuOpen = false; openPerson()"><AppIcon :icon="Plus" />{{ t('actions.addPerson') }}</button>
        <button type="button" role="menuitem" :disabled="people.length < 2" @click="addMenuOpen = false; openRelationship()"><AppIcon :icon="Plus" />{{ t('actions.addRelationship') }}</button>
        <button type="button" role="menuitem" @click="addMenuOpen = false; openEvent()"><AppIcon :icon="Plus" />{{ t('actions.addEvent') }}</button>
        <button type="button" role="menuitem" @click="addMenuOpen = false; openSource()"><AppIcon :icon="Plus" />{{ t('actions.addSource') }}</button>
        <button type="button" role="menuitem" @click="addMenuOpen = false; openField()"><AppIcon :icon="Plus" />{{ t('actions.addField') }}</button>
      </div>
    </template>

    <div v-if="panel" class="modal-backdrop" @click.self="panel = null">
      <section class="editor-modal" role="dialog" aria-modal="true" :aria-labelledby="`dialog-title-${panel}`">
        <div class="modal-heading"><h2 :id="`dialog-title-${panel}`">{{ panel === 'person' ? (personDraft.id ? t('actions.edit') : t('actions.addPerson')) : panel === 'relationship' ? t('actions.addRelationship') : panel === 'event' ? t('actions.addEvent') : panel === 'source' ? t('actions.addSource') : t('actions.addField') }}</h2><button type="button" :aria-label="t('actions.cancel')" @click="panel = null"><AppIcon :icon="X" /></button></div>

        <form v-if="panel === 'person'" class="editor-form" data-bwignore="true" data-lpignore="true" @submit.prevent="savePersonDraft" @keydown.enter="handleFormEnter">
          <fieldset><legend>{{ t('people.title') }}</legend><div class="form-grid">
            <label><span>{{ t('people.givenName') }} <span class="required-marker" aria-hidden="true">*</span></span><input v-model="personDraft.givenName" :list="autocompleteListId('person', 'givenName')" autocomplete="given-name" data-bwignore="true" data-lpignore="true" required></label>
            <label>{{ t('people.middleName') }}<input v-model="personDraft.middleName" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'middleName')"></label>
            <label>{{ t('people.familyName') }}<input v-model="personDraft.familyName" :list="autocompleteListId('person', 'familyName')" autocomplete="family-name" data-bwignore="true" data-lpignore="true"></label>
            <label>{{ t('people.gender') }}<select v-model="personDraft.gender"><option value="">{{ t('people.notSpecified') }}</option><option v-for="gender in genderOptions" :key="gender" :value="gender">{{ t(`people.gender_${gender}`) }}</option></select></label>
            <label>{{ t('people.status') }}<select v-model="personDraft.livingStatus"><option value="living">{{ t('people.living') }}</option><option value="deceased">{{ t('people.deceased') }}</option><option value="unknown">{{ t('people.unknown') }}</option></select></label>
          </div></fieldset>
          <details><summary>{{ t('people.additionalNames') }}</summary><div class="form-grid">
            <label>{{ t('people.birthName') }}<input v-model="personDraft.birthName" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'birthName')"></label>
            <label>{{ t('people.preferredName') }}<input v-model="personDraft.preferredName" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'preferredName')"></label>
            <label>{{ t('people.aliases') }}<input v-model="personDraft.aliases" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'aliases')"></label>
            <label>{{ t('people.titleField') }}<input v-model="personDraft.title" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'title')"></label>
            <label>{{ t('people.suffix') }}<input v-model="personDraft.suffix" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'suffix')"></label>
            <label>{{ t('people.pronouns') }}<input v-model="personDraft.pronouns" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'pronouns')"></label>
          </div></details>
          <fieldset><legend>{{ t('people.datesAndPlaces') }}</legend><div class="form-grid">
            <label>{{ t('people.birthDate') }}<input v-model="personDraft.birthDate" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'birthDate')" type="text" :placeholder="t('common.dateHint')"></label><label>{{ t('people.birthPlace') }}<input v-model="personDraft.birthPlace" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'birthPlace')"></label>
            <label>{{ t('people.deathDate') }}<input v-model="personDraft.deathDate" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'deathDate')" type="text" :placeholder="t('common.dateHint')"></label><label>{{ t('people.deathPlace') }}<input v-model="personDraft.deathPlace" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'deathPlace')"></label>
            <label>{{ t('people.deathCause') }}<input v-model="personDraft.deathCause" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'deathCause')"></label>
          </div></fieldset>
          <fieldset><legend>{{ t('people.background') }}</legend><div class="form-grid">
            <label>{{ t('people.occupation') }}<input v-model="personDraft.occupation" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'occupation')"></label><label>{{ t('people.nationality') }}<input v-model="personDraft.nationality" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'nationality')"></label>
            <label>{{ t('people.education') }}<input v-model="personDraft.education" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'education')"></label><label>{{ t('people.religion') }}<input v-model="personDraft.religion" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('person', 'religion')"></label>
          </div></fieldset>
          <fieldset><legend>{{ t('people.sourcesAndCitations') }}</legend><label>{{ t('relationships.citations') }}<select v-model="personDraft.sourceIds" multiple size="3"><option v-for="source in sources" :key="source.id" :value="source.id">{{ source.title }}</option></select></label></fieldset>
          <details><summary>{{ t('people.biography') }}, {{ t('people.notes') }}, {{ t('people.tags') }}</summary><label>{{ t('people.biography') }}<textarea v-model="personDraft.biography" data-bwignore="true" data-lpignore="true" rows="3" /></label><label>{{ t('people.notes') }}<textarea v-model="personDraft.notes" data-bwignore="true" data-lpignore="true" rows="3" /></label><div class="tag-field"><span>{{ t('people.tags') }}</span><TagInput v-model="personDraft.tags" :placeholder="t('people.tagPlaceholder')" :remove-label="removeTagLabel" :suggestions="recordAutocompleteValues(people, 'tags')" /></div></details>
          <CustomFieldEditor v-model:values="customValues" :fields="personFields" :records="people" list-id-prefix="person" :title="t('people.customFields')" />
          <datalist v-for="field in personAutocompleteFields" :id="autocompleteListId('person', field)" :key="field"><option v-for="value in recordAutocompleteValues(people, field)" :key="value" :value="value" /></datalist>
          <div class="modal-actions"><button type="button" @click="panel = null">{{ t('actions.cancel') }}</button><button class="primary" type="submit">{{ t('actions.save') }}</button></div>
        </form>

        <form v-else-if="panel === 'relationship'" class="editor-form" data-bwignore="true" data-lpignore="true" @submit.prevent="saveRelationshipDraft" @keydown.enter="handleFormEnter">
          <label><span>{{ t('relationships.source') }} <span class="required-marker" aria-hidden="true">*</span></span><select v-model="relationshipDraft.sourcePersonId" required><option v-for="person in people" :key="person.id" :value="person.id">{{ displayName(person) }}</option></select></label>
          <label><span>{{ t('relationships.target') }} <span class="required-marker" aria-hidden="true">*</span></span><select v-model="relationshipDraft.targetPersonId" required><option v-for="person in people.filter(item => item.id !== relationshipDraft.sourcePersonId)" :key="person.id" :value="person.id">{{ displayName(person) }}</option></select></label>
          <button class="text-button swap-people" type="button" :disabled="!relationshipDraft.sourcePersonId || !relationshipDraft.targetPersonId" @click="swapRelationshipPeople"><AppIcon :icon="ArrowLeftRight" :size="14" />{{ t('relationships.swapPeople') }}</button>
          <label>{{ t('relationships.type') }}<select v-model="relationshipDraft.relationshipType"><option v-for="type in relationshipTypesByFrequency" :key="type" :value="type">{{ t(`relationships.${type}`) }}</option></select></label>
          <label v-if="relationshipDraft.relationshipType === 'custom'"><span>{{ t('relationships.customType') }} <span class="required-marker" aria-hidden="true">*</span></span><input v-model="relationshipDraft.customType" data-bwignore="true" data-lpignore="true" pattern="[a-z][a-z0-9_]*" required></label>
          <div class="form-grid"><label>{{ t('relationships.startDate') }}<input v-model="relationshipDraft.startDate" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('relationship', 'startDate')" type="text" :placeholder="t('common.dateHint')"></label><label>{{ t('relationships.endDate') }}<input v-model="relationshipDraft.endDate" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('relationship', 'endDate')" type="text" :placeholder="t('common.dateHint')"></label></div>
          <label>{{ t('relationships.notes') }}<textarea v-model="relationshipDraft.notes" data-bwignore="true" data-lpignore="true" rows="3" /></label>
          <label>{{ t('relationships.citations') }}<select v-model="relationshipDraft.sourceIds" multiple size="3"><option v-for="source in sources" :key="source.id" :value="source.id">{{ source.title }}</option></select></label>
          <CustomFieldEditor v-model:values="relationshipCustomValues" :fields="relationshipFields" :records="relationships" list-id-prefix="relationship" :title="t('people.customFields')" />
          <datalist v-for="field in relationshipAutocompleteFields" :id="autocompleteListId('relationship', field)" :key="field"><option v-for="value in recordAutocompleteValues(relationships, field)" :key="value" :value="value" /></datalist>
          <div class="modal-actions"><button type="button" @click="panel = null">{{ t('actions.cancel') }}</button><button class="primary" type="submit">{{ t('actions.save') }}</button></div>
        </form>

        <form v-else-if="panel === 'event'" class="editor-form" data-bwignore="true" data-lpignore="true" @submit.prevent="saveEventDraft" @keydown.enter="handleFormEnter">
          <label><span>{{ t('events.titleField') }} <span class="required-marker" aria-hidden="true">*</span></span><input v-model="eventDraft.title" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('event', 'title')" required></label>
          <label>{{ t('events.type') }}<select v-model="eventDraft.type"><option v-for="type in eventTypeLabels" :key="type" :value="type">{{ eventTypeLabel(type) }}</option></select></label>
          <label v-if="eventDraft.type === 'custom'"><span>{{ t('events.customType') }} <span class="required-marker" aria-hidden="true">*</span></span><input v-model="eventDraft.customType" data-bwignore="true" data-lpignore="true" pattern="[a-z][a-z0-9_]*" required></label>
          <div class="form-grid"><label>{{ t('events.date') }}<input v-model="eventDraft.date" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('event', 'date')" type="text" :placeholder="t('common.dateHint')"></label><label>{{ t('events.place') }}<input v-model="eventDraft.place" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('event', 'place')"></label></div>
          <label>{{ t('events.participants') }}<select v-model="eventDraft.personIds" multiple size="5"><option v-for="person in people" :key="person.id" :value="person.id">{{ displayName(person) }}</option></select></label>
          <label>{{ t('events.description') }}<textarea v-model="eventDraft.description" rows="3" /></label>
          <label>{{ t('events.citations') }}<select v-model="eventDraft.sourceIds" multiple size="3"><option v-for="source in sources" :key="source.id" :value="source.id">{{ source.title }}</option></select></label>
          <CustomFieldEditor v-model:values="eventCustomValues" :fields="eventFields" :records="events" list-id-prefix="event" :title="t('people.customFields')" />
          <datalist v-for="field in eventAutocompleteFields" :id="autocompleteListId('event', field)" :key="field"><option v-for="value in recordAutocompleteValues(events, field)" :key="value" :value="value" /></datalist>
          <div class="modal-actions"><button type="button" @click="panel = null">{{ t('actions.cancel') }}</button><button class="primary" type="submit">{{ t('actions.save') }}</button></div>
        </form>

        <form v-else-if="panel === 'source'" class="editor-form" data-bwignore="true" data-lpignore="true" @submit.prevent="saveSourceDraft" @keydown.enter="handleFormEnter">
          <label><span>{{ t('sources.titleField') }} <span class="required-marker" aria-hidden="true">*</span></span><input v-model="sourceDraft.title" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('source', 'title')" required></label><div class="form-grid"><label>{{ t('sources.author') }}<input v-model="sourceDraft.author" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('source', 'author')"></label><label>{{ t('sources.publication') }}<input v-model="sourceDraft.publication" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('source', 'publication')"></label></div>
          <label>{{ t('sources.url') }}<input v-model="sourceDraft.url" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('source', 'url')" type="url"></label><label>{{ t('sources.reference') }}<input v-model="sourceDraft.archiveReference" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('source', 'archiveReference')"></label><label>{{ t('sources.notes') }}<textarea v-model="sourceDraft.notes" data-bwignore="true" data-lpignore="true" rows="3" /></label>
          <datalist v-for="field in sourceAutocompleteFields" :id="autocompleteListId('source', field)" :key="field"><option v-for="value in recordAutocompleteValues(sources, field)" :key="value" :value="value" /></datalist>
          <div class="modal-actions"><button type="button" @click="panel = null">{{ t('actions.cancel') }}</button><button class="primary" type="submit">{{ t('actions.save') }}</button></div>
        </form>

        <form v-else class="editor-form" data-bwignore="true" data-lpignore="true" @submit.prevent="saveFieldDraft" @keydown.enter="handleFormEnter">
          <label><span>{{ t('custom.name') }} <span class="required-marker" aria-hidden="true">*</span></span><input v-model="fieldDraft.name" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('custom-definition', 'name')" required></label><label><span>{{ t('custom.key') }} <span class="required-marker" aria-hidden="true">*</span></span><input v-model="fieldDraft.key" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('custom-definition', 'key')" pattern="[a-z][a-z0-9_]*" required></label>
          <div class="form-grid"><label>{{ t('custom.target') }}<select v-model="fieldDraft.target"><option value="person">{{ t('people.title') }}</option><option value="relationship">{{ t('relationships.title') }}</option><option value="event">{{ t('events.title') }}</option><option value="media">{{ t('media.title') }}</option></select></label>
            <label>{{ t('custom.type') }}<select v-model="fieldDraft.type"><option v-for="type in ['text', 'long_text', 'number', 'date', 'boolean', 'choice', 'multi_choice', 'url']" :key="type" :value="type">{{ t(`custom.${type}`) }}</option></select></label></div>
          <label v-if="fieldDraft.type === 'choice' || fieldDraft.type === 'multi_choice'">{{ t('custom.choices') }}<input v-model="fieldDraft.options" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('custom-definition', 'options')"></label><label>{{ t('custom.description') }}<input v-model="fieldDraft.description" data-bwignore="true" data-lpignore="true" :list="autocompleteListId('custom-definition', 'description')"></label>
          <datalist v-for="field in customDefinitionAutocompleteFields" :id="autocompleteListId('custom-definition', field)" :key="field"><option v-for="value in recordAutocompleteValues(customFields, field)" :key="value" :value="value" /></datalist>
          <label class="required-toggle"><input v-model="fieldDraft.required" type="checkbox">{{ t('custom.required') }}</label>
          <div class="modal-actions"><button type="button" @click="panel = null">{{ t('actions.cancel') }}</button><button class="primary" type="submit">{{ t('actions.save') }}</button></div>
        </form>
        <section v-if="panel === 'field' && customFields.length" class="existing-fields"><h3>{{ t('custom.title') }}</h3><div v-for="field in customFields" :key="field.id" class="record-row"><span>{{ field.name }} <small>({{ field.key }})</small></span><button v-if="!sharedMode" :aria-label="t('actions.edit')" @click="openField(field)"><AppIcon :icon="Pencil" /></button><button v-if="!sharedMode" :aria-label="t('actions.delete')" @click="removeField(field.id)"><AppIcon :icon="Trash2" /></button></div></section>
      </section>
    </div>

    <div v-if="pendingRestore" class="modal-backdrop" @click.self="pendingRestore = null">
      <section class="confirm-modal" role="alertdialog" aria-modal="true"><h2>{{ t('actions.import') }}</h2><p>{{ restoreSummary }}</p><div class="modal-actions"><button @click="pendingRestore = null">{{ t('actions.cancel') }}</button><button class="primary" @click="confirmRestore">{{ t('actions.import') }}</button></div></section>
    </div>

    <div v-if="showShareModal" class="modal-backdrop" @click.self="showShareModal = false">
      <section class="editor-modal share-modal" role="dialog" aria-modal="true" aria-labelledby="dialog-title-share">
        <div class="modal-heading"><h2 id="dialog-title-share">{{ t('share.title') }}</h2><button type="button" :aria-label="t('common.dismiss')" @click="showShareModal = false"><AppIcon :icon="X" /></button></div>
        <p class="muted share-hint">{{ t('share.hint') }}</p>
        <p v-if="shareBusy" class="muted share-busy" role="status">{{ t('share.creating') }}</p>
        <div v-if="shareLink" class="share-link-row">
          <input class="share-link-input" :value="shareLink" readonly :aria-label="t('share.linkLabel')">
          <button type="button" @click="copyShareLink"><AppIcon :icon="Copy" :size="14" />{{ t('share.copy') }}</button>
        </div>
        <div class="share-settings">
          <label>
            <span>{{ t('share.userToken') }}</span>
            <input v-model="shareUserToken" data-bwignore="true" data-lpignore="true" :placeholder="t('share.userTokenPlaceholder')">
          </label>
          <div class="share-settings-actions">
            <button type="button" @click="saveShareSettings">{{ t('share.saveSettings') }}</button>
            <button type="button" :disabled="!shareGuestToken" @click="resetGuestToken">{{ t('share.resetGuestToken') }}</button>
            <span class="muted">{{ shareGuestToken ? t('share.guestTokenSaved') : t('share.noGuestToken') }}</span>
          </div>
        </div>
        <div class="modal-actions"><button class="primary" type="button" :disabled="!activeTreeId || shareBusy" @click="shareActiveTree">{{ t('share.createLink') }}</button></div>
      </section>
    </div>

    <div v-if="lightboxPhoto && mediaUrls[lightboxPhoto.id]" class="photo-viewer" role="dialog" aria-modal="true" :aria-label="t('media.viewerTitle')" @click.self="closePhotoViewer">
      <button ref="photoViewerCloseButton" class="photo-viewer-close" type="button" :aria-label="t('media.closeViewer')" @click="closePhotoViewer"><AppIcon :icon="X" :size="20" /></button>
      <button class="photo-viewer-nav photo-viewer-previous" type="button" :aria-label="t('media.previousPhoto')" :disabled="lightboxPhotoIndex <= 0" @click="movePhotoViewer(-1)"><AppIcon :icon="ChevronLeft" :size="20" /></button>
      <img class="photo-viewer-image" :src="mediaUrls[lightboxPhoto.id]" :alt="lightboxPhoto.caption || lightboxPhoto.filename">
      <button class="photo-viewer-nav photo-viewer-next" type="button" :aria-label="t('media.nextPhoto')" :disabled="lightboxPhotoIndex >= selectedPhotos.length - 1" @click="movePhotoViewer(1)"><AppIcon :icon="ChevronRight" :size="20" /></button>
      <div class="photo-viewer-caption">
        <div><strong>{{ lightboxPhoto.caption || lightboxPhoto.filename }}</strong><small>{{ lightboxPhotoIndex + 1 }} / {{ selectedPhotos.length }}</small></div>
        <button type="button" @click="downloadMedia(lightboxPhoto)">{{ t('media.download') }}</button>
      </div>
    </div>
    <div class="toast-stack">
      <div v-if="errorMessage" class="toast error" role="alert"><AppIcon :icon="CircleAlert" /><span>{{ errorMessage }}</span><button type="button" :aria-label="t('common.dismiss')" @click="errorMessage = ''"><AppIcon :icon="X" :size="14" /></button></div>
      <div v-if="notice" class="toast" role="status"><AppIcon :icon="Info" /><span>{{ notice }}</span><button type="button" :aria-label="t('common.dismiss')" @click="notice = ''"><AppIcon :icon="X" :size="14" /></button></div>
    </div>
  </main>
</template>

<style scoped>
.workspace { display: flex; height: 100vh; height: 100dvh; min-width: 0; min-height: 0; flex-direction: column; overflow: hidden; background: var(--color-bg); color: var(--color-text); }
.topbar, .statusbar { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: 1rem; padding-inline: var(--gutter-desktop); border-bottom: 1px solid var(--color-border); }
.theme-toggle { display: inline-flex; width: 36px; min-width: 36px; height: 36px; padding: 0; align-items: center; justify-content: center; }
.topbar { position: sticky; z-index: var(--z-header); top: 0; min-height: var(--header-height); background: var(--color-overlay-header); backdrop-filter: blur(var(--blur-header)); }
.brand, .rail-heading, .section-heading, .detail-heading, .compact-actions, .modal-heading, .modal-actions { display: flex; align-items: center; gap: .6rem; }
.brand { flex: 1; min-width: 0; gap: .75rem; color: var(--color-text-bright); font-size: var(--font-size-ui); }.brand strong { font-weight: var(--font-weight-medium); }.brand-mark { display: block; width: 32px; height: 32px; object-fit: contain; }
.topbar-tree-name { display: block; overflow: hidden; color: var(--color-text-bright); font-size: var(--font-size-ui); font-weight: var(--font-weight-medium); text-overflow: ellipsis; white-space: nowrap; }
.topbar-controls { display: flex; flex: none; align-items: center; gap: .6rem; }
.topbar-add { display: inline-flex; width: 36px; min-width: 36px; height: 36px; padding: 0; align-items: center; justify-content: center; border-color: var(--color-accent-glow-25); background: var(--color-accent-surface); color: var(--color-accent-bright); }
.topbar-add:hover { background: var(--color-accent-surface-hover); }
.topbar-export { flex: none; font-size: var(--font-size-ui); }
.topbar-search, .topbar-menu-btn { display: inline-flex; width: 36px; min-width: 36px; height: 36px; padding: 0; align-items: center; justify-content: center; }
.top-actions { position: fixed; z-index: 39; top: calc(var(--header-height) + 6px); right: .65rem; display: none; flex-direction: column; align-items: stretch; gap: .5rem; width: min(380px, calc(100vw - 1.3rem)); max-height: calc(100dvh - var(--header-height) - 18px); overflow: auto; padding: .7rem; border: 1px solid var(--color-border-strong); border-radius: var(--radius-lg); background: var(--color-surface); box-shadow: var(--shadow-pop); }
.top-actions.open { display: flex; }
.topbar-tree-block { display: flex; flex-direction: column; gap: .5rem; padding-bottom: .6rem; border-bottom: 1px solid var(--color-border); }
.topbar-tree-actions { display: flex; gap: .5rem; }
.topbar-tree-actions button { flex: 1; }
.topbar-tree-block select, .language-label select { width: 100%; }
.topbar-meta { display: flex; flex-direction: column; gap: .2rem; color: var(--color-text-muted); font-size: var(--font-size-caption); }
.top-actions button { min-height: 36px; font-size: var(--font-size-ui); }
.add-menu { position: fixed; z-index: 39; top: calc(var(--header-height) + 6px); right: .65rem; display: flex; min-width: 220px; flex-direction: column; gap: .15rem; padding: .35rem; border: 1px solid var(--color-border-strong); border-radius: var(--radius-md); background: var(--color-surface-elevated); box-shadow: var(--shadow-pop); }
.add-menu button { display: flex; min-height: 40px; align-items: center; justify-content: flex-start; gap: .55rem; border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--color-text); font-size: var(--font-size-ui); text-align: left; }
.add-menu button:hover { background: var(--color-hover-surface); }
.add-menu button:disabled { color: var(--color-text-dim); cursor: not-allowed; }
.fab-backdrop { position: fixed; z-index: 37; inset: 0; background: oklab(0 0 0 / .4); }
.workspace-grid { display: grid; min-width: 0; min-height: 0; flex: 1; grid-template-columns: 232px minmax(0, 1fr) 320px; overflow: hidden; }.people-rail, .details-panel { min-width: 0; min-height: 0; padding: 1rem; overflow: auto; scrollbar-color: var(--color-border-strong) transparent; scrollbar-width: thin; }.people-rail { border-right: 1px solid var(--color-border); }.details-panel { border-left: 1px solid var(--color-border); background: var(--color-surface); }.search-box { display: block; }.search-box input { width: 100%; border-radius: var(--radius-pill); }.rail-heading { justify-content: space-between; margin: 1rem 0 .6rem; }.rail-heading h2, .section-heading h2 { margin: 0; color: var(--color-text-heading-soft); font-size: var(--font-size-ui); font-weight: var(--font-weight-medium); }.rail-heading span { color: var(--color-text-muted); font-size: var(--font-size-caption); font-variant-numeric: tabular-nums; }
.person-row { display: flex; width: 100%; min-height: 50px; align-items: center; gap: .65rem; margin-bottom: .2rem; padding: .45rem .5rem; border-color: transparent; border-radius: var(--radius-md); background: transparent; text-align: left; }.person-row:hover { background: var(--color-hover-surface); }.person-row.selected { border-color: var(--color-accent-glow-25); background: var(--color-surface); }.avatar { display: grid; width: 34px; height: 34px; flex: none; place-items: center; border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: var(--color-surface-elevated); color: var(--color-accent); font-size: var(--font-size-caption); font-weight: var(--font-weight-medium); }.person-row-copy, .record-copy, .media-copy { display: flex; min-width: 0; flex-direction: column; gap: .15rem; }.person-row-copy strong, .record-row strong, .media-copy strong { overflow: hidden; color: var(--color-text); font-size: var(--font-size-ui); font-weight: var(--font-weight-medium); text-overflow: ellipsis; white-space: nowrap; }.person-row-copy small, .record-row small, .media-copy small { overflow: hidden; color: var(--color-text-muted); font-size: var(--font-size-caption); text-overflow: ellipsis; white-space: nowrap; }
.load-more { width: 100%; margin-top: .5rem; color: var(--color-text-muted); font-size: var(--font-size-ui); }.visualization { display: flex; min-width: 0; min-height: 0; flex-direction: column; }.visualization-header { display: flex; min-height: 52px; align-items: center; justify-content: space-between; gap: .75rem; padding: .45rem .8rem; border-bottom: 1px solid var(--color-border); }.visualization-header > button { font-size: var(--font-size-ui); }.view-tabs { display: flex; gap: .15rem; padding: 3px; border-radius: var(--radius-pill); background: var(--color-toggle-track); box-shadow: var(--color-inset-highlight) 1px 1px 0 0 inset, var(--color-inset-shadow) -1px -1px 0 0 inset; }.view-tabs button { min-height: 32px; padding: .3rem .85rem; border: 0; border-radius: var(--radius-pill); background: transparent; color: var(--color-text-muted); font-size: var(--font-size-ui); }.view-tabs button.active { background: var(--color-surface-elevated); color: var(--color-text-bright); }.view-tabs button:hover { color: var(--color-text-bright); }
.timeline-view { min-height: 0; padding: 1.5rem 2rem; overflow: auto; scrollbar-color: var(--color-border-strong) transparent; scrollbar-width: thin; }.timeline-event { display: grid; min-height: 88px; grid-template-columns: 100px 18px minmax(0, 1fr); gap: .75rem; }.timeline-event time { padding-top: .1rem; color: var(--color-text-muted); font-size: var(--font-size-ui); font-variant-numeric: tabular-nums; }.timeline-dot { position: relative; width: 10px; height: 10px; margin-top: .35rem; border: 2px solid var(--color-accent); border-radius: var(--radius-pill); background: var(--color-bg); }.timeline-dot::after { position: absolute; top: 8px; left: 2px; height: 80px; border-left: 1px solid var(--color-border-strong); content: ""; }.timeline-event:last-child .timeline-dot::after { display: none; }.timeline-event h3 { margin: 0; color: var(--color-text-bright); font-size: var(--font-size-subtitle); font-weight: var(--font-weight-medium); }.timeline-event p { margin: .35rem 0; color: var(--color-text-muted); font-size: var(--font-size-ui); }.text-button { min-height: 28px; margin-right: .45rem; padding: 0; border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--color-accent); font-size: var(--font-size-ui); }.text-button:hover { background: transparent; color: var(--color-accent-bright); text-decoration: underline; }
.detail-heading { align-items: flex-start; justify-content: space-between; gap: .75rem; }.detail-heading h1 { max-width: 100%; margin: .15rem 0 .45rem; color: var(--color-text-bright); font-size: var(--font-size-subtitle-lg); font-weight: var(--font-weight-medium); line-height: var(--line-height-display); letter-spacing: var(--letter-spacing-heading); overflow-wrap: anywhere; }.compact-actions { flex: none; }.compact-actions button, .section-heading button, .record-row > button:not(.record-copy), .media-row > button:not(.media-photo-button), .modal-heading button { display: inline-flex; width: 34px; min-width: 34px; height: 34px; min-height: 34px; align-items: center; justify-content: center; padding: 0; border-radius: 50%; }.eyebrow { margin: .2rem 0; color: var(--color-text-muted); font-size: var(--font-size-caption); }.detail-line, .bio, .notes-block { color: var(--color-text-muted); font-size: var(--font-size-ui); line-height: var(--line-height-body-tight); }.bio { white-space: pre-wrap; }.detail-section { margin-top: .9rem; padding-top: .8rem; border-top: 1px solid var(--color-border); }.section-heading { justify-content: space-between; }.section-heading h2 { margin: .15rem 0; }.record-row { display: flex; min-width: 0; align-items: center; gap: .35rem; padding: .35rem 0; border-top: 1px solid var(--color-border); }.record-copy { flex: 1; overflow: hidden; border-color: transparent; background: transparent; padding: .3rem; text-align: left; }.record-copy:hover { background: var(--color-hover-surface); }.media-item { border-top: 1px solid var(--color-border); margin-top: .8rem; }.media-row { display: flex; min-width: 0; align-items: center; gap: .4rem; padding: .5rem 0; }.media-row img, .media-placeholder { width: 48px; height: 48px; flex: none; border: 1px solid var(--color-border-strong); border-radius: var(--radius-md); background: var(--color-surface-elevated); object-fit: cover; }.media-placeholder { display: grid; place-items: center; color: var(--color-text-muted); }.media-copy { flex: 1; overflow: hidden; }.media-caption { display: block; width: 100%; margin-top: .4rem; font-size: var(--font-size-ui); }.media-custom-fields { margin: 0 .5rem .6rem; }.media-custom-fields summary { padding: .35rem 0; color: var(--color-text-muted); font-size: var(--font-size-caption); cursor: pointer; }.icon-upload { display: inline-flex; width: 34px; height: 34px; align-items: center; justify-content: center; padding: 0; border: 1px solid var(--color-border); border-radius: 50%; background: var(--color-surface); color: var(--color-text); cursor: pointer; }.notes-block { padding-top: .8rem; border-top: 1px solid var(--color-border); white-space: pre-wrap; }.empty-inspector { padding-top: 1rem; }.empty-inspector h2 { margin: .5rem 0; color: var(--color-text-bright); font-size: var(--font-size-subtitle); font-weight: var(--font-weight-medium); }.muted { color: var(--color-text-muted); font-size: var(--font-size-ui); line-height: var(--line-height-body-tight); }.statusbar { min-height: 38px; justify-content: flex-start; padding-block: .35rem; border-top: 1px solid var(--color-border); border-bottom: 0; color: var(--color-text-muted); font-size: var(--font-size-caption); }.backup-reminder { margin-left: auto; color: var(--color-text-dim); }
.empty-state { width: min(480px, calc(100% - 2rem)); margin: auto; padding: 2rem; }.setup-state { border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-surface); }.setup-state h1 { color: var(--color-text-bright); font-size: var(--font-size-display-section-sm); font-weight: var(--font-weight-medium); letter-spacing: var(--letter-spacing-heading); }.tree-create, .editor-form { display: flex; flex-direction: column; gap: .85rem; }.tree-create label, .editor-form label { display: flex; flex-direction: column; gap: .35rem; color: var(--color-text); font-size: var(--font-size-ui); }.tree-create label:has(:required), .editor-form label:has(:required) { position: relative; padding-left: .7rem; }.tree-create label:has(:required)::before, .editor-form label:has(:required)::before { position: absolute; left: 0; color: var(--color-accent); font-weight: var(--font-weight-semibold); content: "*"; }.tree-create input, .tree-create textarea, .editor-form input:not([type="checkbox"]), .editor-form select, .editor-form textarea { width: 100%; }.tag-field { display: flex; flex-direction: column; gap: .35rem; color: var(--color-text); font-size: var(--font-size-ui); }.toast-stack { position: fixed; right: 1rem; bottom: 3rem; z-index: calc(var(--z-header) + 3); display: flex; min-width: 0; flex-direction: column; align-items: flex-end; gap: .5rem; pointer-events: none; }.toast { display: flex; max-width: min(460px, calc(100vw - 2rem)); align-items: center; gap: .75rem; padding: .55rem .55rem .55rem .85rem; border: 1px solid var(--color-border-strong); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-text); font-size: var(--font-size-ui); box-shadow: var(--shadow-pop); pointer-events: auto; animation: toast-in var(--transition-fast); }.toast.error { border-color: var(--color-accent-glow-55); }.toast span { min-width: 0; overflow-wrap: anywhere; }.toast button { width: 28px; min-width: 28px; height: 28px; min-height: 28px; padding: 0; border-radius: 50%; }@keyframes toast-in { from { opacity: 0; transform: translateY(.35rem); } }.modal-backdrop { position: fixed; z-index: calc(var(--z-header) + 1); inset: 0; display: grid; place-items: center; padding: 1rem; background: var(--color-modal-backdrop); backdrop-filter: blur(8px); }.editor-modal, .confirm-modal, .share-modal { width: min(680px, 100%); max-height: min(90vh, 900px); padding: 1.25rem; overflow: auto; border: 1px solid var(--color-border-strong); border-radius: var(--radius-frame); background: var(--color-surface); }.modal-heading { justify-content: space-between; margin-bottom: 1rem; padding-bottom: .7rem; border-bottom: 1px solid var(--color-border); }.modal-heading h2 { margin: 0; color: var(--color-text-bright); font-size: var(--font-size-subtitle); font-weight: var(--font-weight-medium); }.modal-actions { justify-content: flex-end; margin-top: .5rem; padding-top: .5rem; }.editor-form fieldset { padding: .85rem; border: 1px solid var(--color-border); border-radius: var(--radius-md); }.editor-form legend { padding-inline: .35rem; color: var(--color-text-muted); font-size: var(--font-size-ui); }.form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }.editor-form details { padding: .8rem 0; border-top: 1px solid var(--color-border); }.editor-form summary { margin-bottom: .6rem; color: var(--color-text-heading-soft); font-size: var(--font-size-ui); cursor: pointer; }.editor-form details label { margin-bottom: .65rem; }.editor-form label:has(> input[type="checkbox"]) { flex-direction: row; align-items: center; padding: .35rem 0; }.editor-form input[type="checkbox"], .relationship-filters input { width: 16px; min-width: 16px; height: 16px; min-height: 16px; accent-color: var(--color-accent); }.existing-fields { margin-top: 1rem; padding-top: .75rem; border-top: 1px solid var(--color-border); }.existing-fields h3 { color: var(--color-text-heading-soft); font-size: var(--font-size-ui); font-weight: var(--font-weight-medium); }
.share-modal { width: min(560px, 100%); }
.share-hint { margin: 0; }
.share-busy { margin: .75rem 0 0; }
.share-link-row { display: flex; gap: .6rem; margin-top: .75rem; }
.share-link-input { flex: 1; min-width: 0; }
.share-settings { display: flex; flex-direction: column; gap: .75rem; margin-top: .85rem; padding-top: .75rem; border-top: 1px solid var(--color-border); }
.share-settings label { display: flex; flex-direction: column; gap: .35rem; color: var(--color-text); font-size: var(--font-size-ui); }
.share-settings input { width: 100%; }
.share-settings-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; }

/* Mobile viewer shell (FAB, bottom sheet, overlays) — phones only, hidden elsewhere */
.topbar-search, .menu-export, .rail-close, .sheet-grab, .sheet-toggle, .view-toggle-icon { display: none; }
.fab, .fab-cluster, .fab-menu { display: none; }
.detail-tools { display: flex; flex: none; align-items: center; gap: .4rem; }

@media (max-width: 1100px) { .workspace-grid { grid-template-columns: 200px minmax(0, 1fr); }.details-panel { display: grid; grid-column: 1 / -1; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 1rem; border-top: 1px solid var(--color-border); border-left: 0; }.detail-heading { grid-column: 1 / -1; }.detail-section { align-self: start; }.statusbar { flex-wrap: wrap; } }
@media (max-width: 700px) {
  .workspace { --sheet-peek: 76px; }
  .topbar { gap: .4rem; padding-inline: .65rem; }
  .brand strong { display: none; }
  .topbar-controls { gap: .4rem; }
  .topbar-add { display: none; }
  .topbar-search, .topbar-menu-btn, .theme-toggle { display: inline-flex; width: 40px; min-width: 40px; height: 40px; min-height: 40px; align-items: center; justify-content: center; padding: 0; border-radius: var(--radius-pill); color: var(--color-text); }
  .topbar-export { display: none; }
  .menu-export { display: inline-flex; }
  .workspace-grid { display: flex; flex-direction: column; overflow: visible; }
  .people-rail { position: fixed; z-index: 39; inset: 0; display: none; overflow: auto; padding: 1rem; padding-top: calc(var(--header-height) + .75rem); border: 0; background: var(--color-bg); }
  .people-rail.open { display: block; }
  .rail-heading { position: sticky; top: 0; z-index: 1; background: var(--color-bg); }
  .rail-close { display: inline-flex; width: 34px; min-width: 34px; height: 34px; min-height: 34px; flex: none; align-items: center; justify-content: center; padding: 0; border-radius: 50%; }
  .visualization { position: relative; flex: 1; min-height: 0; }
  .visualization-header { gap: .5rem; padding: .45rem .6rem; }
  .visualization-header > button { display: inline-flex; align-items: center; justify-content: center; min-width: 40px; min-height: 36px; padding: 0 .5rem; }
  .view-tabs { flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: none; }
  .view-tabs button { flex: none; padding: .3rem .5rem; font-size: var(--font-size-caption); white-space: nowrap; }
  .view-toggle-icon { display: inline-flex; }
  .view-toggle-label { display: none; }
  .timeline-view { flex: 1; min-height: 0; padding: 1rem var(--gutter-mobile); }
  .timeline-event { grid-template-columns: 76px 14px minmax(0, 1fr); gap: .55rem; }
  .details-panel { position: fixed; z-index: 38; right: 0; bottom: 0; left: 0; display: block; max-height: var(--sheet-peek); overflow: hidden; padding-top: .2rem; padding-bottom: max(.8rem, env(safe-area-inset-bottom)); border-top: 1px solid var(--color-border-strong); border-left: 0; border-radius: var(--radius-lg) var(--radius-lg) 0 0; transition: max-height .25s ease; }
  .details-panel.expanded { max-height: min(72dvh, 640px); overflow: auto; }
  .details-panel.no-selection { display: none; }
  .detail-heading h1 { font-size: var(--font-size-subtitle); }
  .sheet-grab { display: grid; padding: 2px 0 8px; cursor: pointer; place-items: center; }
  .sheet-grab span { width: 36px; height: 4px; border-radius: var(--radius-pill); background: var(--color-border-strong); }
  .sheet-toggle { display: inline-flex; width: 34px; min-width: 34px; height: 34px; min-height: 34px; align-items: center; justify-content: center; padding: 0; border-radius: 50%; }
  .fab-cluster { position: absolute; right: 14px; bottom: calc(var(--sheet-peek) + 14px); z-index: 38; display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
  .fab-cluster.no-sheet { bottom: 14px; }
  .fab-cluster.sheet-up { display: none; }
  .fab { display: grid; place-items: center; width: 52px; min-width: 52px; height: 52px; min-height: 52px; padding: 0; border: 1px solid var(--color-accent-glow-25); border-radius: var(--radius-pill); background: var(--color-accent-surface); color: var(--color-accent-bright); box-shadow: var(--color-inset-highlight) 1px 1px 0 0 inset; }
  .fab:active { transform: scale(var(--scale-active)); }
  .fab-menu { display: flex; min-width: 220px; flex-direction: column; gap: .15rem; padding: .35rem; border: 1px solid var(--color-border-strong); border-radius: var(--radius-md); background: var(--color-surface-elevated); box-shadow: var(--shadow-pop); }
  .fab-menu button { display: flex; min-height: 44px; align-items: center; justify-content: flex-start; gap: .55rem; border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--color-text); font-size: var(--font-size-ui); text-align: left; }
  .fab-menu button:hover { background: var(--color-hover-surface); }
  .fab-menu button:disabled { color: var(--color-text-dim); cursor: not-allowed; }
  .statusbar { display: none; }
  .toast-stack { right: .75rem; bottom: calc(var(--sheet-peek) + .75rem); }
  .form-grid { grid-template-columns: 1fr; }
}
.person-facts { display: grid; gap: .45rem; margin: .75rem 0; }
.person-facts > div { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr); gap: .65rem; }
.person-facts dt { color: var(--color-text-muted); font-size: var(--font-size-caption); }
.person-facts dd { min-width: 0; margin: 0; color: var(--color-text); font-size: var(--font-size-ui); overflow-wrap: anywhere; white-space: pre-wrap; }
.relationship-group { margin-top: .75rem; }
.relationship-group-title { margin: 0 0 .35rem; color: var(--color-text-muted); font-size: var(--font-size-caption); font-weight: var(--font-weight-medium); }
.relationship-group .record-copy { border-radius: var(--radius-sm); }
.tree-create label:has(:required)::before, .tree-create label:has(:required)::after, .editor-form label:has(:required)::before, .editor-form label:has(:required)::after { content: none; }
.tree-create label:has(:required), .editor-form label:has(:required) { padding-left: 0; }
.required-marker { color: var(--color-accent); font-weight: var(--font-weight-semibold); }
.swap-people { display: inline-flex; align-items: center; gap: .35rem; align-self: flex-start; margin-top: -.3rem; }
.file-drop-overlay { position: sticky; z-index: 1; top: 0; display: grid; width: 100%; height: 100%; min-height: 100%; place-items: center; padding: 1rem; border: 2px dashed var(--color-accent); border-radius: var(--radius-lg); background: var(--color-scrim); color: var(--color-on-scrim); font-size: var(--font-size-ui); text-align: center; pointer-events: none; }
.media-photo-button { width: 48px; min-width: 48px; min-height: 0; height: 48px; flex: none; padding: 0; overflow: hidden; border: 0; border-radius: var(--radius-md); background: transparent; line-height: 0; }
.media-photo-button:hover { border-color: var(--color-accent); background: transparent; }
.media-photo-button img { display: block; width: 100%; height: 100%; object-fit: cover; }
.photo-viewer { position: fixed; z-index: calc(var(--z-header) + 2); inset: 0; display: grid; place-items: center; padding: 5rem 4.5rem; background: var(--color-bg); }
.photo-viewer-image { position: absolute; top: 50%; left: 50%; display: block; max-width: calc(100vw - 9rem); max-height: calc(100dvh - 10rem); transform: translate(-50%, -50%); object-fit: contain; }
.photo-viewer-close, .photo-viewer-nav { position: absolute; display: grid; width: 44px; min-width: 44px; height: 44px; min-height: 44px; place-items: center; padding: 0; border-radius: var(--radius-pill); background: var(--color-surface); color: var(--color-text-bright); font-size: 24px; line-height: 1; }
.photo-viewer-close { top: 1.25rem; right: 1.25rem; }
.photo-viewer-nav { top: 50%; transform: translateY(-50%); }
.photo-viewer-nav:active { transform: translateY(-50%) scale(var(--scale-active)); }
.photo-viewer-previous { left: 1.25rem; }
.photo-viewer-next { right: 1.25rem; }
.photo-viewer-caption { position: absolute; right: 50%; bottom: 1.25rem; display: flex; width: min(640px, calc(100% - 2rem)); align-items: center; justify-content: space-between; gap: 1rem; padding: .65rem .8rem .65rem 1rem; transform: translateX(50%); border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-surface); }
.photo-viewer-caption > div { display: flex; min-width: 0; flex-direction: column; gap: .15rem; }
.photo-viewer-caption strong { overflow: hidden; color: var(--color-text-bright); font-size: var(--font-size-ui); font-weight: var(--font-weight-medium); text-overflow: ellipsis; white-space: nowrap; }
.photo-viewer-caption small { color: var(--color-text-muted); font-size: var(--font-size-caption); }
@media (max-width: 700px) { .photo-viewer { padding: 4.5rem 3.5rem; }.photo-viewer-image { max-width: calc(100vw - 7rem); max-height: calc(100dvh - 9rem); }.photo-viewer-close { top: .75rem; right: .75rem; }.photo-viewer-previous { left: .5rem; }.photo-viewer-next { right: .5rem; }.photo-viewer-caption { bottom: .75rem; } }
</style>
