import { beforeEach, expect, test } from 'vitest'
import type { Outcome } from '../../src/data/temu-janji.ts'
import {
  AMINAH,
  book,
  BEKAM,
  countsByName,
  edit,
  edited,
  linesSeenBy,
  malaysia,
  mark,
  onlyOne,
  open,
  saved,
} from './temu-janji-helpers.ts'
import { openAsPemilik, seed, setDeviceZone } from './harness.ts'

beforeEach(() => seed())

/** What another device finds in the database now. */
async function outcomeOf(id: string) {
  const app = await open()
  await app.data.temuJanji.open(id)
  return app.data.temuJanji.get(id)!.outcome
}

test('each outcome can be set, changed, cleared and undone, and nothing else changes', async () => {
  const app = await open(malaysia('2026-12-15 15:00'))
  await book(app, { pelanggan: AMINAH, jumlah: 4500 })
  const before = await onlyOne(app)
  expect(before.outcome).toBeNull()

  const steps: (Outcome | null)[] = ['selesai', 'batal', 'tidak-hadir', 'selesai', null, 'batal', null, 'tidak-hadir', null]
  let last: Outcome | null = null
  for (const outcome of steps) {
    const undo = await saved(mark(app, before.id, outcome))
    expect(app.data.temuJanji.get(before.id)).toEqual({ ...before, outcome })
    expect(await undo()).toBeNull()
    expect(app.data.temuJanji.get(before.id)).toEqual({ ...before, outcome: last })
    await saved(mark(app, before.id, outcome))
    last = outcome
  }
  await saved(mark(app, before.id, 'selesai'))
  expect(await onlyOne(await open())).toEqual({ ...before, outcome: 'selesai' })
  expect(await countsByName()).toEqual({ 'Aminah Contoh': 1 })
})

test('Batal works before the start time, and Selesai and Tidak Hadir are refused until exactly then', async () => {
  setDeviceZone('America/Los_Angeles')
  let now = malaysia('2026-12-15 14:29')
  const app = await openAsPemilik({ clock: () => now })
  await book(app)
  const { id } = await onlyOne(app)

  for (const outcome of ['selesai', 'tidak-hadir'] as const) {
    now = malaysia('2026-12-15 14:29')
    expect(await mark(app, id, outcome)).toEqual({ problem: 'not-started' })
    expect(await outcomeOf(id)).toBeNull()
    await saved(mark(app, id, 'batal'))
    expect(await mark(app, id, outcome)).toEqual({ problem: 'not-started' })
    expect(await outcomeOf(id)).toBe('batal')

    now = malaysia('2026-12-15 14:30')
    await saved(mark(app, id, outcome))
    expect(await outcomeOf(id)).toBe(outcome)
    await saved(mark(app, id, null))
  }
})

test('a Batal keeps its Bilangan, and the next Temu Janji takes a new one', async () => {
  const app = await open()
  await book(app)
  const { id } = await onlyOne(app)
  await saved(mark(app, id, 'batal'))

  await book(app, { time: '16:00' })

  expect(await linesSeenBy(app)).toEqual(['2026-12-15 14:30 #1', '2026-12-15 16:00 #2'])
})

test('marking one that was changed on another device since it was shown overwrites nothing, and shows the newest details', async () => {
  const [phone, tablet] = [await open(), await open()]
  await book(phone)
  const shown = await onlyOne(phone)

  await saved(edit(tablet, shown.id, { time: '08:00' }))
  expect(await phone.data.temuJanji.mark(shown, 'batal')).toEqual({ problem: 'changed' })
  await expect.poll(() => phone.data.temuJanji.get(shown.id)).toEqual({ ...shown, time: '08:00' })

  // The outcome itself counts as a detail too.
  const newest = phone.data.temuJanji.get(shown.id)!
  await saved(mark(tablet, shown.id, 'batal'))
  expect(await phone.data.temuJanji.mark(newest, 'selesai')).toEqual({ problem: 'changed' })
  expect(await outcomeOf(shown.id)).toBe('batal')
})

test('marking one that was deleted on another device brings nothing back', async () => {
  const [phone, tablet] = [await open(), await open()]
  await book(phone)
  const shown = await onlyOne(phone)
  await saved(tablet.data.temuJanji.remove(shown.id))

  expect(await phone.data.temuJanji.mark(shown, 'batal')).toEqual({ problem: 'missing' })

  await expect.poll(() => phone.data.temuJanji.get(shown.id)).toBeNull()
})

test('Undur of an outcome refuses once the Temu Janji has changed again', async () => {
  const [phone, tablet] = [await open(), await open()]
  await book(phone)
  const { id } = await onlyOne(phone)
  const undo = await saved(mark(phone, id, 'batal'))
  await saved(edit(tablet, id, { time: '16:00' }))

  expect(await undo()).toBe('changed')

  expect(await outcomeOf(id)).toBe('batal')
})

test('an outcome recorded without internet saves nothing, then or later', async () => {
  const app = await open()
  await book(app)
  const shown = await onlyOne(app)
  await app.connection.cut()

  expect(await app.data.temuJanji.mark(shown, 'batal')).toEqual({ problem: 'offline' })
  expect(app.data.temuJanji.get(shown.id)).toEqual(shown)

  await app.connection.restore()
  await expect.poll(() => app.data.temuJanji.load(), { timeout: 10_000 }).toBeNull()
  expect(await outcomeOf(shown.id)).toBeNull()
})

test.each(['selesai', 'batal', 'tidak-hadir'] as const)('editing other details of a %s keeps the outcome, also after Undur', async (outcome) => {
  const app = await open(malaysia('2026-12-15 15:00'))
  await book(app)
  const { id } = await onlyOne(app)
  await saved(mark(app, id, outcome))
  const before = app.data.temuJanji.get(id)

  const undo = await saved(edit(app, id, { jumlah: 4000, servis: [BEKAM, { ...BEKAM, id: 'sauna' }], pelanggan: AMINAH, time: '15:00' }))
  expect(app.data.temuJanji.get(id)).toMatchObject({ outcome, jumlah: 4000, time: '15:00' })
  expect(await undo()).toBeNull()
  expect(app.data.temuJanji.get(id)).toEqual(before)
})

test.each(['selesai', 'tidak-hadir'] as const)('a %s cannot be moved to a start time still to come until it is cleared', async (outcome) => {
  const app = await open(malaysia('2026-12-15 15:00'))
  await book(app)
  const { id } = await onlyOne(app)
  await saved(mark(app, id, outcome))
  const before = app.data.temuJanji.get(id)

  for (const when of [{ time: '15:01' }, { date: '2026-12-16', time: '08:00' }, { date: '2027-01-01' }]) {
    expect(await edit(app, id, { ...when, pelanggan: AMINAH })).toEqual({ problem: 'has-outcome' })
    expect(app.data.temuJanji.get(id)).toEqual(before)
  }
  expect(await countsByName()).toEqual({ 'Budi Contoh': 1 })

  await saved(edit(app, id, { date: '2026-11-30' }))
  expect(app.data.temuJanji.get(id)).toMatchObject({ date: '2026-11-30', outcome })
  await saved(mark(app, id, null))
  await saved(edit(app, id, { date: '2027-01-01' }))
  expect(app.data.temuJanji.get(id)).toMatchObject({ date: '2027-01-01', outcome: null })
})

test('a move refused for an outcome that another device recorded shows that outcome, so that it can be cleared', async () => {
  const [phone, tablet] = [await open(malaysia('2026-12-15 15:00')), await open(malaysia('2026-12-15 15:00'))]
  await book(phone)
  const shown = await onlyOne(phone)
  await saved(mark(tablet, shown.id, 'selesai'))

  const moved = edited(shown, { date: '2027-01-01' })
  expect(await phone.data.temuJanji.edit(shown.id, moved)).toEqual({ problem: 'has-outcome' })

  await expect.poll(() => phone.data.temuJanji.get(shown.id)).toMatchObject({ outcome: 'selesai' })
})

test('a Batal can be moved to a time still to come, and stays Batal', async () => {
  const app = await open()
  await book(app)
  const { id } = await onlyOne(app)
  await saved(mark(app, id, 'batal'))

  await saved(edit(app, id, { date: '2027-01-01' }))

  expect(app.data.temuJanji.get(id)).toMatchObject({ date: '2027-01-01', bilangan: 1, outcome: 'batal' })
})

test('a deletion of one with an outcome is undone together with its outcome', async () => {
  const app = await open()
  await book(app)
  const { id } = await onlyOne(app)
  await saved(mark(app, id, 'batal'))
  const undo = await saved(app.data.temuJanji.remove(id))

  expect(await undo()).toBeNull()

  expect(await outcomeOf(id)).toBe('batal')
})
