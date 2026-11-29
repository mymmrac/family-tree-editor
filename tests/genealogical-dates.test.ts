import { describe, expect, it } from 'vitest'
import { dateFromDraft, dateToDraft, formatGenealogicalDate } from '../app/presentation/genealogical-dates'

describe('genealogical date formatting', () => {
  it('accepts and stores full dates as ISO while presenting DD-MM-YYYY', () => {
    expect(dateFromDraft('05-02-1980')).toBe('1980-02-05')
    expect(dateFromDraft('1980-02-05')).toBe('1980-02-05')
    expect(dateToDraft('1980-02-05')).toBe('05-02-1980')
    expect(formatGenealogicalDate('1980-02-05')).toBe('05-02-1980')
  })

  it('preserves partial and uncertain expressions and keeps invalid full dates unstructured', () => {
    expect(dateFromDraft('~1980')).toMatchObject({ precision: 'year', approximate: true })
    expect(dateFromDraft('1980-02')).toMatchObject({ precision: 'month', year: 1980, month: 2 })
    expect(dateFromDraft('31-02-1980')).toMatchObject({ display: '31-02-1980', precision: 'unknown' })
    expect(dateToDraft({ display: 'about 1980', precision: 'unknown', approximate: false })).toBe('about 1980')
  })
})
