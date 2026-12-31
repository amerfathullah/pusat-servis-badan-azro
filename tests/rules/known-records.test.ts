import { expect, test } from 'vitest'
import { createKnownRecords } from '../../src/data/known-records.ts'

// An answer to the whole list can take seconds, while the Pemilik goes on
// saving. The emulator always answers in order, so the order is set here.

const openEmpty = () =>
  createKnownRecords({ read: (_id, { nama }): string => nama, order: (a, b) => a.localeCompare(b) })

function openList() {
  const known = openEmpty()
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

// A part of the list, such as one month. Here it is the names that start with a letter.
const startingWith = (letter: string) => ({ name: letter, covers: (name: string) => name.startsWith(letter) })
const answerOf = (records: Record<string, { nama: string; versi: number }>) => new Map(Object.entries(records))

test('an answer about one part says nothing about the rest', () => {
  const known = openEmpty()
  known.learnPart(known.ask(), startingWith('A'), answerOf({ a: { nama: 'Aminah', versi: 1 }, ani: { nama: 'Ani', versi: 1 } }))
  expect(known.list('A')).toEqual(['Aminah', 'Ani'])
  // Nobody has asked about these yet, so they are not known to be none.
  expect(known.list('B')).toBeNull()
  expect(known.list()).toBeNull()

  known.learnPart(known.ask(), startingWith('B'), answerOf({ b: { nama: 'Budi', versi: 1 } }))
  expect(known.list('B')).toEqual(['Aminah', 'Ani', 'Budi'])

  known.learnPart(known.ask(), startingWith('A'), answerOf({ a: { nama: 'Aminah', versi: 1 } }))
  expect(known.list('A')).toEqual(['Aminah', 'Budi'])
})

test('a record that left one part on another device is found in its new one, whichever answer comes first', () => {
  const moved = answerOf({ a: { nama: 'Budi', versi: 2 } })
  for (const oldPartFirst of [true, false]) {
    const known = openEmpty()
    known.learnPart(known.ask(), startingWith('A'), answerOf({ a: { nama: 'Aminah', versi: 1 } }))
    const [oldPart, newPart] = [known.ask(), known.ask()]

    if (oldPartFirst) {
      known.learnPart(oldPart, startingWith('A'), answerOf({}))
      expect(known.list('A')).toEqual([])
      // It may have been deleted or moved. Only asking about it tells.
      expect(known.get('a')).toBeUndefined()
      known.learnPart(newPart, startingWith('B'), moved)
    } else {
      known.learnPart(newPart, startingWith('B'), moved)
      known.learnPart(oldPart, startingWith('A'), answerOf({}))
    }

    expect(known.list('A')).toEqual(['Budi'])
  }
})

test('a slow answer does not bring back a record to the part it has left', () => {
  const known = openEmpty()
  const before = answerOf({ a: { nama: 'Aminah', versi: 1 } })
  known.learnPart(known.ask(), startingWith('A'), before)
  const slow = known.ask()
  known.learnPart(known.ask(), startingWith('A'), answerOf({}))

  known.learnPart(slow, startingWith('A'), before)

  expect(known.list('A')).toEqual([])
})

test('a slow answer about a part does not undo a move that was made here', () => {
  const known = openEmpty()
  const before = answerOf({ a: { nama: 'Aminah', versi: 1 } })
  known.learnPart(known.ask(), startingWith('A'), before)
  const [oldPart, newPart] = [known.ask(), known.ask()]
  known.learnWritten(known.ask(), 'a', { nama: 'Budi', versi: 2 })

  known.learnPart(oldPart, startingWith('A'), before)
  known.learnPart(newPart, startingWith('B'), answerOf({}))

  expect(known.list('B')).toEqual(['Budi'])
})

test('which parts were read is dropped together with everything else', () => {
  const known = openEmpty()
  const slow = known.ask()
  known.learnPart(known.ask(), startingWith('A'), answerOf({ a: { nama: 'Aminah', versi: 1 } }))
  known.forget()
  known.learnPart(slow, startingWith('A'), answerOf({}))

  expect(known.list('A')).toBeNull()
})

test('a record that was asked for is known to be gone, also when an answer about its part arrives meanwhile', () => {
  const known = openEmpty()
  known.learnPart(known.ask(), startingWith('A'), answerOf({ a: { nama: 'Aminah', versi: 1 } }))
  const [part, one] = [known.ask(), known.ask()]

  known.learnPart(part, startingWith('A'), answerOf({}))
  known.learnOne(one, 'a', null)

  expect(known.get('a')).toBeNull()
})

test('a record that a search missed can be asked for again, and is taken in although it did not change', () => {
  const known = openEmpty()
  const record = answerOf({ a: { nama: 'Aminah', versi: 1 } })
  known.learnPart(known.ask(), startingWith('A'), record)
  const slow = known.ask()

  expect(known.learnPart(known.ask(), startingWith('A'), answerOf({}))).toEqual(['a'])
  known.learnOne(slow, 'a', record.get('a')!)
  expect(known.get('a')).toBeUndefined()

  known.learnOne(known.ask(), 'a', record.get('a')!)
  expect(known.get('a')).toBe('Aminah')
})

test('a record that two searches of one load disagree about is given back, to be asked for', () => {
  const known = openEmpty()
  const load = known.ask()
  known.learnPart(load, { name: 'everyone', covers: () => true }, answerOf({ a: { nama: 'Aminah', versi: 1 } }))

  // It changed between the two, so neither tells what it is now.
  expect(known.learnPart(load, startingWith('A'), answerOf({}))).toEqual(['a'])

  expect(known.get('a')).toBe('Aminah')
})

test('a record that is gone does not stay because a slow answer still had it', () => {
  const { known, answer } = openList()
  const slow = known.ask()
  const newer = known.ask()

  known.learnAll(slow, answer)
  known.learnOne(newer, 'a', null)

  expect(known.get('a')).toBeNull()
  expect(known.list()).toEqual(['Budi'])
})
