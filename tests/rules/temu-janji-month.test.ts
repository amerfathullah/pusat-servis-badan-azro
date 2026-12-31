import { beforeEach, expect, test } from 'vitest'
import { addPelanggan, AMINAH, book, linesIn, linesSeenBy, open, showLine } from './temu-janji-helpers.ts'
import { adminDb, seed } from './harness.ts'

beforeEach(() => seed())

test('a month shows its Temu Janji in time order, past or future, and none of another month', async () => {
  const [phone, tablet] = [await open(), await open()]
  const { id } = await addPelanggan(phone, AMINAH)
  for (const date of ['2026-10-31', '2026-11-30', '2026-11-01', '2026-12-01', '2027-11-15']) {
    await book(phone, { date, pelanggan: id })
  }

  expect(await linesIn(tablet, '2026-11')).toEqual(['2026-11-01 14:30 #2', '2026-11-30 14:30 #1'])
  expect(await linesIn(tablet, '2027-11')).toEqual(['2027-11-15 14:30 #1'])
  expect(await linesIn(tablet, '2027-02')).toEqual([])
  // Who each is for is known too, without opening the list of Pelanggan.
  expect(tablet.data.pelanggan.get(id)).toMatchObject({ name: 'Aminah Contoh' })
})

test('only the month being viewed is read', async () => {
  const app = await open()
  for (const month of ['2026-10', '2026-11', '2026-12']) {
    await adminDb.doc(`temuJanji/${month}`).set({
      tarikh: `${month}-15`,
      masa: '14:30',
      bilangan: 1,
      pelanggan: 'aminah',
      servis: [{ id: 'bekam', nama: `Servis ${month}`, harga: 5000, tempoh: 60 }],
      pakejPenuh: null,
      jumlah: 5000,
      versi: 1,
    })
  }
  const answers = app.connection.recordAnswers()

  expect(await linesIn(app, '2026-11')).toEqual(['2026-11-15 14:30 #1'])

  expect(answers()).toContain('Servis 2026-11')
  expect(answers()).not.toContain('Servis 2026-10')
  expect(answers()).not.toContain('Servis 2026-12')
})

test('loading one month keeps what is loaded for Hari Ini and for other months', async () => {
  const app = await open()
  await book(app, { date: '2026-11-20' })
  await book(app, { date: '2026-12-10' })
  await book(app, { date: '2026-12-15' })
  await book(app, { date: '2027-01-05' })
  const tablet = await open()
  expect(await linesSeenBy(tablet)).toEqual(['2026-12-15 14:30 #2', '2027-01-05 14:30 #1'])
  expect(await linesIn(tablet, '2026-12')).toEqual(['2026-12-10 14:30 #1', '2026-12-15 14:30 #2'])

  await linesIn(tablet, '2026-11')
  expect(tablet.data.temuJanji.list()!.map(showLine)).toContain('2027-01-05 14:30 #1')
  expect(tablet.data.temuJanji.inMonth('2026-12')).toHaveLength(2)

  await linesSeenBy(tablet)
  expect(tablet.data.temuJanji.inMonth('2026-11')).toHaveLength(1)
  expect(tablet.data.temuJanji.inMonth('2026-12')).toHaveLength(2)
})

test('a month that was never loaded is not taken for an empty one, also without internet', async () => {
  const app = await open()
  await linesSeenBy(app)
  expect(app.data.temuJanji.inMonth('2026-11')).toBeNull()
  expect(app.data.temuJanji.inMonth('2027-01')).toBeNull()

  await app.connection.cut()
  expect(await app.data.temuJanji.loadMonth('2026-11')).toBe('offline')
  expect(app.data.temuJanji.inMonth('2026-11')).toBeNull()
})

test('a loaded month alone is not taken for everything from today onwards', async () => {
  const app = await open()
  await linesIn(app, '2026-12')

  expect(app.data.temuJanji.list()).toBeNull()
})

test('an addition and its Undur show straight away in a loaded month', async () => {
  const app = await open()
  await linesIn(app, '2026-11')

  const undo = await book(app, { date: '2026-11-20' })
  expect(app.data.temuJanji.inMonth('2026-11')!.map(showLine)).toEqual(['2026-11-20 14:30 #1'])

  await undo()
  expect(app.data.temuJanji.inMonth('2026-11')).toEqual([])
})
