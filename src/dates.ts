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

/** The month a date is in, as 2026-12. */
export const monthOf = (date: string) => date.slice(0, 7)

/** Whether this is a real date of this century, so that a year typed halfway is not taken for one. */
export function isDate(text: string): boolean {
  if (!/^20\d\d-\d\d-\d\d$/.test(text)) return false
  const midnight = new Date(`${text}T00:00:00Z`)
  // 30 February would otherwise turn into a day in March.
  return !Number.isNaN(midnight.getTime()) && midnight.toISOString().startsWith(text)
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

/** The year, month and day of a date, in the words the Pemilik uses. */
export function partsOf(date: string): { year: string; month: string; day: string } {
  const midnight = new Date(`${date}T00:00:00Z`)
  return {
    year: date.slice(0, 4),
    month: monthInWords.format(midnight),
    day: `${midnight.getUTCDate()} (${weekdayInWords.format(midnight)})`,
  }
}
