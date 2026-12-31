/**
 * Money is always whole sen. Typed ringgit is turned into sen digit by digit,
 * because multiplying a fraction such as 1.15 by 100 is not exact.
 */

/** The sen in an amount above RM0.00 typed as 50, 50.5 or 50.55. Null when it is not one. */
export const parseRinggit = (typed: string) => parseJumlah(typed) || null

/** The same, but it can be RM0.00, for a free session. */
export function parseJumlah(typed: string): number | null {
  const amount = /^(\d+)(?:\.(\d{1,2}))?$/.exec(typed.trim())
  if (!amount) return null
  const [, ringgit = '', fraction = ''] = amount
  const sen = Number(ringgit + fraction.padEnd(2, '0'))
  return Number.isSafeInteger(sen) ? sen : null
}

/** 5000 as 50.00, the way it is typed. */
export function toRinggit(sen: number): string {
  const digits = String(sen).padStart(3, '0')
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`
}

/** 5000 as RM50.00. */
export const showSen = (sen: number) => `RM${toRinggit(sen)}`
