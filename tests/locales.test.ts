import { describe, expect, it } from 'vitest'
import en from '../app/locales/en'
import uk from '../app/locales/uk'

function messageKeys(messages: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(messages).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return typeof value === 'object' && value !== null
      ? messageKeys(value as Record<string, unknown>, path)
      : [path]
  })
}

function placeholders(message: string): string[] {
  return [...message.matchAll(/\{([^}]+)\}/g)].map(match => match[1]).sort()
}

describe('locale messages', () => {
  it('keeps English and Ukrainian keys and interpolation placeholders in sync', () => {
    const englishKeys = messageKeys(en).sort()
    const ukrainianKeys = messageKeys(uk).sort()
    expect(ukrainianKeys).toEqual(englishKeys)

    for (const key of englishKeys) {
      const read = (messages: Record<string, unknown>): string => key.split('.').reduce((value, part) => (value as Record<string, unknown>)[part], messages) as string
      expect(placeholders(read(uk))).toEqual(placeholders(read(en)))
    }
  })

  it('does not append "для" to Ukrainian relationship labels', () => {
    const relationshipLabels = Object.values(uk.relationships)
    expect(relationshipLabels.filter(label => label.endsWith(' для'))).toEqual([])
  })
})