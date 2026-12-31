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
        // A version check can also refuse a change that lost a race. A second try reads the newer record.
        const mayHaveLostRace = isRefusal(error) && sent && attempt === 1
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
   * Changes several records together, and offers one Undur for all of them.
   * The database keeps a version with each record, so Undur can tell whether
   * anything has changed since, whatever kind of record it is. `onWritten` hears
   * what each record holds now, after the change and again after its Undur.
   */
  async function saveRecords(
    plan: (read: ReadRecord) => Promise<RecordChange[]>,
    onWritten: (written: WrittenRecord[]) => void = () => {},
  ): Promise<SaveResult> {
    let changed: (RecordChange & { before: DocumentData | null; after: DocumentData | null })[]
    try {
      changed = await change(async (transaction) => {
        const read = readOnce(transaction)
        const changes = await plan(read)
        const before = await Promise.all(changes.map(({ record }) => read(record)))
        return changes.map((change, index) => {
          const current = before[index] ?? null
          return { ...change, before: current, after: write(transaction, change.record, change.next, current?.versi ?? 0) }
        })
      })
    } catch (error) {
      return { problem: problemOf(error) }
    }
    onWritten(changed.map(({ record, after }) => ({ record, data: after })))

    async function undo() {
      try {
        const restored = await change(async (transaction) => {
          const read = readOnce(transaction)
          const current = await Promise.all(changed.map(({ record }) => read(record)))
          changed.forEach(({ after, whenChanged = 'changed' }, index) => {
            if (current[index]?.versi !== after?.versi) throw new SaveError(whenChanged)
          })
          return changed.map(({ record, before }, index) => ({
            record,
            data: write(transaction, record, before, current[index]?.versi ?? before?.versi),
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

type ReadRecord = (record: DocumentReference) => Promise<DocumentData | null>

export interface RecordChange {
  record: DocumentReference
  /** What the record will hold. Null removes it. */
  next: DocumentData | null
  /** What Undur says when this record has changed since. The first one that has changed decides. */
  whenChanged?: SaveProblem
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

function write(transaction: Transaction, record: DocumentReference, data: DocumentData | null, lastVersion: number) {
  if (!data) {
    transaction.delete(record)
    return null
  }
  const next = { ...data, versi: lastVersion + 1 }
  transaction.set(record, next)
  return next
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
