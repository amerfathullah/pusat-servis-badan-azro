import { beforeEach, expect, test } from 'vitest'
import { byDay, statusOf } from '../../src/data/temu-janji.ts'
import {
  BEKAM,
  book,
  BUDI,
  edit,
  linesIn,
  linesSeenBy,
  listSeenBy,
  malaysia,
  mark,
  NOON,
  onlyOne,
  open,
  saved,
  showLine,
  unconfirmedOn,
} from './temu-janji-helpers.ts'
import { adminDb, openAsPemilik, seed, setDeviceZone } from './harness.ts'

beforeEach(() => seed())

const [URUTAN, REFLEKSOLOGI, SAUNA] = ['urutan-seluruh-badan', 'urutan-refleksologi', 'sauna'].map((id) => ({ ...BEKAM, id })) as [
  typeof BEKAM,
  typeof BEKAM,
  typeof BEKAM,
]
const FOUR = [URUTAN, REFLEKSOLOGI, BEKAM, SAUNA]
const PAKEJ_PENUH = { ...BEKAM, id: 'pakej-penuh', price: 15000, minutes: 180 }
const BEDAK = { ...BEKAM, id: 'bekam-tambahan', minutes: 30 }

test.each([
  ['one Servis', { time: '14:30', servis: [BEKAM] }, '2026-12-15 15:29', '2026-12-15 15:30'],
  ['several Servis', { time: '14:30', servis: [BEKAM, URUTAN, { ...SAUNA, minutes: 15 }] }, '2026-12-15 16:44', '2026-12-15 16:45'],
  // 180 minutes, not the 240 of the four together.
  ['Pakej Penuh', { time: '09:00', servis: FOUR, pakejPenuh: PAKEJ_PENUH }, '2026-12-15 11:59', '2026-12-15 12:00'],
  ['Pakej Penuh and one more', { time: '09:00', servis: [...FOUR, BEDAK], pakejPenuh: PAKEJ_PENUH }, '2026-12-15 12:29', '2026-12-15 12:30'],
  ['one that ends after midnight', { time: '23:30', servis: [BEKAM] }, '2026-12-16 00:29', '2026-12-16 00:30'],
  ['one that ends in the next year', { date: '2026-12-31', time: '23:15', servis: [BEKAM] }, '2027-01-01 00:14', '2027-01-01 00:15'],
])('with %s a Temu Janji becomes Belum Disahkan exactly when its session is due to end', async (_what, details, before, end) => {
  setDeviceZone('America/Los_Angeles')
  let now = NOON
  const app = await openAsPemilik({ clock: () => now })
  // The starting list lacks an added Servis, whose mark is not what this is about.
  await adminDb.doc('servis/bekam-tambahan').set({ nama: 'Bekam', harga: 5000, tempoh: 30, tersembunyi: false, versi: 1 })
  await book(app, details)
  const booked = await onlyOne(app)

  // Without loading again, as when the app stays open.
  now = malaysia(before)
  expect(unconfirmedOn(app)).toEqual([])
  expect(statusOf(booked, app.data.now())).toBeNull()
  now = malaysia(end)
  expect(unconfirmedOn(app)).toEqual([showLine(booked)])
  expect(statusOf(booked, app.data.now())).toBe('Belum Disahkan')
})

test('one from an earlier year without an outcome is on Hari Ini, and earlier ones with an outcome are not read', async () => {
  const [phone, tablet] = [await open(), await open()]
  await book(phone, { date: '2024-02-29', servis: [{ ...BEKAM, name: 'Servis Belum' }] })
  for (const [date, outcome] of [['2024-03-01', 'selesai'], ['2025-06-01', 'batal'], ['2026-12-14', 'tidak-hadir']] as const) {
    await book(phone, { date, servis: [{ ...BEKAM, name: `Servis ${outcome}` }] })
    await linesIn(phone, date.slice(0, 7))
    const { id } = phone.data.temuJanji.inMonth(date.slice(0, 7))![0]!
    await saved(mark(phone, id, outcome))
  }
  const answers = tablet.connection.recordAnswers()

  expect(await tablet.data.temuJanji.load()).toBeNull()

  expect(unconfirmedOn(tablet)).toEqual(['2024-02-29 14:30 #1'])
  expect(answers()).toContain('Servis Belum')
  for (const outcome of ['selesai', 'batal', 'tidak-hadir']) expect(answers()).not.toContain(`Servis ${outcome}`)
  // Who it is for is known too.
  expect(tablet.data.pelanggan.get(tablet.data.temuJanji.list()![0]!.pelanggan)).toMatchObject(BUDI)
})

test('they are oldest first and appear once, and go back to their day once marked', async () => {
  const app = await open(malaysia('2026-12-15 18:00'))
  await book(app, { time: '10:00' })
  await book(app, { time: '20:00' })
  await book(app, { date: '2026-12-16' })
  await book(app, { date: '2025-01-01' })
  await book(app, { date: '2026-12-14' })
  await listSeenBy(app)
  const shown = () => {
    const { unconfirmed, today, upcoming } = byDay(app.data.temuJanji.list()!, app.data.now())
    return [unconfirmed, today, upcoming].map((list) => list.map(({ date, time }) => `${date} ${time}`))
  }
  expect(shown()).toEqual([
    ['2025-01-01 14:30', '2026-12-14 14:30', '2026-12-15 10:00'],
    ['2026-12-15 20:00'],
    ['2026-12-16 14:30'],
  ])

  const [oldest, , fromToday] = byDay(app.data.temuJanji.list()!, app.data.now()).unconfirmed
  await saved(app.data.temuJanji.mark(fromToday!, 'selesai'))
  const undo = await saved(app.data.temuJanji.mark(oldest!, 'tidak-hadir'))
  expect(shown()).toEqual([['2026-12-14 14:30'], ['2026-12-15 10:00', '2026-12-15 20:00'], ['2026-12-16 14:30']])

  expect(await undo()).toBeNull()
  expect(shown()[0]).toEqual(['2025-01-01 14:30', '2026-12-14 14:30'])
})

test('time passing never stores an outcome', async () => {
  let now = NOON
  const app = await openAsPemilik({ clock: () => now })
  await book(app)
  const stored = async () => (await adminDb.collection('temuJanji').get()).docs.map((record) => record.data())
  const before = await stored()

  now = malaysia('2028-01-01 09:00')
  expect(await app.data.temuJanji.load()).toBeNull()

  expect(unconfirmedOn(app)).toEqual(['2026-12-15 14:30 #1'])
  expect(await stored()).toEqual(before)
  expect(before).toMatchObject([{ hasil: null, versi: 1 }])
})

test('one that another device marked leaves the list, and stays in the month that was loaded', async () => {
  const [phone, tablet] = [await open(), await open()]
  await book(phone, { date: '2026-11-20' })
  await linesIn(phone, '2026-11')
  const { id } = phone.data.temuJanji.inMonth('2026-11')![0]!
  expect(await phone.data.temuJanji.load()).toBeNull()
  expect(unconfirmedOn(phone)).toHaveLength(1)
  await saved(mark(tablet, id, 'selesai'))

  expect(await phone.data.temuJanji.load()).toBeNull()

  expect(unconfirmedOn(phone)).toEqual([])
  expect(phone.data.temuJanji.inMonth('2026-11')).toMatchObject([{ id, outcome: 'selesai' }])
})

test('one that another device cleared or moved to an earlier day comes back to the list', async () => {
  const [phone, tablet] = [await open(), await open()]
  await book(phone, { time: '10:00' })
  const { id } = await onlyOne(phone)
  await saved(mark(phone, id, 'batal'))
  await saved(edit(tablet, id, { date: '2026-12-01' }))
  await saved(mark(tablet, id, null))

  expect(await phone.data.temuJanji.load()).toBeNull()

  expect(unconfirmedOn(phone)).toEqual(['2026-12-01 10:00 #1'])
})

test('without internet nothing tells of an empty list, and one that was loaded stays', async () => {
  const app = await open()
  await book(app, { date: '2026-12-01' })
  await app.connection.cut()
  expect(await app.data.temuJanji.load()).toBe('offline')
  expect(app.data.temuJanji.list()).toBeNull()

  await app.connection.restore()
  await expect.poll(() => app.data.temuJanji.load(), { timeout: 10_000 }).toBeNull()
  await app.connection.cut()
  expect(await app.data.temuJanji.load()).toBe('offline')
  expect(unconfirmedOn(app)).toEqual(['2026-12-01 14:30 #1'])
})

test('a list of later days alone does not stand for the ones that wait for an outcome', async () => {
  const app = await open()
  await book(app, { date: '2026-12-01' })
  await linesIn(app, '2027-01')

  expect(app.data.temuJanji.list()).toBeNull()
  expect(await linesSeenBy(app)).toEqual([])
  expect(unconfirmedOn(app)).toEqual(['2026-12-01 14:30 #1'])
})
