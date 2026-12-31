import { expect, test } from 'vitest'
import { parseJumlah, parseRinggit, showSen } from '../../src/money.ts'

test.each([
  ['50', 5000],
  ['50.5', 5050],
  ['50.55', 5055],
  // 1.15 * 100 is not exactly 115, so this fails if ringgit is ever multiplied as a fraction.
  ['1.15', 115],
  ['0.01', 1],
  [' 150.00 ', 15000],
])('%j typed as ringgit is %i sen', (typed, sen) => {
  expect(parseRinggit(typed)).toBe(sen)
})

test.each(['', '0', '0.00', '-5', 'lima puluh', '50.555', '50.', '1e3', '50 60', '99999999999999999'])(
  '%j is not an amount',
  (typed) => {
    expect(parseRinggit(typed)).toBeNull()
  },
)

test('a Jumlah can be zero, for a free session, but not negative or empty', () => {
  expect(['0', '0.00', '80.5'].map(parseJumlah)).toEqual([0, 0, 8050])
  expect(['', '-5', '50.555'].map(parseJumlah)).toEqual([null, null, null])
})

test.each([
  [5000, 'RM50.00'],
  [5050, 'RM50.50'],
  [5, 'RM0.05'],
  [15000, 'RM150.00'],
])('%i sen is shown as %s', (sen, shown) => {
  expect(showSen(sen)).toBe(shown)
})
