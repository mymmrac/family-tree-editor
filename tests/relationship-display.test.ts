import { describe, expect, it } from 'vitest'
import type { Person, Relationship } from '../app/domain/family'
import { relationshipDisplayKey, relationshipSection } from '../app/presentation/relationship-display'

type RelationshipEndpoints = Pick<Relationship, 'relationshipType' | 'sourcePersonId' | 'targetPersonId'>

function relationship(relationshipType: string, sourcePersonId = 'parent', targetPersonId = 'child'): RelationshipEndpoints {
  return { relationshipType, sourcePersonId, targetPersonId }
}

describe('relationship display', () => {
  it('groups directed parent relationships from the selected person’s perspective', () => {
    expect(relationshipSection(relationship('biological_parent'), 'child')).toBe('parents')
    expect(relationshipSection(relationship('adoptive_parent'), 'parent')).toBe('children')
  })

  it('groups sibling relationships separately from other relationships', () => {
    expect(relationshipSection(relationship('half_sibling'), 'child')).toBe('siblings')
    expect(relationshipSection(relationship('spouse'), 'child')).toBe('other')
  })

  it.each([
    ['biological_parent', 'child', 'female', 'biological_parent_mother'],
    ['biological_parent', 'child', 'male', 'biological_parent_father'],
    ['adoptive_parent', 'parent', 'female', 'adoptive_parent_daughter'],
    ['foster_parent', 'parent', 'male', 'foster_parent_son'],
    ['step_parent', 'child', undefined, 'step_parent_parent'],
    ['step_parent', 'parent', 'other', 'step_parent_child']
  ])('uses the role and gender for %s relationships', (type, selectedId, gender, labelKey) => {
    expect(relationshipDisplayKey(relationship(type), selectedId, gender as Person['gender'])).toBe(labelKey)
  })

  it.each([
    ['sibling', 'female', 'sibling_sister'],
    ['sibling', 'male', 'sibling_brother'],
    ['half_sibling', 'female', 'half_sibling_sister'],
    ['step_sibling', 'male', 'step_sibling_brother'],
    ['sibling', undefined, 'sibling_sibling'],
    ['half_sibling', 'other', 'half_sibling_sibling']
  ])('uses a gendered sibling label when available', (type, gender, labelKey) => {
    expect(relationshipDisplayKey(relationship(type), 'child', gender as Person['gender'])).toBe(labelKey)
  })

  it.each([
    ['female', 'spouse_wife'],
    ['male', 'spouse_husband'],
    [undefined, undefined],
    ['other', undefined]
  ])('uses a gendered spouse label when available', (gender, labelKey) => {
    expect(relationshipDisplayKey(relationship('spouse'), 'child', gender as Person['gender'])).toBe(labelKey)
  })
})