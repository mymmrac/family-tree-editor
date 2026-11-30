import { describe, expect, it } from 'vitest'
import { sortRelationshipTypesByFrequency } from '../app/presentation/relationship-type-order'

describe('relationship type ordering', () => {
  it('sorts types from most-used to least-used while preserving ties and the input', () => {
    const types = ['biological_parent', 'spouse', 'sibling', 'custom']
    const relationships = [
      { relationshipType: 'sibling' },
      { relationshipType: 'spouse' },
      { relationshipType: 'sibling' },
      { relationshipType: 'spouse' },
      { relationshipType: 'sibling' },
      { relationshipType: 'unknown' }
    ]

    expect(sortRelationshipTypesByFrequency(types, relationships)).toEqual([
      'sibling', 'spouse', 'biological_parent', 'custom'
    ])
    expect(types).toEqual(['biological_parent', 'spouse', 'sibling', 'custom'])
  })
})