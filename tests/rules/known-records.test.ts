import { expect, test } from 'vitest'
import { createKnownRecords } from '../../src/data/known-records.ts'

// An answer to the whole list can take seconds, while the Pemilik goes on
// saving. The emulator always answers in order, so the order is set here.

function openList() {
  const known = createKnownRecords({ read: (_id, { nama }): string => nama, order: (a, b) => a.localeCompare(b) })
  const records = { a: { nama: 'Aminah', versi: 1 }, b: { nama: 'Budi', versi: 1 } }
  const answer = new Map(Object.entries(records))
  known.learnAll(known.ask(), answer)
  return { known, answer }
}

test('a slow answer does not hide what was added, changed or undone after it was asked for', () => {
  const { known, answer } = openList()
  const slow = known.ask()
  known.learnWritten(known.ask(), 'a', { nama: 'Aminah Baharu', versi: 2 })
  known.learnWritten(known.ask(), 'b', null)
  known.learnWritten(known.ask(), 'c', { nama: 'Citra', versi: 1 })

  known.learnAll(slow, answer)

  expect(known.list()).toEqual(['Aminah Baharu', 'Citra'])
})

test('a later answer does show what another device added, changed or took away', () => {
  const { known } = openList()

  known.learnAll(known.ask(), new Map(Object.entries({ a: { nama: 'Ani', versi: 3 }, c: { nama: 'Citra', versi: 1 } })))

  expect(known.list()).toEqual(['Ani', 'Citra'])
  expect(known.get('b')).toBeNull()
})

test('a change saved here does not replace a newer one already read from another device', () => {
  const { known } = openList()
  const saving = known.ask()
  known.learnOne(known.ask(), 'a', { nama: 'Dari tablet', versi: 3 })

  known.learnWritten(saving, 'a', { nama: 'Dari telefon', versi: 2 })

  expect(known.get('a')).toBe('Dari tablet')
})

test('an answer that arrives after everything was dropped is dropped too', () => {
  const { known, answer } = openList()
  const slow = known.ask()
  known.forget()

  known.learnAll(slow, answer)
  known.learnOne(slow, 'a', { nama: 'Aminah', versi: 1 })
  known.learnWritten(slow, 'a', { nama: 'Aminah', versi: 2 })

  expect(known.list()).toBeNull()
  expect(known.get('a')).toBeUndefined()
})
