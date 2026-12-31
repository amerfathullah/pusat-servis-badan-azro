import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  query,
  where,
  type DocumentData,
  type DocumentReference,
  type Firestore,
  type QueryConstraint,
} from 'firebase/firestore'
import { isDate, isTime, momentOf, monthOf, type DateAndTime } from '../dates.ts'
import { parseJumlah, toRinggit } from '../money.ts'
import { createKnownRecords, type Part } from './known-records.ts'
import { parsePelanggan, type Pelanggan, type PelangganDetails, type PelangganList, type SavePelangganResult } from './pelanggan.ts'
import { choiceOf, minutesOf, totalOf, type BookedServis, type Choice, type Priced } from './pricing.ts'
import { askingAnew, loadProblemAfter, type LoadProblem } from './reading.ts'
import { SaveError, type ReadRecord, type RecordChange, type SaveProblem, type SaveResult, type Saving, type WrittenRecord } from './saving.ts'
import type { ServisRecords } from './servis.ts'

/** How a Temu Janji ended, by the value that is stored. Only the Pemilik decides it. */
export const OUTCOMES = { selesai: 'Selesai', batal: 'Batal', 'tidak-hadir': 'Tidak Hadir' } as const
export type Outcome = keyof typeof OUTCOMES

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
  /** Null until the Pemilik records it. */
  outcome: Outcome | null
}

/** What is saved for a Temu Janji. The Pelanggan is an id, or the details of someone new. */
export interface TemuJanjiDetails extends Omit<TemuJanji, 'id' | 'bilangan' | 'pelanggan' | 'outcome'> {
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

/** Every record that the database found for one part. */
interface Answer {
  part: Part<TemuJanji>
  found: Map<string, DocumentData>
}
type Search = () => Promise<Answer>

const FROM_TODAY = 'from today'
/** Those without an outcome, whatever their date. */
const UNMARKED: Part<TemuJanji> = { name: 'unmarked', covers: ({ outcome }) => outcome === null }
/** The last date that can be saved. */
const LAST_DATE = '2099-12-31'

export function createTemuJanjiList({ db, saving, pelanggan, servis, now, onRefusal }: {
  db: Firestore
  saving: Saving
  pelanggan: PelangganList
  servis: ServisRecords
  now: () => DateAndTime
  onRefusal: () => Promise<void>
}) {
  const records = collection(db, 'temuJanji')
  /** One record for each month, named as 2026-12, that holds the last Bilangan given. */
  const counters = collection(db, 'bilanganBulan')
  const known = createKnownRecords({ read: readTemuJanji, order: inTimeOrder })
  // Never the whole history: the free plan limits how many records are read in a day.
  const searchFromToday = askingAnew(() => search(datesPart(FROM_TODAY, now().date), ...between(now().date)))
  // This also finds the later ones again. Leaving those out needs a composite index, which a release does not deploy.
  const searchUnmarked = askingAnew(() => search(UNMARKED, where('hasil', '==', null)))
  /** One search for each month that was viewed and each Pelanggan whose history was. */
  const searches = new Map<string, Search>()
  /** Kept until the records change, because a screen needs the same list back while nothing has. */
  const lists = new Map<string, { from: TemuJanji[]; list: TemuJanji[] }>()
  /** The tries whose answer was lost, so that nobody knows yet whether they were saved. */
  const unsure = new Set<string>()

  async function search(part: Part<TemuJanji>, ...conditions: QueryConstraint[]): Promise<Answer> {
    const { docs } = await getDocsFromServer(query(records, ...conditions))
    return { part, found: new Map(docs.map((record) => [record.id, record.data()])) }
  }

  /**
   * Takes in what some searches find, all of it or nothing, and who each Temu Janji is for. Resolves to what went
   * wrong, or null.
   */
  async function loadParts(...searches: Search[]): Promise<LoadProblem | null> {
    const question = known.ask()
    try {
      const answers = await Promise.all(searches.map((search) => search()))
      const people = new Set(answers.flatMap(({ found }) => [...found.values()].map((data): string => data.pelanggan)))
      const problem = await openAll([...people], pelanggan.open)
      if (problem) return problem
      const leftOut = answers.flatMap(({ part, found }) => known.learnPart(question, part, found))
      // Another device moved, marked or deleted these, or they were saved before there were outcomes, which the search
      // for those without one cannot find. Other lists still need them, as they are now.
      return openAll(leftOut, open)
    } catch (error) {
      return loadProblemAfter(error, onRefusal)
    }
  }

  /** Searches for one part, always through the same search, because only that one waits for its own earlier turn. */
  function loadPart(part: Part<TemuJanji>, ...conditions: QueryConstraint[]) {
    const searching = searches.get(part.name) ?? askingAnew(() => search(part, ...conditions))
    searches.set(part.name, searching)
    return loadParts(searching)
  }

  /** The Temu Janji of one part in time order. Null until it was loaded. */
  function listIn({ name, covers }: Part<TemuJanji>): TemuJanji[] | null {
    const from = known.list(name)
    if (!from) return null
    const kept = lists.get(name)
    if (kept?.from === from) return kept.list
    const list = from.filter(covers)
    lists.set(name, { from, list })
    return list
  }

  /** Reads one Temu Janji and who it is for, which can then be found with `get`. */
  async function open(id: string): Promise<LoadProblem | null> {
    const question = known.ask()
    try {
      const record = await getDocFromServer(doc(records, id))
      const data = record.data() ?? null
      const problem = data && (await pelanggan.open(data.pelanggan))
      if (problem) return problem
      known.learnOne(question, id, data)
      return null
    } catch (error) {
      return loadProblemAfter(error, onRefusal)
    }
  }

  /** The number that comes next in the month of a date, as a change that Undur leaves alone. */
  async function planNextBilangan(read: ReadRecord, date: string): Promise<{ bilangan: number; counting: RecordChange }> {
    const counter = doc(counters, monthOf(date))
    const last = await read(counter)
    const bilangan: number = (last?.terakhir ?? 0) + 1
    // It never goes back, so an undone Temu Janji leaves a gap.
    return { bilangan, counting: { record: counter, next: { ...last, terakhir: bilangan }, undo: 'keep' } }
  }

  /** Takes in what this device wrote about any Temu Janji. */
  function learning() {
    const question = known.ask()
    return (written: WrittenRecord[]) => {
      for (const { record, data } of written) {
        if (record.parent.id === records.id) known.learnWritten(question, record.id, data)
      }
    }
  }

  /** After these problems, the database may hold something else than what is known here. */
  function recheckAfter(problem: SaveProblem | null, { id }: DocumentReference) {
    if (problem === 'unsure' || problem === 'changed' || problem === 'missing' || problem === 'has-outcome') void open(id)
  }

  /** Makes a change to a Temu Janji that was already saved. */
  async function change(record: DocumentReference, ...how: Parameters<Saving['saveRecords']>): Promise<SaveResult> {
    const result = await saving.saveRecords(...how)
    recheckAfter(result.problem, record)
    if (result.problem !== null) return result
    return {
      problem: null,
      undo: async () => {
        const problem = await result.undo()
        recheckAfter(problem, record)
        return problem
      },
    }
  }

  return {
    subscribe: known.subscribe,

    /** Those from today onwards and all without an outcome in time order, among any others that are known. Null until loaded. */
    list: () => known.list(FROM_TODAY),

    /**
     * Reads every Temu Janji from today onwards, every one without an outcome, and who each is for. Resolves to what
     * went wrong, or null. Nothing is taken in unless all of it was read, so `list` is never short of some.
     */
    load: () => loadParts(searchFromToday, searchUnmarked),

    /** Those of a month such as 2026-12, in time order. Null until that month was loaded. */
    inMonth: (month: string) => listIn(monthPart(month)),

    /** Reads every Temu Janji of one month, and nothing of any other. Resolves to what went wrong, or null. */
    loadMonth: (month: string) => loadPart(monthPart(month), ...between(...datesOf(month))),

    /** The Selesai ones of a Pelanggan in time order, for `historyOf`. Null until they were loaded. */
    servedTo: (id: string) => listIn(servedPart(id)),

    /** Reads every Selesai one of a Pelanggan, and nothing of anyone else. Resolves to what went wrong, or null. */
    loadServedTo: (id: string) => loadPart(servedPart(id), where('pelanggan', '==', id), where('hasil', '==', 'selesai')),

    /** Null when the Temu Janji is gone, undefined when it has to be opened first. */
    get: known.get,
    open,

    /** For one use of the form, however many tries it takes to save. */
    newId: () => doc(records).id,

    /** With the same id, a second try after a lost answer cannot save it twice. */
    async add(details: TemuJanjiDetails, id = doc(records).id): Promise<SavePelangganResult> {
      const learn = learning()
      const record = doc(records, id)
      const who = pelanggan.forTemuJanji(details.pelanggan)
      const result = await saving.saveRecords(
        async (read) => {
          if (await read(record)) throw new SaveError('saved-before')
          const ids = details.servis.map(({ id }) => id)
          const [{ bilangan, counting }, whoChanges, servisChanges] = await Promise.all([
            planNextBilangan(read, details.date),
            who.plan(read),
            servis.planForTemuJanji(read, ids),
          ])
          const next = { ...toFields(details), pelanggan: who.id, bilangan, ...NO_OUTCOME }
          return [...whoChanges, ...servisChanges, counting, { record, next }]
        },
        (written) => {
          who.onWritten(written)
          learn(written)
        },
      )
      return who.finish(result)
    },

    /**
     * Gives a Temu Janji these details. It keeps its Bilangan within a month, and takes the next one of another
     * month. It also keeps its outcome, so a Selesai or Tidak Hadir cannot move to a time still to come. With the
     * same `tryId`, a second try after a lost answer cannot add someone new twice, nor offer an Undur to what the
     * first try had already saved.
     */
    async edit(id: string, details: TemuJanjiDetails, tryId = doc(records).id): Promise<SavePelangganResult> {
      const learn = learning()
      const record = doc(records, id)
      const who = pelanggan.forTemuJanji(details.pelanggan, tryId)
      const result = await change(
        record,
        async (read) => {
          const current = await read(record)
          if (!current) throw new SaveError('missing')
          const isTimeChanged = details.date !== current.tarikh || details.time !== current.masa
          if (needsStart(current.hasil) && isTimeChanged && !hasStarted(details, now())) throw new SaveError('has-outcome')
          const booked = current.servis.map(({ id }: DocumentData) => id)
          const added = details.servis.map(({ id }) => id).filter((id) => !booked.includes(id))
          const isMoving = monthOf(details.date) !== monthOf(current.tarikh)
          const [taken, whoChanges, servisChanges] = await Promise.all([
            isMoving ? planNextBilangan(read, details.date) : null,
            who.plan(read, current.pelanggan),
            servis.planForTemuJanji(read, added),
          ])
          const bilangan = taken?.bilangan ?? current.bilangan
          const next = { ...NO_OUTCOME, ...current, ...toFields(details), pelanggan: who.id, bilangan }
          if (unsure.has(tryId) && isSame(readTemuJanji(id, current), readTemuJanji(id, next))) throw new SaveError('saved-before')
          return [...whoChanges, ...servisChanges, ...(taken ? [taken.counting] : []), { record, next }]
        },
        (written) => {
          who.onWritten(written)
          learn(written)
        },
      )
      if (result.problem === 'unsure') unsure.add(tryId)
      return who.finish(result)
    },

    /**
     * Records how a Temu Janji ended, or clears that with null. It must still be as it was `shown`, so that nothing
     * another device did meanwhile is overwritten.
     */
    async mark(shown: TemuJanji, outcome: Outcome | null): Promise<SaveResult> {
      const record = doc(records, shown.id)
      return change(
        record,
        async (read) => {
          const current = await read(record)
          if (!current) throw new SaveError('missing')
          if (!isSame(readTemuJanji(shown.id, current), shown)) throw new SaveError('changed')
          if (needsStart(outcome) && !hasStarted(shown, now())) throw new SaveError('not-started')
          return [{ record, next: { ...current, hasil: outcome } }]
        },
        learning(),
      )
    },

    /** Its Bilangan is not given again, and only Undur brings it back with the same one. */
    async remove(id: string): Promise<SaveResult> {
      const record = doc(records, id)
      return change(
        record,
        async (read) => {
          const current = await read(record)
          if (!current) throw new SaveError('missing')
          return [...(await pelanggan.planLeaving(read, current.pelanggan)), { record, next: null }]
        },
        learning(),
      )
    },

    /** For when another person may use this device next. */
    forget() {
      lists.clear()
      known.forget()
    },
  }
}

/** What the edit form opens with, so that nothing has to be typed again. */
export function typedFor(temuJanji: TemuJanji, pelanggan: Pelanggan | null): Omit<TypedTemuJanji, 'chosen'> & { choice: Choice } {
  const { date, time, jumlah } = temuJanji
  return {
    date,
    time,
    pelanggan,
    name: '',
    phone: '',
    choice: choiceOf(temuJanji),
    // Anything else than the booked prices, such as a discount, was meant, so it does not follow the Servis.
    jumlah: jumlah === totalOf(temuJanji) ? null : toRinggit(jumlah),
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
  const details: TemuJanjiDetails | null = usable ? { date, time, pelanggan: who, servis, pakejPenuh, jumlah: amount } : null
  return { wrong, details }
}

/** Whether an outcome is only possible once the Temu Janji has started. Batal is possible at any time. */
export const needsStart = (outcome: Outcome | null) => outcome === 'selesai' || outcome === 'tidak-hadir'

/** Whether its start time has come. */
export const hasStarted = (temuJanji: DateAndTime, now: DateAndTime) => momentOf(temuJanji) <= momentOf(now)

/** Whether it is Belum Disahkan: its session was due to end by now, and it has no outcome. This is never stored. */
function isUnconfirmed(temuJanji: TemuJanji, now: DateAndTime) {
  return temuJanji.outcome === null && momentOf(temuJanji, minutesOf(temuJanji)) <= momentOf(now)
}

/** The word that tells how a Temu Janji ended, or that nobody has said so yet. */
export type Status = (typeof OUTCOMES)[Outcome] | 'Belum Disahkan'

/** Null while it has no outcome and its session is not over. */
export function statusOf(temuJanji: TemuJanji, now: DateAndTime): Status | null {
  if (temuJanji.outcome) return OUTCOMES[temuJanji.outcome]
  return isUnconfirmed(temuJanji, now) ? 'Belum Disahkan' : null
}

/** Whether it is in the number that the month view shows for its day: it took place, or still can. */
export const countsInMonth = ({ outcome }: TemuJanji) => outcome !== 'batal' && outcome !== 'tidak-hadir'

/** Splits a list into those that are Belum Disahkan, today's others and the later ones. Other earlier ones are left out. */
export function byDay(list: TemuJanji[], now: DateAndTime) {
  const others = list.filter((temuJanji) => !isUnconfirmed(temuJanji, now))
  return {
    unconfirmed: list.filter((temuJanji) => isUnconfirmed(temuJanji, now)),
    today: others.filter(({ date }) => date === now.date),
    upcoming: others.filter(({ date }) => date > now.date),
  }
}

/** What a Pelanggan has received, from their Selesai ones in time order and the visits from before this app. */
export function historyOf(served: TemuJanji[], earlierVisits: number) {
  const newestFirst = served.toReversed()
  // Pakej Penuh needs nothing special, because its four Servis are always among those booked.
  const received = new Map<string, { id: string; name: string; times: number }>()
  for (const { id, name } of newestFirst.flatMap(({ servis }) => servis)) {
    // The newest comes first, so a Servis that was renamed goes by its newest name.
    const known = received.get(id) ?? { id, name, times: 0 }
    received.set(id, { ...known, times: known.times + 1 })
  }
  return {
    /** One for each Temu Janji, however many Servis it had. */
    kaliServis: served.length + earlierVisits,
    /** How often each Servis was received, the most first. Nothing is known about those of earlier visits. */
    received: [...received.values()].sort((a, b) => b.times - a.times || a.name.localeCompare(b.name, 'ms')),
    newestFirst,
  }
}

const servedPart = (id: string): Part<TemuJanji> => ({
  name: `served to ${id}`,
  covers: ({ pelanggan, outcome }) => pelanggan === id && outcome === 'selesai',
})

/** Every date of a month lies between these, however many it has. */
const datesOf = (month: string) => [`${month}-01`, `${month}-31`] as const
const between = (first: string, last = LAST_DATE) => [where('tarikh', '>=', first), where('tarikh', '<=', last)]
const datesPart = (name: string, first: string, last = LAST_DATE): Part<TemuJanji> => ({
  name,
  covers: ({ date }) => first <= date && date <= last,
})
const monthPart = (month: string) => datesPart(month, ...datesOf(month))

/** Opens each of these. Resolves to the first thing that went wrong, or null. */
async function openAll(ids: string[], open: (id: string) => Promise<LoadProblem | null>) {
  const problems = await Promise.all(ids.map(open))
  return problems.find((problem) => problem !== null) ?? null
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
    // Those saved before there were outcomes lack it.
    outcome: data.hasil ?? null,
  }
}

/** Stored even when there is none, because Firestore cannot search for a field that is missing. */
const NO_OUTCOME = { hasil: null }

/** Both come from `readTemuJanji`, which always writes the details in the same order. */
const isSame = (a: TemuJanji, b: TemuJanji) => JSON.stringify(a) === JSON.stringify(b)

function toFields({ date, time, servis, pakejPenuh, jumlah }: TemuJanjiDetails) {
  return { tarikh: date, masa: time, servis: servis.map(toCopy), pakejPenuh: pakejPenuh && toCopy(pakejPenuh), jumlah }
}

const readCopy = ({ id, nama, harga, tempoh }: DocumentData): BookedServis => ({ id, name: nama, price: harga, minutes: tempoh })
const toCopy = ({ id, name, price, minutes }: BookedServis) => ({ id, nama: name, harga: price, tempoh: minutes })

function inTimeOrder(a: TemuJanji, b: TemuJanji) {
  const [first, second] = [momentOf(a), momentOf(b)]
  return first < second ? -1 : first > second ? 1 : a.bilangan - b.bilangan
}
