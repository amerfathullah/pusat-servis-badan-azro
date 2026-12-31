import { collection, doc, getDocsFromServer, type DocumentData, type DocumentSnapshot, type Firestore } from 'firebase/firestore'
import { parseRinggit } from '../money.ts'
import { askingAnew, loadProblemAfter, type LoadProblem } from './reading.ts'
import { SaveError, type ReadRecord, type RecordChange, type SaveResult, type Saving } from './saving.ts'

export interface Servis {
  /** Never changes, even when the name does. */
  id: string
  name: string
  /** Whole sen. */
  price: number
  minutes: number
  hidden: boolean
  /** Only a Servis the Pemilik added can be deleted. */
  canDelete: boolean
}

/** What the Pemilik types for a Servis. */
export type ServisDetails = Pick<Servis, 'name' | 'price' | 'minutes'>

export const MAX_NAME = 100
export const MAX_MINUTES = 720

export interface ServisList {
  problem: null
  servis: Servis[]
  pakejPenuh: {
    available: boolean
    /** The names that make it unavailable: any of the original four, or the package itself. */
    hidden: string[]
  }
}

export const PAKEJ_PENUH = 'pakej-penuh'

/** What the list starts with, in the order it is shown. firestore.rules refuses to delete these. */
const STARTING_LIST = new Map([
  ['urutan-seluruh-badan', { nama: 'Urutan Seluruh Badan', harga: 5000, tempoh: 60 }],
  ['urutan-refleksologi', { nama: 'Urutan Refleksologi', harga: 5000, tempoh: 60 }],
  ['bekam', { nama: 'Bekam', harga: 5000, tempoh: 60 }],
  ['sauna', { nama: 'Sauna', harga: 5000, tempoh: 60 }],
  [PAKEJ_PENUH, { nama: 'Pakej Penuh', harga: 15000, tempoh: 180 }],
])
const STARTING_IDS = [...STARTING_LIST.keys()]
/** The Servis that Pakej Penuh is made of, whatever they are called now. */
export const ORIGINAL_FOUR = STARTING_IDS.filter((id) => id !== PAKEJ_PENUH)

export type ServisRecords = ReturnType<typeof createServisList>

export function createServisList({ db, saving, onRefusal }: { db: Firestore; saving: Saving; onRefusal: () => Promise<void> }) {
  const records = collection(db, 'servis')
  /** Marks each added Servis that was ever booked, so that it cannot be deleted. The starting list never can. */
  const used = collection(db, 'servisDigunakan')
  const readAll = askingAnew(() => getDocsFromServer(records))

  /** These can never be deleted, so finding one means the list was already created. */
  function createStartingList() {
    return saving.change(async (transaction) => {
      const found = await Promise.all(STARTING_IDS.map((id) => transaction.get(doc(records, id))))
      if (found.some((record) => record.exists())) return
      STARTING_LIST.forEach((record, id) => {
        transaction.set(doc(records, id), { ...record, tersembunyi: false, versi: 1 })
      })
    })
  }

  function update(id: string, fields: DocumentData): Promise<SaveResult> {
    return saving.saveRecord(doc(records, id), (current) => {
      if (!current) throw new SaveError('missing')
      return { ...current, ...fields }
    })
  }

  return {
    /** The list from the database. The first load ever also creates it. */
    async load(): Promise<ServisList | { problem: LoadProblem }> {
      try {
        let found = await readAll()
        if (found.empty) {
          await createStartingList()
          found = await readAll()
        }
        const servis = found.docs.map(readServis).sort(inListOrder)
        return { problem: null, servis, pakejPenuh: pakejPenuhIn(servis) }
      } catch (error) {
        return { problem: await loadProblemAfter(error, onRefusal) }
      }
    },

    add(details: ServisDetails): Promise<SaveResult> {
      const record = doc(records)
      return saving.saveRecords(async () => [
        { record, next: { ...toFields(details), tersembunyi: false } },
        { record: doc(used, record.id), next: null, undo: refuseIfUsed },
      ])
    },

    edit(id: string, details: ServisDetails): Promise<SaveResult> {
      return update(id, toFields(details))
    },

    /** Still listed, but no longer offered. */
    hide: (id: string) => update(id, { tersembunyi: true }),
    show: (id: string) => update(id, { tersembunyi: false }),

    remove(id: string): Promise<SaveResult> {
      const record = doc(records, id)
      return saving.saveRecords(async (read) => {
        const [current, mark] = await Promise.all([read(record), read(doc(used, id))])
        if (!current) throw new SaveError('missing')
        refuseIfUsed(mark)
        return [{ record, next: null }]
      })
    },

    /** The part of saving a Temu Janji that concerns the Servis added to it. Those that could be deleted no longer can. */
    async planForTemuJanji(read: ReadRecord, ids: string[]): Promise<RecordChange[]> {
      const changes = ids
        .filter((id) => !STARTING_LIST.has(id))
        .map(async (id): Promise<RecordChange> => {
          const record = doc(used, id)
          const [servis, mark] = await Promise.all([read(doc(records, id)), read(record)])
          if (!servis) throw new SaveError('servis-gone')
          return { record, next: mark ?? {}, undo: 'keep' }
        })
      return Promise.all(changes)
    },
  }
}

function refuseIfUsed(mark: DocumentData | null) {
  if (mark) throw new SaveError('servis-used')
  return mark
}

/** Turns what was typed into a Servis, or says which fields are `wrong`. firestore.rules has the same limits. */
export function parseServis(typed: Record<keyof ServisDetails, string>) {
  const name = typed.name.trim()
  const price = parseRinggit(typed.price)
  const minutes = /^\d+$/.test(typed.minutes.trim()) ? Number(typed.minutes) : 0
  const wrong: (keyof ServisDetails)[] = []
  if (!name || name.length > MAX_NAME) wrong.push('name')
  if (price === null) wrong.push('price')
  if (minutes < 1 || minutes > MAX_MINUTES) wrong.push('minutes')
  return { wrong, details: price === null || wrong.length > 0 ? null : { name, price, minutes } }
}

function readServis(record: DocumentSnapshot): Servis {
  return {
    id: record.id,
    name: record.get('nama'),
    price: record.get('harga'),
    minutes: record.get('tempoh'),
    hidden: record.get('tersembunyi'),
    canDelete: !STARTING_LIST.has(record.id),
  }
}

/** The package is always the original four, whatever they are called now. An added Servis never counts. */
function pakejPenuhIn(servis: Servis[]): ServisList['pakejPenuh'] {
  const hidden = servis.filter((entry) => STARTING_LIST.has(entry.id) && entry.hidden).map(({ name }) => name)
  return { available: hidden.length === 0, hidden }
}

function toFields({ name, price, minutes }: ServisDetails) {
  return { nama: name, harga: price, tempoh: minutes }
}

/** The starting list in its own order, then the added ones by name. */
function inListOrder(a: Servis, b: Servis) {
  const place = ({ id }: Servis) => (STARTING_LIST.has(id) ? STARTING_IDS.indexOf(id) : STARTING_IDS.length)
  return place(a) - place(b) || a.name.localeCompare(b.name, 'ms')
}
