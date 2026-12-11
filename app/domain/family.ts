import { z } from 'zod'

const idSchema = z.uuid()
const timestampSchema = z.iso.datetime()

export const relationshipTypes = [
  'biological_parent',
  'adoptive_parent',
  'foster_parent',
  'step_parent',
  'guardian',
  'godparent',
  'sibling',
  'half_sibling',
  'step_sibling',
  'spouse',
  'former_spouse',
  'partner',
  'custom'
] as const

// Graph filters start minimal: only these relationship types are drawn until
// the user enables more through the visualization filters.
export const defaultHiddenRelationshipTypes: string[] = relationshipTypes
  .filter(type => type !== 'biological_parent' && type !== 'spouse' && type !== 'former_spouse' && type !== 'partner')

export const genderValues = ['female', 'male', 'other'] as const

const structuredDateSchema = z.strictObject({
  display: z.string().min(1),
  precision: z.enum(['year', 'month', 'day', 'range', 'unknown']),
  year: z.number().int().optional(),
  month: z.number().int().min(1).max(12).optional(),
  day: z.number().int().min(1).max(31).optional(),
  earliest: z.iso.date().optional(),
  latest: z.iso.date().optional(),
  approximate: z.boolean().default(false)
})

export const genealogicalDateSchema = z.union([z.iso.date(), structuredDateSchema])
export type GenealogicalDate = z.infer<typeof genealogicalDateSchema>

const recordMetadataSchema = z.strictObject({
  createdAt: timestampSchema,
  updatedAt: timestampSchema
})

export const familyTreeSchema = z.strictObject({
  id: idSchema,
  name: z.string().trim().min(1),
  description: z.string().optional(),
  ...recordMetadataSchema.shape
})

export const personSchema = z.strictObject({
  id: idSchema,
  treeId: idSchema,
  givenName: z.string().default(''),
  middleName: z.string().optional(),
  familyName: z.string().optional(),
  birthName: z.string().optional(),
  preferredName: z.string().optional(),
  aliases: z.array(z.string()).default([]),
  title: z.string().optional(),
  suffix: z.string().optional(),
  gender: z.enum(genderValues).optional(),
  pronouns: z.string().optional(),
  biography: z.string().optional(),
  birthDate: genealogicalDateSchema.optional(),
  birthPlace: z.string().optional(),
  deathDate: genealogicalDateSchema.optional(),
  deathPlace: z.string().optional(),
  livingStatus: z.enum(['living', 'deceased', 'unknown']).default('unknown'),
  occupation: z.string().optional(),
  education: z.string().optional(),
  nationality: z.string().optional(),
  religion: z.string().optional(),
  deathCause: z.string().optional(),
  languages: z.array(z.string()).default([]),
  sourceIds: z.array(idSchema).default([]),
  notes: z.string().optional(),
  tags: z.array(z.string()).default([]),
  customFields: z.record(z.string(), z.unknown()).default({}),
  ...recordMetadataSchema.shape
})

export const relationshipSchema = z.strictObject({
  id: idSchema,
  treeId: idSchema,
  relationshipType: z.string().trim().min(1),
  sourcePersonId: idSchema,
  targetPersonId: idSchema,
  origin: z.enum(['manual', 'automatic']).optional(),
  startDate: genealogicalDateSchema.optional(),
  endDate: genealogicalDateSchema.optional(),
  notes: z.string().optional(),
  sourceIds: z.array(idSchema).default([]),
  customFields: z.record(z.string(), z.unknown()).default({}),
  ...recordMetadataSchema.shape
}).superRefine((relationship, context) => {
  if (relationship.sourcePersonId === relationship.targetPersonId) {
    context.addIssue({ code: 'custom', message: 'A relationship cannot connect a person to themselves', path: ['targetPersonId'] })
  }
})

export const relationshipInferenceSuppressionSchema = z.strictObject({
  id: z.string().min(1),
  treeId: idSchema,
  relationshipType: z.string().trim().min(1),
  sourcePersonId: idSchema,
  targetPersonId: idSchema
})

export const familyEventSchema = z.strictObject({
  id: idSchema,
  treeId: idSchema,
  type: z.string().trim().min(1),
  title: z.string().trim().min(1),
  date: genealogicalDateSchema.optional(),
  place: z.string().optional(),
  description: z.string().optional(),
  participants: z.array(z.strictObject({ personId: idSchema, role: z.string().optional() })).default([]),
  sourceIds: z.array(idSchema).default([]),
  customFields: z.record(z.string(), z.unknown()).default({}),
  ...recordMetadataSchema.shape
})

export const sourceSchema = z.strictObject({
  id: idSchema,
  treeId: idSchema,
  title: z.string().trim().min(1),
  author: z.string().optional(),
  publication: z.string().optional(),
  url: z.url().optional().or(z.literal('')),
  archiveReference: z.string().optional(),
  notes: z.string().optional(),
  ...recordMetadataSchema.shape
})

export const mediaSchema = z.strictObject({
  id: idSchema,
  treeId: idSchema,
  personIds: z.array(idSchema).default([]),
  eventIds: z.array(idSchema).default([]),
  relationshipIds: z.array(idSchema).default([]),
  sourceIds: z.array(idSchema).default([]),
  kind: z.enum(['photo', 'document', 'audio', 'video', 'other']),
  filename: z.string().min(1),
  mimeType: z.string(),
  size: z.number().int().nonnegative(),
  caption: z.string().optional(),
  description: z.string().optional(),
  customFields: z.record(z.string(), z.unknown()).default({}),
  // Legacy flag from the removed "primary photo" feature; kept so existing
  // database rows and backups still pass this strict schema.
  isPrimary: z.boolean().default(false),
  createdAt: timestampSchema
})

export const customFieldDefinitionSchema = z.strictObject({
  id: idSchema,
  treeId: idSchema,
  name: z.string().trim().min(1),
  key: z.string().regex(/^[a-z][a-z0-9_]*$/),
  target: z.enum(['person', 'relationship', 'event', 'media']),
  type: z.enum(['text', 'long_text', 'number', 'date', 'boolean', 'choice', 'multi_choice', 'url']),
  options: z.array(z.string()).default([]),
  required: z.boolean().default(false),
  description: z.string().optional(),
  ...recordMetadataSchema.shape
})

export const visualizerPreferenceSchema = z.strictObject({
  id: z.string(),
  treeId: idSchema,
  visualizer: z.string(),
  data: z.record(z.string(), z.unknown())
})

export type FamilyTree = z.infer<typeof familyTreeSchema>
export type Person = z.infer<typeof personSchema>
export type Relationship = z.infer<typeof relationshipSchema>
export type RelationshipInferenceSuppression = z.infer<typeof relationshipInferenceSuppressionSchema>
export type FamilyEvent = z.infer<typeof familyEventSchema>
export type Source = z.infer<typeof sourceSchema>
export type Media = z.infer<typeof mediaSchema>
export type CustomFieldDefinition = z.infer<typeof customFieldDefinitionSchema>
export type VisualizerPreference = z.infer<typeof visualizerPreferenceSchema>
