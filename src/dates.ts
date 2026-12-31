/**
 * Dates are kept as 2026-12-31 and times as 14:30, always as the clock on the
 * wall in Malaysia. They sort as text, and the device's own time zone never
 * comes into it.
 */

const inMalaysia = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kuala_Lumpur',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** The date and time in Malaysia at a moment. */
export function malaysianTime(moment: Date): { date: string; time: string } {
  const parts = Object.fromEntries(inMalaysia.formatToParts(moment).map(({ type, value }) => [type, value]))
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` }
}

export type DateAndTime = ReturnType<typeof malaysianTime>

/** A date and time as 2026-12-31 14:30, that many `minutes` later. These sort as text too. */
export function momentOf({ date, time }: DateAndTime, minutes = 0): string {
  // Reckoned as if in UTC, because clocks in Malaysia are never put forward or back.
  const moment = new Date(`${date}T${time}:00Z`)
  moment.setUTCMinutes(moment.getUTCMinutes() + minutes)
  return moment.toISOString().slice(0, 16).replace('T', ' ')
}

/** The month a date is in, as 2026-12. */
export const monthOf = (date: string) => date.slice(0, 7)

/** Whether this is a real date of this century, so that a year typed halfway is not taken for one. */
export function isDate(text: string): boolean {
  if (!/^20\d\d-\d\d-\d\d$/.test(text)) return false
  const midnight = new Date(`${text}T00:00:00Z`)
  // 30 February would otherwise turn into a day in March.
  return !Number.isNaN(midnight.getTime()) && midnight.toISOString().startsWith(text)
}

/** Whether this is a month of this century, as 2026-12. */
export const isMonth = (text: string) => /^20\d\d-(0[1-9]|1[0-2])$/.test(text)

/** The month that many `months` after this one, or before it when negative. */
export const monthAfter = (month: string, months: number) => shift(`${month}-01`, months, 0).slice(0, 7)

/** Every date in a month, in order. */
export function datesIn(month: string): string[] {
  const last = Number(shift(`${month}-01`, 1, -1).slice(8))
  return Array.from({ length: last }, (_, day) => `${month}-${String(day + 1).padStart(2, '0')}`)
}

function shift(date: string, months: number, days: number) {
  const [year = 0, month = 0, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1 + months, day! + days)).toISOString().slice(0, 10)
}

export const isTime = (text: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text)

/** 2026-12-31 as 31/12/2026. */
export const showDate = (date: string) => date.split('-').reverse().join('/')

/** 14:30 as 2:30 petang. */
export function showTime(time: string): string {
  const [hour = 0, minute] = time.split(':').map(Number)
  const part = hour < 12 ? 'pagi' : hour < 14 ? 'tengah hari' : hour < 19 ? 'petang' : 'malam'
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${part}`
}

const inWords = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('ms', { ...options, timeZone: 'UTC' })
const monthInWords = inWords({ month: 'long' })
const weekdayInWords = inWords({ weekday: 'long' })
const monthAndYearInWords = inWords({ month: 'long', year: 'numeric' })

/** 2026-12 as Disember 2026. */
export const showMonth = (month: string) => monthAndYearInWords.format(new Date(`${month}-01T00:00:00Z`))

/** Isnin first, short enough for the heading of a column. 1 January 2024 was one. */
export const WEEKDAYS = datesIn('2024-01')
  .slice(0, 7)
  .map((date) => inWords({ weekday: 'short' }).format(new Date(`${date}T00:00:00Z`)))

/** The column of a date under those headings, from 1. */
export const columnOf = (date: string) => ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1

/** 2026-12-31 as Khamis. */
export const showWeekday = (date: string) => weekdayInWords.format(new Date(`${date}T00:00:00Z`))

/** The year, month and day of a date, in the words the Pemilik uses. */
export function partsOf(date: string): { year: string; month: string; day: string } {
  const midnight = new Date(`${date}T00:00:00Z`)
  return {
    year: date.slice(0, 4),
    month: monthInWords.format(midnight),
    day: `${midnight.getUTCDate()} (${weekdayInWords.format(midnight)})`,
  }
}
