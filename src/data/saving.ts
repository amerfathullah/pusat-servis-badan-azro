import { FirebaseError } from 'firebase/app'
import {
  runTransaction,
  type DocumentData,
  type DocumentReference,
  type Firestore,
  type Transaction,
} from 'firebase/firestore'

export type SaveProblem =
  /** No internet, so nothing was sent. */
  | 'offline'
  /** The connection dropped after the change was sent, so it may or may not be saved. */
  | 'unsure'
  /** The record no longer exists. */
  | 'missing'
  /** Undur only: the record has changed since. */
  | 'changed'
  /** Another Pelanggan has the phone number. */
  | 'taken'
  /** This same Temu Janji was saved by an earlier try whose answer was lost. */
  | 'saved-before'
  /** A Servis or the Pelanggan chosen for a Temu Janji no longer exists. */
  | 'servis-gone'
  | 'pelanggan-gone'
  /** Undur only: the Pelanggan who would get the Temu Janji back no longer exists. */
  | 'undo-pelanggan-gone'
  /** A Temu Janji uses the Servis or the Pelanggan, so it cannot be taken away. */
  | 'servis-used'
  | 'pelanggan-used'
  /** Selesai or Tidak Hadir before the Temu Janji has started. */
  | 'not-started'
  /** A Selesai or Tidak Hadir that would move to a time still to come. */
  | 'has-outcome'
  /** Anything else. Nothing was saved. */
  | 'failed'

/** Restores what was there before a change. Resolves to what went wrong, or null once restored. */
export type Undo = () => Promise<SaveProblem | null>

export type SaveResult = { problem: SaveProblem } | { problem: null; undo: Undo }

export class SaveError extends Error {
  readonly problem: SaveProblem
  /** Firebase's own code, when the problem came from there. */
  readonly code: string | undefined

  constructor(problem: SaveProblem, cause?: unknown) {
    super(`Not saved: ${problem}`, { cause })
    this.problem = problem
    this.code = codeOf(cause)
  }
}

export type Saving = ReturnType<typeof createSaving>

const ATTEMPTS = 5

export function createSaving({ db, onRefusal }: { db: Firestore; onRefusal: () => Promise<void> }) {
  /**
   * Every change goes through here. A transaction saves completely or not at
   * all, and fails without internet instead of being queued. Read before
   * writing: a lost connection is then found before anything is sent.
   */
  async function change<T>(update: (transaction: Transaction) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      let sent = false
      try {
        return await runTransaction(
          db,
          async (transaction) => {
            const result = await update(transaction)
            sent = true
            return result
          },
          // Firebase would also repeat a change whose answer was lost, and so could make it twice.
          { maxAttempts: 1 },
        )
      } catch (error) {
        if (error instanceof SaveError) throw error
        // The access rules can also refuse a change that lost a race, because its versions or Bilangan are
        // then out of date. The next try reads the newer records. A refused read means access is gone.
        const mayHaveLostRace = isRefusal(error) && sent
        if ((canRepeat(error) || mayHaveLostRace) && attempt < ATTEMPTS) {
          await new Promise((resolve) => setTimeout(resolve, Math.random() * 200 * attempt))
          continue
        }
        // The record may be badly formed, or access may be gone. Only a read tells which.
        if (isRefusal(error)) await onRefusal()
        throw new SaveError(problemAfter(error, sent), error)
      }
    }
  }

  /**
   * Makes a change that names every record it writes. Browsers can send a change twice by themselves. The access rules
   * refuse the second one, although the first was saved. So a next try first looks whether the last one was, because
   * it would otherwise take its own change for one from another device.
   */
  async function changeRecords<Written extends WrittenRecord>(
    update: (transaction: Transaction, read: ReadRecord) => Promise<Written[]>,
  ): Promise<Written[]> {
    let tried: Written[] | null = null
    return change(async (transaction) => {
      const read = readOnce(transaction)
      if (tried) {
        const found = await Promise.all(tried.map(({ record }) => read(record)))
        if (tried.every(({ data }, index) => holdsSame(found[index] ?? null, data))) return tried
      }
      tried = await update(transaction, read)
      return tried
    })
  }

  /**
   * Changes several records together, and offers one Undur for all of them.
   * The database keeps a version with each record, so Undur can tell whether
   * anything has changed since, whatever kind of record it is. `onWritten` hears
   * what each record holds now, after the change and again after its Undur.
   */
  async function saveRecords(
    plan: (read: ReadRecord) => Promise<RecordChange[]>,
    onWritten: (written: WrittenRecord[]) => void = () => {},
  ): Promise<SaveResult> {
    let changed: (RecordChange & WrittenRecord & { before: DocumentData | null })[]
    try {
      changed = await changeRecords(async (transaction, read) => {
        const changes = await plan(read)
        const before = await Promise.all(changes.map(({ record }) => read(record)))
        return changes.map((change, index) => {
          const current = before[index] ?? null
          return { ...change, before: current, data: write(transaction, change.record, current, change.next) }
        })
      })
    } catch (error) {
      return { problem: problemOf(error) }
    }
    onWritten(changed)

    async function undo() {
      const undoable = changed.filter((change) => change.undo !== 'keep')
      try {
        const restored = await changeRecords(async (transaction, read) => {
          const current = await Promise.all(undoable.map(({ record }) => read(record)))
          const next = undoable.map(({ before, data, undo, whenChanged = 'changed' }, index) => {
            const now = current[index] ?? null
            if (typeof undo === 'function') return undo(now)
            if (now?.versi !== data?.versi) throw new SaveError(whenChanged)
            return before
          })
          return undoable.map(({ record, before }, index) => ({
            record,
            data: write(transaction, record, current[index] ?? null, next[index] ?? null, before?.versi),
          }))
        })
        onWritten(restored)
        return null
      } catch (error) {
        return problemOf(error)
      }
    }
    return { problem: null, undo }
  }

  /** Changes one record, or removes it when `next` returns null, and offers Undur. */
  function saveRecord(record: DocumentReference, next: (current: DocumentData | null) => DocumentData | null) {
    return saveRecords(async (read) => [{ record, next: next(await read(record)) }])
  }

  return { change, saveRecords, saveRecord }
}

export type ReadRecord = (record: DocumentReference) => Promise<DocumentData | null>

export interface RecordChange {
  record: DocumentReference
  /** What the record will hold. Null removes it, and exactly what was read leaves it alone. */
  next: DocumentData | null
  /** What Undur says when this record has changed since. The first one that has changed decides. */
  whenChanged?: SaveProblem
  /**
   * What Undur does, when it is not to put back what was there before: leave
   * the record as it is, or turn what it holds by then into what it will hold.
   */
  undo?: 'keep' | ((current: DocumentData | null) => DocumentData | null)
}

export interface WrittenRecord {
  record: DocumentReference
  /** Null once removed. */
  data: DocumentData | null
}

/** Reads each record at most once, however often it is asked for. */
function readOnce(transaction: Transaction): ReadRecord {
  const found = new Map<string, Promise<DocumentData | null>>()
  return (record) => {
    const reading = found.get(record.path) ?? transaction.get(record).then((snapshot) => snapshot.data() ?? null)
    found.set(record.path, reading)
    return reading
  }
}

function write(
  transaction: Transaction,
  record: DocumentReference,
  current: DocumentData | null,
  data: DocumentData | null,
  /** For a record that Undur brings back. */
  lastVersion: number = 0,
) {
  if (data === current) return current
  if (!data) {
    transaction.delete(record)
    return null
  }
  const next = { ...data, versi: (current?.versi ?? lastVersion) + 1 }
  transaction.set(record, next)
  return next
}

/** Whether both hold the same. The database gives fields back in an order of its own. */
function holdsSame(a: DocumentData | null, b: DocumentData | null) {
  const inOrder = (_name: string, value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort()) : value
  return JSON.stringify(a, inOrder) === JSON.stringify(b, inOrder)
}

function problemOf(error: unknown): SaveProblem {
  return error instanceof SaveError ? error.problem : 'failed'
}

function codeOf(error: unknown) {
  return error instanceof FirebaseError ? error.code : undefined
}

/** Another device got there first, or the sign-in needed renewing. Nothing was saved. */
function canRepeat(error: unknown) {
  return ['aborted', 'failed-precondition', 'already-exists', 'unauthenticated'].includes(codeOf(error) ?? '')
}

export function isRefusal(error: unknown) {
  return ['permission-denied', 'unauthenticated'].includes(codeOf(error) ?? '')
}

export function isOffline(error: unknown) {
  // The second comes from renewing the sign-in, which happens before anything is sent.
  return ['unavailable', 'auth/network-request-failed'].includes(codeOf(error) ?? '')
}

function problemAfter(error: unknown, sent: boolean): SaveProblem {
  switch (codeOf(error)) {
    case 'auth/network-request-failed':
      return 'offline'
    case 'unavailable':
    case 'deadline-exceeded':
      return sent ? 'unsure' : 'offline'
    case 'cancelled':
    case 'internal':
    case 'unknown':
      return sent ? 'unsure' : 'failed'
    default:
      return 'failed'
  }
}
