import { collection, doc, getDocsFromServer, type DocumentData, type DocumentSnapshot, type Firestore } from 'firebase/firestore'
import { parseRinggit } from '../money.ts'
import { isOffline, isRefusal, SaveError, type SaveResult, type Saving } from './saving.ts'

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
    /** The names of the original Servis that are hidden, each of which makes the package unavailable. */
    hiddenServis: string[]
  }
}

export type LoadProblem = 'offline' | 'failed'

export const PAKEJ_PENUH = 'pakej-penuh'

/** What the list starts with, in the order it is shown. firestore.rules refuses to delete these. */
const ORIGINALS = new Map([
  ['urutan-seluruh-badan', { nama: 'Urutan Seluruh Badan', harga: 5000, tempoh: 60 }],
  ['urutan-refleksologi', { nama: 'Urutan Refleksologi', harga: 5000, tempoh: 60 }],
  ['bekam', { nama: 'Bekam', harga: 5000, tempoh: 60 }],
  ['sauna', { nama: 'Sauna', harga: 5000, tempoh: 60 }],
  [PAKEJ_PENUH, { nama: 'Pakej Penuh', harga: 15000, tempoh: 180 }],
])
const ORIGINAL_IDS = [...ORIGINALS.keys()]

export function createServisList({ db, saving, onRefusal }: { db: Firestore; saving: Saving; onRefusal: () => Promise<void> }) {
  const records = collection(db, 'servis')

  /** The originals can never be deleted, so finding one means the list was already created. */
  function createStartingList() {
    return saving.change(async (transaction) => {
      const found = await Promise.all(ORIGINAL_IDS.map((id) => transaction.get(doc(records, id))))
      if (found.some((record) => record.exists())) return
      ORIGINALS.forEach((record, id) => {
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
        let found = await getDocsFromServer(records)
        if (found.empty) {
          await createStartingList()
          found = await getDocsFromServer(records)
        }
        const servis = found.docs.map(readServis).sort(inListOrder)
        return { problem: null, servis, pakejPenuh: pakejPenuhIn(servis) }
      } catch (error) {
        if (isRefusal(error)) await onRefusal()
        const offline = error instanceof SaveError ? error.problem !== 'failed' : isOffline(error)
        return { problem: offline ? 'offline' : 'failed' }
      }
    },

    add(details: ServisDetails): Promise<SaveResult> {
      return saving.saveRecord(doc(records), () => ({ ...toFields(details), tersembunyi: false }))
    },

    edit(id: string, details: ServisDetails): Promise<SaveResult> {
      return update(id, toFields(details))
    },

    /** Still listed, but no longer offered. */
    hide: (id: string) => update(id, { tersembunyi: true }),
    show: (id: string) => update(id, { tersembunyi: false }),

    remove(id: string): Promise<SaveResult> {
      return saving.saveRecord(doc(records, id), (current) => {
        if (!current) throw new SaveError('missing')
        return null
      })
    },
  }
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
    canDelete: !ORIGINALS.has(record.id),
  }
}

/** The package is always the original four, whatever they are called now. An added Servis never counts. */
function pakejPenuhIn(servis: Servis[]): ServisList['pakejPenuh'] {
  const originals = servis.filter(({ id }) => ORIGINALS.has(id))
  return {
    available: originals.every(({ hidden }) => !hidden),
    hiddenServis: originals.filter(({ id, hidden }) => hidden && id !== PAKEJ_PENUH).map(({ name }) => name),
  }
}

function toFields({ name, price, minutes }: ServisDetails) {
  return { nama: name, harga: price, tempoh: minutes }
}

/** The originals as they started, then the added ones by name. */
function inListOrder(a: Servis, b: Servis) {
  const place = ({ id }: Servis) => (ORIGINALS.has(id) ? ORIGINAL_IDS.indexOf(id) : ORIGINAL_IDS.length)
  return place(a) - place(b) || a.name.localeCompare(b.name, 'ms')
}
