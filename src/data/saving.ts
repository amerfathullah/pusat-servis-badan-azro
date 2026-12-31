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
   * Changes one record, or removes it when `next` returns null, and offers Undur.
   * The database keeps a version with each record, so Undur can tell whether
   * anything has changed since, whatever kind of record it is.
   */
  async function saveRecord(
    record: DocumentReference,
    next: (current: DocumentData | null) => DocumentData | null,
  ): Promise<SaveResult> {
    let before: DocumentData | null
    let after: DocumentData | null
    try {
      ;[before, after] = await change(async (transaction) => {
        const current = await readRecord(transaction, record)
        return [current, write(transaction, record, next(current), current?.versi ?? 0)]
      })
    } catch (error) {
      return { problem: problemOf(error) }
    }

    async function undo() {
      try {
        await change(async (transaction) => {
          const current = await readRecord(transaction, record)
          if (current?.versi !== after?.versi) throw new SaveError('changed')
          write(transaction, record, before, current?.versi ?? before?.versi)
        })
        return null
      } catch (error) {
        return problemOf(error)
      }
    }
    return { problem: null, undo }
  }

  return { change, saveRecord }
}

async function readRecord(transaction: Transaction, record: DocumentReference): Promise<DocumentData | null> {
  return (await transaction.get(record)).data() ?? null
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
