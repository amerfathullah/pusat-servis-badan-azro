import type { DocumentData } from 'firebase/firestore'

/** Taken before asking the database, so that a late answer can be told from a newer one. */
interface Question {
  about: ReadonlyMap<string, unknown>
  askedAt: number
}

/**
 * Keeps records in memory, so that a list is read from the database once and
 * then follows the changes made on this device. Answers can arrive late or out
 * of order: the version stored with each record decides which one is newer.
 */
export function createKnownRecords<T>({ read, order }: { read: (id: string, data: DocumentData) => T; order: (a: T, b: T) => number }) {
  const listeners = new Set<() => void>()
  /** A null value means the record is known to be gone. */
  let records = new Map<string, { value: T | null; version: number; learntAt: number }>()
  let time = 0
  let complete = false
  let list: T[] | null = null

  function announce() {
    const values = [...records.values()].map(({ value }) => value).filter((value) => value !== null)
    list = complete ? values.sort(order) : null
    listeners.forEach((listener) => listener())
  }

  function learn(id: string, data: DocumentData | null) {
    records.set(id, { value: data && read(id, data), version: data?.versi ?? 0, learntAt: ++time })
  }

  /** Whether an answer may be older than what is already known. */
  function isOlder(question: Question, id: string, data: DocumentData | null) {
    const known = records.get(id)
    if (!known) return false
    return data && known.value !== null ? data.versi < known.version : known.learntAt > question.askedAt
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    /** Every record in order, or null until all of them have been read. */
    list: () => list,

    /** Null when the record is gone, undefined when nothing is known about it. */
    get: (id: string): T | null | undefined => records.get(id)?.value,

    ask: (): Question => ({ about: records, askedAt: ++time }),

    /** The database answered with every record there is. */
    learnAll(question: Question, answer: Map<string, DocumentData>) {
      if (question.about !== records) return
      for (const id of new Set([...records.keys(), ...answer.keys()])) {
        const data = answer.get(id) ?? null
        if (!isOlder(question, id, data)) learn(id, data)
      }
      complete = true
      announce()
    },

    /** The database answered about one record. */
    learnOne(question: Question, id: string, data: DocumentData | null) {
      if (question.about !== records || isOlder(question, id, data)) return
      learn(id, data)
      announce()
    },

    /** This device changed the record. */
    learnWritten(question: Question, id: string, data: DocumentData | null) {
      if (question.about !== records || (data && data.versi < (records.get(id)?.version ?? 0))) return
      learn(id, data)
      announce()
    },

    /** Drops everything, including answers still on their way. */
    forget() {
      records = new Map()
      complete = false
      announce()
    },
  }
}
