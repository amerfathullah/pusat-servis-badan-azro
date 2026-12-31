import { collection, doc, getDocsFromServer, query, where, type DocumentData, type Firestore } from 'firebase/firestore'
import { isDate, isTime, monthOf } from '../dates.ts'
import { parseJumlah } from '../money.ts'
import { createKnownRecords } from './known-records.ts'
import { parsePelanggan, type Pelanggan, type PelangganDetails, type PelangganList, type SavePelangganResult } from './pelanggan.ts'
import type { Priced } from './pricing.ts'
import { askingAnew, loadProblemAfter, type LoadProblem } from './reading.ts'
import { SaveError, type Saving } from './saving.ts'
import type { Servis, ServisRecords } from './servis.ts'

/** A Servis as it was when it was booked. Later changes to the Servis list never reach it. */
export type BookedServis = Pick<Servis, 'id' | 'name' | 'price' | 'minutes'>

export interface TemuJanji {
  id: string
  /** In Malaysia, in the stored forms of src/dates.ts. */
  date: string
  time: string
  /** Its number within the month of `date`. */
  bilangan: number
  /** The id of the Pelanggan. */
  pelanggan: string
  servis: BookedServis[]
  /** The package, when it applies: its price and duration then count instead of those of the original four. */
  pakejPenuh: BookedServis | null
  /** Whole sen. What is charged, whatever the list price was. */
  jumlah: number
}

/** What is saved for a new Temu Janji. The Pelanggan is an id, or the details of someone new. */
export interface NewTemuJanji extends Omit<TemuJanji, 'id' | 'bilangan' | 'pelanggan'> {
  pelanggan: string | PelangganDetails
}

/** What the Pemilik enters for a Temu Janji. */
export interface TypedTemuJanji {
  date: string
  time: string
  /** Someone chosen from the list. When null, the name and number typed are someone new. */
  pelanggan: Pelanggan | null
  name: string
  phone: string
  chosen: Priced
  /** Null until it is changed by hand, so that it follows the list price. */
  jumlah: string | null
}

/** The most Servis in one Temu Janji. firestore.rules has the same limit. */
export const MOST_SERVIS = 10

export function createTemuJanjiList({ db, saving, pelanggan, servis, now, onRefusal }: {
  db: Firestore
  saving: Saving
  pelanggan: PelangganList
  servis: ServisRecords
  now: () => { date: string }
  onRefusal: () => Promise<void>
}) {
  const records = collection(db, 'temuJanji')
  /** One record for each month, named as 2026-12, that holds the last Bilangan given. */
  const counters = collection(db, 'bilanganBulan')
  const known = createKnownRecords({ read: readTemuJanji, order: inTimeOrder })
  // Never the earlier days: the free plan limits how many records are read in a day.
  const readFromToday = askingAnew(() => getDocsFromServer(query(records, where('tarikh', '>=', now().date))))

  return {
    subscribe: known.subscribe,

    /** Those from today onwards in time order, and any earlier ones added on this device. Null until loaded. */
    list: known.list,

    /** Reads every Temu Janji from today onwards, and who each is for. Resolves to what went wrong, or null. */
    async load(): Promise<LoadProblem | null> {
      const question = known.ask()
      try {
        const { docs } = await readFromToday()
        const found = new Map(docs.map((record) => [record.id, record.data()]))
        const people = new Set([...found.values()].map((data): string => data.pelanggan))
        const problems = await Promise.all([...people].map(pelanggan.open))
        const problem = problems.find((problem) => problem !== null)
        if (problem) return problem
        known.learnAll(question, found)
        return null
      } catch (error) {
        return loadProblemAfter(error, onRefusal)
      }
    },

    /** For one new Temu Janji, however many tries it takes to save. */
    newId: () => doc(records).id,

    /** With the same id, a second try after a lost answer cannot save it twice. */
    async add(details: NewTemuJanji, id = doc(records).id): Promise<SavePelangganResult> {
      const question = known.ask()
      const record = doc(records, id)
      const counter = doc(counters, monthOf(details.date))
      const who = pelanggan.forTemuJanji(details.pelanggan)
      const result = await saving.saveRecords(
        async (read) => {
          if (await read(record)) throw new SaveError('saved-before')
          const ids = details.servis.map(({ id }) => id)
          const [last, whoChanges, servisChanges] = await Promise.all([
            read(counter),
            who.plan(read),
            servis.planForTemuJanji(read, ids),
          ])
          const bilangan: number = (last?.terakhir ?? 0) + 1
          return [
            ...whoChanges,
            ...servisChanges,
            // It never goes back, so an undone Temu Janji leaves a gap.
            { record: counter, next: { ...last, terakhir: bilangan }, undo: 'keep' },
            { record, next: { ...toFields(details), pelanggan: who.id, bilangan } },
          ]
        },
        (written) => {
          who.onWritten(written)
          for (const { record, data } of written) {
            if (record.parent.id === records.id) known.learnWritten(question, record.id, data)
          }
        },
      )
      return who.finish(result)
    },

    /** For when another person may use this device next. */
    forget: known.forget,
  }
}

/** Turns what was typed into a Temu Janji, or says which fields are `wrong`. firestore.rules has the same limits. */
export function parseTemuJanji({ date, time, pelanggan, name, phone, chosen, jumlah }: TypedTemuJanji) {
  const someoneNew = parsePelanggan({ name, phone, address: '', notes: '', tinjauan: null, earlierVisits: '' })
  const who = pelanggan?.id ?? someoneNew.details
  const amount = jumlah === null ? chosen.price : parseJumlah(jumlah)
  const { servis, pakejPenuh } = chosen

  const wrong: Partial<Record<'date' | 'time' | 'name' | 'phone' | 'servis' | 'jumlah', 'missing' | 'unusable'>> = {}
  if (!isDate(date)) wrong.date = 'unusable'
  if (!isTime(time)) wrong.time = 'unusable'
  if (!pelanggan && someoneNew.wrong.name) wrong.name = someoneNew.wrong.name
  if (!pelanggan && someoneNew.wrong.phone) wrong.phone = someoneNew.wrong.phone
  if (servis.length === 0) wrong.servis = 'missing'
  if (servis.length > MOST_SERVIS) wrong.servis = 'unusable'
  if (amount === null) wrong.jumlah = 'unusable'

  const usable = Object.keys(wrong).length === 0 && who !== null && amount !== null
  const details: NewTemuJanji | null = usable ? { date, time, pelanggan: who, servis, pakejPenuh, jumlah: amount } : null
  return { wrong, details }
}

/** Splits a list into today's and the later ones. Earlier ones are left out. */
export function byDay(list: TemuJanji[], today: string) {
  return { today: list.filter(({ date }) => date === today), upcoming: list.filter(({ date }) => date > today) }
}

function readTemuJanji(id: string, data: DocumentData): TemuJanji {
  return {
    id,
    date: data.tarikh,
    time: data.masa,
    bilangan: data.bilangan,
    pelanggan: data.pelanggan,
    servis: data.servis.map(readCopy),
    pakejPenuh: data.pakejPenuh && readCopy(data.pakejPenuh),
    jumlah: data.jumlah,
  }
}

function toFields({ date, time, servis, pakejPenuh, jumlah }: NewTemuJanji) {
  return { tarikh: date, masa: time, servis: servis.map(toCopy), pakejPenuh: pakejPenuh && toCopy(pakejPenuh), jumlah }
}

const readCopy = ({ id, nama, harga, tempoh }: DocumentData): BookedServis => ({ id, name: nama, price: harga, minutes: tempoh })
const toCopy = ({ id, name, price, minutes }: BookedServis) => ({ id, nama: name, harga: price, tempoh: minutes })

function inTimeOrder(a: TemuJanji, b: TemuJanji) {
  const when = ({ date, time }: TemuJanji) => `${date} ${time}`
  return when(a) < when(b) ? -1 : when(a) > when(b) ? 1 : a.bilangan - b.bilangan
}
