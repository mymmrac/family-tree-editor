import { beforeEach, describe, expect, it } from 'vitest'
import { familyTreeDatabase } from '../app/persistence/family-database'
import { deleteRelationship, listRelationships, saveFamilyTree, savePerson, saveRelationship } from '../app/persistence/family-repository'

const treeId = '00000000-0000-4000-8000-000000000001'
const people = {
  parent: '00000000-0000-4000-8000-000000000002',
  spouse: '00000000-0000-4000-8000-000000000003',
  child: '00000000-0000-4000-8000-000000000004',
  otherChild: '00000000-0000-4000-8000-000000000005',
  adoptiveParent: '00000000-0000-4000-8000-000000000006',
  adoptiveChild: '00000000-0000-4000-8000-000000000007',
  otherAdoptiveChild: '00000000-0000-4000-8000-000000000008',
  fosterParent: '00000000-0000-4000-8000-000000000009',
  fosterChild: '00000000-0000-4000-8000-000000000010',
  otherFosterChild: '00000000-0000-4000-8000-000000000011',
  stepParent: '00000000-0000-4000-8000-000000000012',
  stepChild: '00000000-0000-4000-8000-000000000013',
  otherStepChild: '00000000-0000-4000-8000-000000000014',
  guardian: '00000000-0000-4000-8000-000000000015',
  ward: '00000000-0000-4000-8000-000000000016',
  partner: '00000000-0000-4000-8000-000000000017',
  formerSpouse: '00000000-0000-4000-8000-000000000018',
  sibling: '00000000-0000-4000-8000-000000000019',
  halfSibling: '00000000-0000-4000-8000-000000000020'
}

function metadata() {
  const now = new Date().toISOString()
  return { createdAt: now, updatedAt: now }
}

async function seedFamily(): Promise<void> {
  await saveFamilyTree({ id: treeId, name: 'Test family', ...metadata() })
  for (const [givenName, id] of Object.entries(people)) {
    await savePerson({ id, treeId, givenName, ...metadata() })
  }
}

function relationship(relationshipType: string, sourcePersonId: string, targetPersonId: string) {
  return {
    id: crypto.randomUUID(), treeId, relationshipType, sourcePersonId, targetPersonId, ...metadata()
  }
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

describe('automatic relationship creation', () => {
  it('infers a biological parent when the known biological parent has a spouse', async () => {
    await seedFamily()
    await saveRelationship(relationship('biological_parent', people.parent, people.child))

    await saveRelationship(relationship('spouse', people.parent, people.spouse))

    expect(await listRelationships(treeId)).toEqual(expect.arrayContaining([
      expect.objectContaining({
        relationshipType: 'biological_parent',
        sourcePersonId: people.spouse,
        targetPersonId: people.child,
        origin: 'automatic'
      })
    ]))
  })

  it('infers the spouse parent regardless of which relationship is added last', async () => {
    await seedFamily()
    await saveRelationship(relationship('spouse', people.parent, people.spouse))

    await saveRelationship(relationship('biological_parent', people.parent, people.child))
    await saveRelationship(relationship('biological_parent', people.spouse, people.otherChild))

    expect(await listRelationships(treeId)).toEqual(expect.arrayContaining([
      expect.objectContaining({ relationshipType: 'biological_parent', sourcePersonId: people.spouse, targetPersonId: people.child }),
      expect.objectContaining({ relationshipType: 'biological_parent', sourcePersonId: people.parent, targetPersonId: people.otherChild })
    ]))
  })

  it('processes inferred relationships against the remaining rules', async () => {
    await seedFamily()
    await saveRelationship(relationship('spouse', people.parent, people.spouse))
    await saveRelationship(relationship('biological_parent', people.parent, people.child))

    await saveRelationship(relationship('biological_parent', people.spouse, people.otherChild))

    expect(await listRelationships(treeId)).toEqual(expect.arrayContaining([
      expect.objectContaining({ relationshipType: 'biological_parent', sourcePersonId: people.spouse, targetPersonId: people.child }),
      expect.objectContaining({ relationshipType: 'sibling', sourcePersonId: people.child, targetPersonId: people.otherChild })
    ]))
  })

  it('keeps inferred parent relationships when spouses become former spouses', async () => {
    await seedFamily()
    const spouseRelationship = await saveRelationship(relationship('spouse', people.parent, people.spouse))
    await saveRelationship(relationship('biological_parent', people.parent, people.child))

    await saveRelationship({ ...spouseRelationship, relationshipType: 'former_spouse', updatedAt: new Date().toISOString() })

    expect(await listRelationships(treeId)).toEqual(expect.arrayContaining([
      expect.objectContaining({ relationshipType: 'biological_parent', sourcePersonId: people.spouse, targetPersonId: people.child })
    ]))
  })

  it('infers siblings for biological, adoptive, and foster parents and step-siblings for step-parents', async () => {
    await seedFamily()
    await saveRelationship(relationship('biological_parent', people.parent, people.sibling))
    await saveRelationship(relationship('biological_parent', people.parent, people.halfSibling))
    await saveRelationship(relationship('adoptive_parent', people.parent, people.sibling))
    await saveRelationship(relationship('adoptive_parent', people.parent, people.halfSibling))
    await saveRelationship(relationship('adoptive_parent', people.adoptiveParent, people.adoptiveChild))
    await saveRelationship(relationship('adoptive_parent', people.adoptiveParent, people.otherAdoptiveChild))
    await saveRelationship(relationship('foster_parent', people.fosterParent, people.fosterChild))
    await saveRelationship(relationship('foster_parent', people.fosterParent, people.otherFosterChild))
    await saveRelationship(relationship('step_parent', people.stepParent, people.stepChild))
    await saveRelationship(relationship('step_parent', people.stepParent, people.otherStepChild))

    const relationships = await listRelationships(treeId)
    expect(relationships.filter(item => item.relationshipType === 'sibling' &&
      item.sourcePersonId === people.sibling && item.targetPersonId === people.halfSibling)).toHaveLength(1)
    expect(relationships).toEqual(expect.arrayContaining([
      expect.objectContaining({ relationshipType: 'sibling', sourcePersonId: people.adoptiveChild, targetPersonId: people.otherAdoptiveChild }),
      expect.objectContaining({ relationshipType: 'sibling', sourcePersonId: people.fosterChild, targetPersonId: people.otherFosterChild }),
      expect.objectContaining({ relationshipType: 'step_sibling', sourcePersonId: people.stepChild, targetPersonId: people.otherStepChild })
    ]))
  })

  it('does not infer from partners, former spouses, or guardians, or overwrite an existing relationship', async () => {
    await seedFamily()
    await saveRelationship(relationship('partner', people.parent, people.partner))
    await saveRelationship(relationship('former_spouse', people.parent, people.formerSpouse))
    await saveRelationship(relationship('biological_parent', people.parent, people.child))
    await saveRelationship(relationship('guardian', people.guardian, people.ward))
    await saveRelationship(relationship('guardian', people.guardian, people.otherChild))
    await saveRelationship(relationship('half_sibling', people.sibling, people.halfSibling))
    await saveRelationship(relationship('biological_parent', people.parent, people.sibling))
    await saveRelationship(relationship('biological_parent', people.parent, people.halfSibling))

    const relationships = await listRelationships(treeId)
    expect(relationships.some(item => item.relationshipType === 'biological_parent' && item.sourcePersonId === people.partner)).toBe(false)
    expect(relationships.some(item => item.relationshipType === 'biological_parent' && item.sourcePersonId === people.formerSpouse)).toBe(false)
    expect(relationships.some(item => item.relationshipType === 'sibling' && item.sourcePersonId === people.ward)).toBe(false)
    expect(relationships.filter(item => item.relationshipType === 'sibling' &&
      item.sourcePersonId === people.sibling && item.targetPersonId === people.halfSibling)).toHaveLength(0)
  })

  it('does not recreate a deleted inferred relationship and treats an edited one as manual', async () => {
    await seedFamily()
    const parentRelationship = await saveRelationship(relationship('biological_parent', people.parent, people.child))
    await saveRelationship(relationship('spouse', people.parent, people.spouse))
    const inferredParent = (await listRelationships(treeId)).find(item =>
      item.origin === 'automatic' && item.relationshipType === 'biological_parent' && item.sourcePersonId === people.spouse
    )!

    await deleteRelationship(treeId, inferredParent.id)
    await saveRelationship(parentRelationship)
    expect(await listRelationships(treeId)).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ relationshipType: 'biological_parent', sourcePersonId: people.spouse, targetPersonId: people.child })
    ]))

    await saveRelationship(relationship('biological_parent', people.parent, people.sibling))
    await saveRelationship(relationship('biological_parent', people.parent, people.halfSibling))
    const inferredSibling = (await listRelationships(treeId)).find(item =>
      item.origin === 'automatic' && item.relationshipType === 'sibling' &&
      item.sourcePersonId === people.sibling && item.targetPersonId === people.halfSibling
    )!
    const updatedSibling = await saveRelationship({ ...inferredSibling, relationshipType: 'half_sibling', updatedAt: new Date().toISOString() })

    expect(updatedSibling.origin).toBe('manual')
    await saveRelationship(parentRelationship)
    expect(await listRelationships(treeId)).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ relationshipType: 'sibling', sourcePersonId: people.sibling, targetPersonId: people.halfSibling })
    ]))
  })
})