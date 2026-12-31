/**
 * Phone numbers are stored in one international format, such as +60123456789,
 * so that one number is the same however it was typed.
 */

/** Everything after +60. Mobile numbers, then landlines in Kuala Lumpur, Sabah and Sarawak, and elsewhere. */
const MALAYSIAN = /^(?:1[15]\d{8}|1[02346-9]\d{7}|3\d{8}|8\d{7}|[4-79]\d{7})$/

/** Takes away what only makes a number easier to read, including the invisible marks that copying can add. */
function strip(typed: string) {
  const bare = typed.replace(/[\s\p{Cf}\p{Pd}]/gu, '')
  // +60 (0)12 and +44 (0)20: the zero is only for calls within the country.
  return (bare.startsWith('+') ? bare.replace('(0)', '') : bare).replace(/[()[\]]/g, '')
}

/** The stored form of a number typed in any common format. Null when it is not a usable number. */
export function parsePhone(typed: string): string | null {
  const bare = strip(typed)
  if (!/^\+?\d+$/.test(bare)) return null
  const malaysian = /^(?:\+60|0060|60)0?(.*)$/.exec(bare) ?? /^0(.*)$/.exec(bare)
  if (malaysian) return MALAYSIAN.test(malaysian[1]!) ? `+60${malaysian[1]}` : null
  return /^\+[1-9]\d{6,14}$/.test(bare) ? bare : null
}

/** +60123456789 as 012-345 6789. A foreign number stays as it is stored. */
export function showPhone(stored: string): string {
  if (!stored.startsWith('+60')) return stored
  const local = `0${stored.slice(3)}`
  const area = /^0[18]/.test(local) ? 3 : 2
  // The last four digits stand together, except in the short numbers of Sabah and Sarawak.
  const last = local.length - area === 6 ? 3 : 4
  return `${local.slice(0, area)}-${local.slice(area, -last)} ${local.slice(-last)}`
}

/**
 * Finds stored numbers by any part of them, in any format they can be typed.
 * Null when what was typed cannot be part of a number.
 */
export function phoneSearch(typed: string): ((stored: string) => boolean) | null {
  const bare = strip(typed)
  if (!/^(?:\+\d*|\d+)$/.test(bare)) return null
  // A country code can only be the start of a number. Anything else can be any part of it.
  const start = `+${bare.replace(/^(?:\+|00(?=60))/, '').replace(/^600/, '60')}`
  if (bare.startsWith('+')) return (stored) => stored.startsWith(start)
  return (stored) => {
    const local = stored.startsWith('+60') ? `0${stored.slice(3)}` : stored.slice(1)
    return stored.startsWith(start) || local.includes(bare)
  }
}
