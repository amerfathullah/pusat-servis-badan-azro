import { collection, doc, getDocFromServer, getDocsFromServer, type DocumentData, type DocumentReference, type Firestore } from 'firebase/firestore'
import { parsePhone, phoneSearch } from '../phone.ts'
import { createKnownRecords } from './known-records.ts'
import { askingAnew, type LoadProblem } from './reading.ts'
import { isOffline, isRefusal, SaveError, type RecordChange, type SaveProblem, type SaveResult, type Saving } from './saving.ts'

/** The answers to "Dari mana anda mengetahui tentang kami?", in the order they are offered. */
export const TINJAUAN = {
  tiktok: 'TikTok',
  facebook: 'Facebook',
  whatsapp: 'WhatsApp',
  'kawan-keluarga': 'Kawan/Keluarga',
  'lalu-di-kedai': 'Lalu di kedai',
  'lain-lain': 'Lain-lain',
} as const
export type Tinjauan = keyof typeof TINJAUAN

/** Null means it was not given. There is always a name or a phone number. */
export interface Pelanggan {
  id: string
  name: string | null
  /** In the stored form of src/phone.ts. It belongs to this Pelanggan only. */
  phone: string | null
  address: string | null
  notes: string | null
  tinjauan: Tinjauan | null
  /** Visits from before this app, which later count towards Kali Servis. */
  earlierVisits: number
}

export type PelangganDetails = Omit<Pelanggan, 'id'>

/** What the Pemilik enters for a Pelanggan. */
export type TypedPelanggan = Record<Exclude<keyof PelangganDetails, 'tinjauan'>, string> & Pick<Pelanggan, 'tinjauan'>

export const LONGEST = { name: 100, address: 300, notes: 1000 }
export const MOST_EARLIER_VISITS = 9999

/** When the number is taken, `holder` is the Pelanggan who has it. */
export type SavePelangganResult = SaveResult | { problem: 'taken'; holder: Pelanggan }

export function createPelangganList({ db, saving, onRefusal }: { db: Firestore; saving: Saving; onRefusal: () => Promise<void> }) {
  const records = collection(db, 'pelanggan')
  /** One record for each number in use, named by the number, that says who has it. A transaction cannot search. */
  const numbers = collection(db, 'nomborTelefon')
  const known = createKnownRecords({ read: readPelanggan, order: inListOrder })
  const readAll = askingAnew(() => getDocsFromServer(records))
  let firstLoad: Promise<LoadProblem | null> | null = null
  /** Records that may differ from what is known, and are still to be read again. */
  let doubtful = new Set<string>()

  async function problemAfter(error: unknown): Promise<LoadProblem> {
    if (isRefusal(error)) await onRefusal()
    return isOffline(error) ? 'offline' : 'failed'
  }

  async function reload(): Promise<LoadProblem | null> {
    const question = known.ask()
    try {
      const { docs } = await readAll()
      known.learnAll(question, new Map(docs.map((record) => [record.id, record.data()])))
      return null
    } catch (error) {
      return problemAfter(error)
    }
  }

  /** The first call reads every Pelanggan. After that, only the few records in doubt. */
  async function load(): Promise<LoadProblem | null> {
    if (!known.list()) {
      const loading = (firstLoad ??= reload())
      const problem = await loading
      if (firstLoad === loading) firstLoad = null
      return problem
    }
    await Promise.all([...doubtful].map(open))
    return null
  }

  /** Reads one Pelanggan, who can then be found with `get`. */
  async function open(id: string): Promise<LoadProblem | null> {
    const question = known.ask()
    try {
      const record = await getDocFromServer(doc(records, id))
      known.learnOne(question, id, record.data() ?? null)
      doubtful.delete(id)
      return null
    } catch (error) {
      return problemAfter(error)
    }
  }

  /** After these problems, the database may hold something else than what is known here. */
  function recheckAfter(problem: SaveProblem | null, id: string) {
    if (problem !== 'unsure' && problem !== 'changed' && problem !== 'missing') return
    doubtful.add(id)
    void open(id)
  }

  async function save(record: DocumentReference, details: PelangganDetails, isNew: boolean): Promise<SavePelangganResult> {
    const question = known.ask()
    let holder: Pelanggan | null = null
    const result = await saving.saveRecords(
      async (read) => {
        const current = await read(record)
        if (!current && !isNew) throw new SaveError('missing')
        const changes: RecordChange[] = [{ record, next: { ...current, ...toFields(details) } }]
        const oldNumber: string | null = current?.telefon ?? null
        if (details.phone !== oldNumber) {
          if (details.phone) {
            const inUse = await read(doc(numbers, details.phone))
            if (inUse) {
              const found = await read(doc(records, inUse.pelanggan))
              holder = found && readPelanggan(inUse.pelanggan, found)
              throw new SaveError('taken')
            }
            changes.push({ record: doc(numbers, details.phone), next: { pelanggan: record.id } })
          }
          if (oldNumber) changes.push({ record: doc(numbers, oldNumber), next: null, whenChanged: 'taken' })
        }
        return changes
      },
      (written) => {
        for (const { record, data } of written) {
          if (record.parent.id === records.id) known.learnWritten(question, record.id, data)
        }
      },
    )
    recheckAfter(result.problem, record.id)
    if (result.problem === 'taken' && holder) return { problem: 'taken', holder }
    if (result.problem !== null) return result
    return {
      problem: null,
      undo: async () => {
        const problem = await result.undo()
        recheckAfter(problem, record.id)
        return problem
      },
    }
  }

  return {
    subscribe: known.subscribe,
    /** Every Pelanggan by name, then those known only by number. Null until loaded. */
    list: known.list,
    /** Null when the Pelanggan is gone, undefined when not read yet. */
    get: known.get,
    /** Makes sure the list is there. Safe to call often: it reads the whole list only once. */
    load,
    /** Reads every Pelanggan, to see changes from other devices. Resolves to what went wrong, or null. */
    reload,
    open,
    add: (details: PelangganDetails) => save(doc(records), details, true),
    edit: (id: string, details: PelangganDetails) => save(doc(records, id), details, false),
    /** For when another person may use this device next. */
    forget() {
      firstLoad = null
      doubtful = new Set()
      known.forget()
    },
  }
}

/** Turns what was typed into a Pelanggan, or says which fields are `wrong`. firestore.rules has the same limits. */
export function parsePelanggan(typed: TypedPelanggan) {
  const details: PelangganDetails = {
    name: typed.name.trim().replace(/\s+/g, ' ') || null,
    phone: parsePhone(typed.phone),
    address: typed.address.trim() || null,
    notes: typed.notes.trim() || null,
    tinjauan: typed.tinjauan,
    earlierVisits: Number(typed.earlierVisits),
  }
  const wrong: Partial<Record<keyof PelangganDetails, 'missing' | 'unusable'>> = {}
  if (!details.name && !typed.phone.trim()) wrong.name = 'missing'
  if (typed.phone.trim() && !details.phone) wrong.phone = 'unusable'
  for (const field of ['name', 'address', 'notes'] as const) {
    if ((details[field]?.length ?? 0) > LONGEST[field]) wrong[field] = 'unusable'
  }
  if (!/^\d*$/.test(typed.earlierVisits.trim()) || details.earlierVisits > MOST_EARLIER_VISITS) wrong.earlierVisits = 'unusable'
  return { wrong, details: Object.keys(wrong).length > 0 ? null : details }
}

/** Those whose name or phone number holds what was typed, in the same order. */
export function searchPelanggan(list: Pelanggan[], typed: string): Pelanggan[] {
  const words = typed.trim().replace(/\s+/g, ' ').toLowerCase()
  const hasNumber = phoneSearch(typed)
  return list.filter(({ name, phone }) => name?.toLowerCase().includes(words) || (phone && hasNumber?.(phone)) || words === '')
}

function readPelanggan(id: string, data: DocumentData): Pelanggan {
  return {
    id,
    name: data.nama,
    phone: data.telefon,
    address: data.alamat,
    notes: data.catatan,
    tinjauan: data.tinjauan,
    earlierVisits: data.kaliSebelum,
  }
}

function toFields({ name, phone, address, notes, tinjauan, earlierVisits }: PelangganDetails) {
  return { nama: name, telefon: phone, alamat: address, catatan: notes, tinjauan, kaliSebelum: earlierVisits }
}

const inWords = new Intl.Collator('ms')

function inListOrder(a: Pelanggan, b: Pelanggan) {
  if (a.name === null || b.name === null) {
    return Number(a.name === null) - Number(b.name === null) || inWords.compare(a.phone ?? '', b.phone ?? '')
  }
  return inWords.compare(a.name, b.name) || inWords.compare(a.phone ?? '', b.phone ?? '') || (a.id < b.id ? -1 : 1)
}
