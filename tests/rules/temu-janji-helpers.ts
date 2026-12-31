import type { Pelanggan, PelangganDetails } from '../../src/data/pelanggan.ts'
import type { SaveProblem, Undo } from '../../src/data/saving.ts'
import type { Servis } from '../../src/data/servis.ts'
import type { Outcome, TemuJanjiDetails, TemuJanji } from '../../src/data/temu-janji.ts'
import { byDay } from '../../src/data/temu-janji.ts'
import { expect } from 'vitest'
import { adminDb, openAsPemilik } from './harness.ts'

export type App = Awaited<ReturnType<typeof openAsPemilik>>

/** Noon on 15 December 2026 in Malaysia. */
export const NOON = new Date('2026-12-15T04:00:00Z')
/** A moment on the clock in Malaysia, such as 2026-12-15 14:30. */
export const malaysia = (moment: string) => new Date(`${moment.replace(' ', 'T')}:00+08:00`)
export const open = (now = NOON) => openAsPemilik({ clock: () => now })

export const NOBODY: PelangganDetails = { name: null, phone: null, address: null, notes: null, tinjauan: null, earlierVisits: 0 }
export const AMINAH = { ...NOBODY, name: 'Aminah Contoh', phone: '+60123456789' }
export const BUDI = { ...NOBODY, name: 'Budi Contoh' }

export const BEKAM: Servis = { id: 'bekam', name: 'Bekam', price: 5000, minutes: 60, hidden: false, canDelete: false }
export const DETAILS: TemuJanjiDetails = {
  date: '2026-12-15',
  time: '14:30',
  pelanggan: BUDI,
  servis: [BEKAM],
  pakejPenuh: null,
  jumlah: 5000,
}

/** Makes a change that must succeed, and gives back its Undur. */
export async function saved(change: Promise<{ problem: SaveProblem } | { problem: null; undo: Undo }>) {
  const result = await change
  if (result.problem !== null) throw new Error(`not saved: ${result.problem}`)
  return result.undo
}

/** Adds a Temu Janji. The Servis list must exist, as it does once the form has been open. */
export async function book(app: App, details: Partial<TemuJanjiDetails> = {}) {
  await app.data.servis.load()
  return saved(app.data.temuJanji.add({ ...DETAILS, ...details }))
}

/** What the edit form saves for a Temu Janji when only these details were changed. */
export function edited(temuJanji: TemuJanji, changes: Partial<TemuJanjiDetails>): TemuJanjiDetails {
  const { date, time, pelanggan, servis, pakejPenuh, jumlah } = temuJanji
  return { date, time, pelanggan, servis, pakejPenuh, jumlah, ...changes }
}

/** Changes some details of a Temu Janji, as the edit form does: its newest details are read first. */
export async function edit(app: App, id: string, changes: Partial<TemuJanjiDetails>) {
  const problem = await app.data.temuJanji.open(id)
  if (problem) throw new Error(`the Temu Janji did not load: ${problem}`)
  return app.data.temuJanji.edit(id, edited(app.data.temuJanji.get(id)!, changes))
}

/** Records an outcome, or clears it, as the screen does: from the newest details. */
export async function mark(app: App, id: string, outcome: Outcome | null) {
  const problem = await app.data.temuJanji.open(id)
  if (problem) throw new Error(`the Temu Janji did not load: ${problem}`)
  return app.data.temuJanji.mark(app.data.temuJanji.get(id)!, outcome)
}

/** The only Temu Janji there is, from today onwards. */
export async function onlyOne(app: App) {
  const [temuJanji, ...others] = await listSeenBy(app)
  if (!temuJanji || others.length > 0) throw new Error('there is not exactly one Temu Janji')
  return temuJanji
}

/** Every Temu Janji from today onwards in the database now. */
export async function listSeenBy(app: App) {
  const problem = await app.data.temuJanji.load()
  if (problem) throw new Error(`the list did not load: ${problem}`)
  // Other days that were loaded before stay known.
  return app.data.temuJanji.list()!.filter(({ date }) => date >= app.data.now().date)
}

/** A Temu Janji as a short line, so a test reads like the screen. */
export const showLine = ({ date, time, bilangan }: TemuJanji) => `${date} ${time} #${bilangan}`
export const linesSeenBy = async (app: App) => (await listSeenBy(app)).map(showLine)

/** Those that are Belum Disahkan by now, on Hari Ini as it was last loaded. */
export const unconfirmedOn = (app: App) => byDay(app.data.temuJanji.list()!, app.data.now()).unconfirmed.map(showLine)

/** Every Temu Janji of a month in the database now. */
export async function linesIn(app: App, month: string) {
  const problem = await app.data.temuJanji.loadMonth(month)
  if (problem) throw new Error(`the month did not load: ${problem}`)
  return app.data.temuJanji.inMonth(month)!.map(showLine)
}

export async function pelangganSeenBy(app: App): Promise<Pelanggan[]> {
  const problem = await app.data.pelanggan.reload()
  if (problem) throw new Error(`the list did not load: ${problem}`)
  return app.data.pelanggan.list()!
}

export async function addPelanggan(app: App, details: PelangganDetails) {
  const undo = await saved(app.data.pelanggan.add(details))
  const { id } = (await pelangganSeenBy(app)).find(({ name, phone }) => name === details.name && phone === details.phone)!
  return { id, undo }
}

export const BEDAK = { name: 'Bedak Sejuk', price: 3050, minutes: 30 }

/** Adds a Servis that could be deleted, and gives it back as the list shows it. */
export async function addServis(app: App) {
  await app.data.servis.load()
  const undo = await saved(app.data.servis.add(BEDAK))
  const list = await app.data.servis.load()
  if (list.problem) throw new Error(`the list did not load: ${list.problem}`)
  return { servis: list.servis.find(({ name }) => name === BEDAK.name)!, undo }
}

export async function servisNames(app: App) {
  const list = await app.data.servis.load()
  return list.problem === null ? list.servis.map(({ name }) => name) : list.problem
}

/** Compares the stored count of every Pelanggan with a full recalculation, and gives the counts by name. */
export async function countsByName() {
  const [people, all, counts] = await Promise.all(
    ['pelanggan', 'temuJanji', 'kiraanPelanggan'].map(async (name) => (await adminDb.collection(name).get()).docs),
  )
  const recalculated: Record<string, number> = {}
  for (const id of all!.map((temuJanji) => temuJanji.get('pelanggan'))) recalculated[id] = (recalculated[id] ?? 0) + 1
  expect(Object.fromEntries(counts!.map((count) => [count.id, count.get('temuJanji')]))).toEqual(recalculated)
  return Object.fromEntries(people!.map((person) => [person.get('nama') ?? person.get('telefon'), recalculated[person.id] ?? 0]))
}
