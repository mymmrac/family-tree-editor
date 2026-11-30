import { describe, expect, it } from 'vitest'
import { autocompleteValues, uniqueAutocompleteValues } from '../app/presentation/autocomplete'

describe('autocomplete values', () => {
  it('returns unique non-empty values from the same record field', () => {
    const records = [
      { birthPlace: 'Kyiv', deathPlace: 'Lviv' },
      { birthPlace: ' Kyiv ', deathPlace: 'Odesa' },
      { birthPlace: 'Lviv', deathPlace: 'Kyiv' }
    ]

    expect(autocompleteValues(records, 'birthPlace')).toEqual(['Kyiv', 'Lviv'])
  })

  it('flattens arrays and extracts display values from structured dates', () => {
    expect(uniqueAutocompleteValues([['Ada', 'Augusta'], { display: '~1815' }, 'Ada', '  ']))
      .toEqual(['Ada', 'Augusta', '~1815'])
  })
})