import type { Person, Relationship } from '../domain/family'

const parentRelationshipTypes = new Set(['biological_parent', 'adoptive_parent', 'foster_parent', 'step_parent'])
const siblingRelationshipTypes = new Set(['sibling', 'half_sibling', 'step_sibling'])

export type RelationshipSection = 'parents' | 'children' | 'siblings' | 'other'

type RelationshipEndpoints = Pick<Relationship, 'relationshipType' | 'sourcePersonId' | 'targetPersonId'>

function genderedRole(gender: Person['gender'], feminine: string, masculine: string, neutral: string): string {
  return gender === 'female' ? feminine : gender === 'male' ? masculine : neutral
}

export function relationshipSection(relationship: RelationshipEndpoints, selectedPersonId: string): RelationshipSection {
  if (parentRelationshipTypes.has(relationship.relationshipType)) {
    return relationship.sourcePersonId === selectedPersonId ? 'children' : 'parents'
  }
  if (siblingRelationshipTypes.has(relationship.relationshipType)) return 'siblings'
  return 'other'
}

export function relationshipDisplayKey(
  relationship: RelationshipEndpoints, selectedPersonId: string, relatedPersonGender?: Person['gender']
): string | undefined {
  if (parentRelationshipTypes.has(relationship.relationshipType)) {
    const relatedRole = relationship.sourcePersonId === selectedPersonId
      ? genderedRole(relatedPersonGender, 'daughter', 'son', 'child')
      : genderedRole(relatedPersonGender, 'mother', 'father', 'parent')
    return `${relationship.relationshipType}_${relatedRole}`
  }

  if (siblingRelationshipTypes.has(relationship.relationshipType)) {
    const relatedRole = genderedRole(relatedPersonGender, 'sister', 'brother', 'sibling')
    return `${relationship.relationshipType}_${relatedRole}`
  }

  if (relationship.relationshipType === 'spouse') {
    const relatedRole = genderedRole(relatedPersonGender, 'wife', 'husband', 'spouse')
    return relatedRole === 'spouse' ? undefined : `spouse_${relatedRole}`
  }

  if (relationship.relationshipType === 'godparent') {
    if (relationship.targetPersonId === selectedPersonId) {
      return `godparent_${genderedRole(relatedPersonGender, 'godmother', 'godfather', 'godparent')}`
    }
    return 'godparent_godchild'
  }

  return undefined
}
