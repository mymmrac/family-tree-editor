import type { GenealogicalDate } from '../domain/family'

function isValidDate(year: number, month: number, day: number): boolean {
  if (year < 1 || month < 1 || month > 12) return false
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return day >= 1 && day <= (daysInMonth[month - 1] || 0)
}

function formatFullDate(value: string): string {
  const date = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!date) return value
  return `${date[3]}-${date[2]}-${date[1]}`
}

export function formatGenealogicalDate(date?: GenealogicalDate): string {
  if (!date) return ''
  return formatFullDate(typeof date === 'string' ? date : date.display)
}

export function dateToDraft(date?: GenealogicalDate): string {
  return formatGenealogicalDate(date)
}

export function dateFromDraft(expression: string): GenealogicalDate | undefined {
  const value = expression.trim()
  if (!value) return undefined

  const dayMonthYear = value.match(/^(\d{2})-(\d{2})-(\d{4})$/)
  if (dayMonthYear) {
    const day = Number(dayMonthYear[1])
    const month = Number(dayMonthYear[2])
    const year = Number(dayMonthYear[3])
    if (isValidDate(year, month, day)) return `${dayMonthYear[3]}-${dayMonthYear[2]}-${dayMonthYear[1]}`
    return { display: value, precision: 'unknown', approximate: false }
  }

  const isoDate = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (isoDate && isValidDate(Number(isoDate[1]), Number(isoDate[2]), Number(isoDate[3]))) return value

  const year = value.match(/^(~)?(\d{4})$/)
  if (year) return { display: value, precision: 'year', year: Number(year[2]), approximate: Boolean(year[1]) }

  const month = value.match(/^(\d{4})-(\d{2})$/)
  if (month) return { display: value, precision: 'month', year: Number(month[1]), month: Number(month[2]), approximate: false }

  const range = value.match(/^(\d{4})\s*[-–]\s*(\d{4})$/)
  if (range) return { display: value, precision: 'range', earliest: `${range[1]}-01-01`, latest: `${range[2]}-12-31`, approximate: false }

  return { display: value, precision: 'unknown', approximate: false }
}
