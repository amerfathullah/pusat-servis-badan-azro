import { beforeEach, expect, test } from 'vitest'
import { historyOf } from '../../src/data/temu-janji.ts'
import { addPelanggan, AMINAH, BEKAM, book, BUDI, edit, linesIn, mark, open, saved, type App } from './temu-janji-helpers.ts'
import { seed } from './harness.ts'

beforeEach(() => seed())

const SAUNA = { ...BEKAM, id: 'sauna', name: 'Sauna' }
const FOUR = [
  { ...BEKAM, id: 'urutan-seluruh-badan', name: 'Urutan Seluruh Badan' },
  { ...BEKAM, id: 'urutan-refleksologi', name: 'Urutan Refleksologi' },
  BEKAM,
  SAUNA,
]
const PAKEJ_PENUH = { ...BEKAM, id: 'pakej-penuh', name: 'Pakej Penuh', price: 15000, minutes: 180 }

/** The history as the page of a Pelanggan shows it once it was loaded: Kali Servis, each Servis received, and the Selesai Temu Janji. */
function shownBy(app: App, id: string) {
  const { earlierVisits } = app.data.pelanggan.get(id)!
  const { kaliServis, received, newestFirst } = historyOf(app.data.temuJanji.servedTo(id)!, earlierVisits)
  return {
    kaliServis,
    received: received.map(({ name, times }) => `${name} ${times}`),
    served: newestFirst.map(({ date, servis }) => `${date}: ${servis.map(({ name }) => name).join(', ')}`),
  }
}

async function historySeenBy(app: App, id: string) {
  const problems = [await app.data.pelanggan.open(id), await app.data.temuJanji.loadServedTo(id)]
  expect(problems).toEqual([null, null])
  return shownBy(app, id)
}

/** Books a Temu Janji on a date of its own, and gives back its id. */
async function bookOn(app: App, date: string, details: Parameters<typeof book>[1] = {}) {
  await book(app, { date, ...details })
  await linesIn(app, date.slice(0, 7))
  return app.data.temuJanji.inMonth(date.slice(0, 7))!.find((temuJanji) => temuJanji.date === date)!.id
}

test('only Selesai counts, and earlier visits add to Kali Servis alone', async () => {
  const app = await open()
  const { id: pelanggan } = await addPelanggan(app, { ...AMINAH, earlierVisits: 12 })
  const first = await bookOn(app, '2024-02-29', { pelanggan, servis: [BEKAM, SAUNA] })
  const second = await bookOn(app, '2026-12-01', { pelanggan })
  const batal = await bookOn(app, '2026-12-02', { pelanggan })
  const absent = await bookOn(app, '2026-12-03', { pelanggan })
  await bookOn(app, '2026-12-04', { pelanggan })
  const someoneElse = await bookOn(app, '2026-12-05')
  expect(await historySeenBy(app, pelanggan)).toEqual({ kaliServis: 12, received: [], served: [] })

  await saved(mark(app, first, 'selesai'))
  await saved(mark(app, second, 'selesai'))
  await saved(mark(app, batal, 'batal'))
  await saved(mark(app, absent, 'tidak-hadir'))
  await saved(mark(app, someoneElse, 'selesai'))

  const expected = { kaliServis: 14, received: ['Bekam 2', 'Sauna 1'], served: ['2026-12-01: Bekam', '2024-02-29: Bekam, Sauna'] }
  // Straight away on this device, and once loaded on another.
  expect(shownBy(app, pelanggan)).toEqual(expected)
  expect(await historySeenBy(await open(), pelanggan)).toEqual(expected)
})

test('Pakej Penuh counts once towards Kali Servis, with its four Servis', async () => {
  const app = await open()
  const { id: pelanggan } = await addPelanggan(app, AMINAH)
  await saved(mark(app, await bookOn(app, '2026-12-01', { pelanggan, servis: FOUR, pakejPenuh: PAKEJ_PENUH }), 'selesai'))
  await saved(mark(app, await bookOn(app, '2026-12-02', { pelanggan, servis: [SAUNA] }), 'selesai'))

  expect(await historySeenBy(app, pelanggan)).toEqual({
    kaliServis: 2,
    received: ['Sauna 2', 'Bekam 1', 'Urutan Refleksologi 1', 'Urutan Seluruh Badan 1'],
    served: ['2026-12-02: Sauna', '2026-12-01: Urutan Seluruh Badan, Urutan Refleksologi, Bekam, Sauna'],
  })
})

test('a Servis that was renamed is still counted as one, by its newest name', async () => {
  const app = await open()
  const { id: pelanggan } = await addPelanggan(app, AMINAH)
  await saved(mark(app, await bookOn(app, '2026-12-01', { pelanggan }), 'selesai'))
  await saved(mark(app, await bookOn(app, '2026-12-02', { pelanggan, servis: [{ ...BEKAM, name: 'Bekam Angin' }] }), 'selesai'))

  expect(await historySeenBy(app, pelanggan)).toEqual({
    kaliServis: 2,
    received: ['Bekam Angin 2'],
    served: ['2026-12-02: Bekam Angin', '2026-12-01: Bekam'],
  })
})

test('correcting or clearing an outcome, moving, giving to someone else, deleting, and Undur of each correct the history', async () => {
  const [app, tablet] = [await open(), await open()]
  const { id: aminah } = await addPelanggan(app, { ...AMINAH, earlierVisits: 3 })
  const { id: budi } = await addPelanggan(app, BUDI)
  const id = await bookOn(app, '2026-12-01', { pelanggan: aminah })
  await saved(mark(app, id, 'selesai'))
  const once = { kaliServis: 4, received: ['Bekam 1'], served: ['2026-12-01: Bekam'] }
  const none = { kaliServis: 3, received: [], served: [] }
  const nobody = { kaliServis: 0, received: [], served: [] }
  await historySeenBy(app, aminah)
  await historySeenBy(app, budi)

  async function expectBoth(ofAminah: object, ofBudi: object) {
    expect([shownBy(app, aminah), shownBy(app, budi)]).toEqual([ofAminah, ofBudi])
    expect([await historySeenBy(tablet, aminah), await historySeenBy(tablet, budi)]).toEqual([ofAminah, ofBudi])
  }
  await expectBoth(once, nobody)

  const changes = [
    [() => mark(app, id, 'batal'), none, nobody],
    [() => mark(app, id, 'tidak-hadir'), none, nobody],
    [() => mark(app, id, null), none, nobody],
    [() => edit(app, id, { date: '2025-12-31' }), { ...once, served: ['2025-12-31: Bekam'] }, nobody],
    [() => edit(app, id, { pelanggan: budi }), none, { ...once, kaliServis: 1 }],
    [() => app.data.temuJanji.remove(id), none, nobody],
  ] as const
  for (const [change, ofAminah, ofBudi] of changes) {
    const undo = await saved(change())
    await expectBoth(ofAminah, ofBudi)
    expect(await undo()).toBeNull()
    await expectBoth(once, nobody)
  }
})

test("opening a Pelanggan reads no one else's Temu Janji", async () => {
  const [phone, tablet] = [await open(), await open()]
  const { id: aminah } = await addPelanggan(phone, AMINAH)
  await saved(mark(phone, await bookOn(phone, '2026-12-01', { pelanggan: aminah, servis: [{ ...BEKAM, name: 'Servis Aminah' }] }), 'selesai'))
  await saved(mark(phone, await bookOn(phone, '2026-12-02', { servis: [{ ...BEKAM, name: 'Servis Budi' }] }), 'selesai'))
  const answers = tablet.connection.recordAnswers()

  expect(await historySeenBy(tablet, aminah)).toMatchObject({ served: ['2026-12-01: Servis Aminah'] })

  expect(answers()).toContain('Servis Aminah')
  expect(answers()).not.toContain('Servis Budi')
  // Nor does it stand for a list that was never loaded.
  expect(tablet.data.temuJanji.list()).toBeNull()
  expect(tablet.data.temuJanji.inMonth('2026-12')).toBeNull()
})

test('one corrected on another device leaves the history, but not the month that was loaded', async () => {
  const [phone, tablet] = [await open(), await open()]
  const { id: aminah } = await addPelanggan(phone, AMINAH)
  const id = await bookOn(phone, '2026-12-01', { pelanggan: aminah })
  await saved(mark(phone, id, 'selesai'))
  expect(await historySeenBy(phone, aminah)).toMatchObject({ kaliServis: 1 })
  await saved(mark(tablet, id, 'batal'))

  expect(await historySeenBy(phone, aminah)).toMatchObject({ kaliServis: 0, served: [] })

  expect(phone.data.temuJanji.inMonth('2026-12')).toMatchObject([{ id, outcome: 'batal' }])
})

test('a history that was not loaded is not taken for an empty one', async () => {
  const app = await open()
  const { id } = await addPelanggan(app, AMINAH)
  await linesIn(app, '2026-12')
  expect(app.data.temuJanji.servedTo(id)).toBeNull()

  await app.connection.cut()
  expect(await app.data.temuJanji.loadServedTo(id)).toBe('offline')
  expect(app.data.temuJanji.servedTo(id)).toBeNull()
})
