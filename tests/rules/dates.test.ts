import { expect, test } from 'vitest'
import { columnOf, datesIn, isDate, isMonth, isTime, monthAfter, partsOf, showDate, showMonth, showTime, showWeekday, WEEKDAYS } from '../../src/dates.ts'

test('a date is shown as day, month and year', () => {
  expect(showDate('2026-12-31')).toBe('31/12/2026')
  expect(showDate('2027-01-05')).toBe('05/01/2027')
})

test('a date gives its year, month and day in words', () => {
  expect(partsOf('2026-12-31')).toEqual({ year: '2026', month: 'Disember', day: '31 (Khamis)' })
  expect(partsOf('2027-01-05')).toEqual({ year: '2027', month: 'Januari', day: '5 (Selasa)' })
})

test.each([
  ['00:00', '12:00 pagi'],
  ['09:05', '9:05 pagi'],
  ['11:59', '11:59 pagi'],
  ['12:00', '12:00 tengah hari'],
  ['13:59', '1:59 tengah hari'],
  ['14:00', '2:00 petang'],
  ['18:59', '6:59 petang'],
  ['19:00', '7:00 malam'],
  ['23:59', '11:59 malam'],
])('%s is shown as %s', (time, shown) => {
  expect(showTime(time)).toBe(shown)
})

test('only real dates of this century and real times are usable', () => {
  expect(['2026-12-31', '2028-02-29', '2000-01-01', '2099-12-31'].filter(isDate)).toHaveLength(4)
  expect(['', '2026-02-29', '2026-13-01', '2026-00-10', '0026-12-31', '12026-12-31', '31/12/2026'].filter(isDate)).toEqual([])
  expect(['00:00', '23:59'].filter(isTime)).toHaveLength(2)
  expect(['', '24:00', '9:00', '12:60', '12:00:00'].filter(isTime)).toEqual([])
})

test('a month is followed and preceded by its neighbours, also across a year end', () => {
  expect(monthAfter('2026-11', 1)).toBe('2026-12')
  expect(monthAfter('2026-12', 1)).toBe('2027-01')
  expect(monthAfter('2027-01', -1)).toBe('2026-12')
})

test('a month holds all of its dates, also in a leap year', () => {
  expect(datesIn('2028-02').at(0)).toBe('2028-02-01')
  expect(datesIn('2028-02').at(-1)).toBe('2028-02-29')
  expect(datesIn('2026-12')).toHaveLength(31)
})

test('a month is shown in words, and only a real one of this century is usable', () => {
  expect(showMonth('2026-12')).toBe('Disember 2026')
  expect(['2026-01', '2099-12'].filter(isMonth)).toHaveLength(2)
  expect(['', '2026-13', '2026-00', '0202-12', '2026-1', '2026-12-31'].filter(isMonth)).toEqual([])
})

test('a date falls under its own weekday, with Isnin first', () => {
  expect(WEEKDAYS).toHaveLength(7)
  for (const [date, weekday, column] of [['2026-12-28', 'Isnin', 1], ['2026-12-31', 'Khamis', 4], ['2027-01-03', 'Ahad', 7]] as const) {
    expect(showWeekday(date)).toBe(weekday)
    expect(columnOf(date)).toBe(column)
    expect(weekday.startsWith(WEEKDAYS[column - 1]!.slice(0, 2))).toBe(true)
  }
})
