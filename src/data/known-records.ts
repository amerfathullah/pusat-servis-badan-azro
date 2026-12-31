import type { DocumentData } from 'firebase/firestore'

/** Taken before asking the database, so that a late answer can be told from a newer one. */
interface Question {
  about: ReadonlyMap<string, unknown>
  askedAt: number
}

/** Some of the records, such as those of one month, that the database is asked about together. */
export interface Part<T> {
  name: string
  covers: (value: T) => boolean
}

interface Known<T> {
  /** Null once the record is gone, undefined when it left the part it was in: moved, or gone. */
  value: T | null | undefined
  version: number
  learntAt: number
}

/** The name of the part that holds every record. */
const ALL = ''

/**
 * Keeps records in memory, so that a list is read from the database once and
 * then follows the changes made on this device. Answers can arrive late or out
 * of order: the version stored with each record decides which one is newer.
 */
export function createKnownRecords<T>({ read, order }: { read: (id: string, data: DocumentData) => T; order: (a: T, b: T) => number }) {
  const listeners = new Set<() => void>()
  let records = new Map<string, Known<T>>()
  let time = 0
  /** The names of the parts that were read. */
  let partsRead = new Set<string>()
  let list: T[] = []

  function announce() {
    const values = [...records.values()].map(({ value }) => value).filter((value) => value !== null && value !== undefined)
    list = values.sort(order)
    listeners.forEach((listener) => listener())
  }

  function learn(id: string, data: DocumentData | null) {
    const known = records.get(id)
    // Every change gives a higher version, so this is no news, and must not make a later answer that it is gone look old.
    if (known?.value && data?.versi === known.version) return
    records.set(id, { value: data && read(id, data), version: data?.versi ?? 0, learntAt: ++time })
  }

  /** Whether an answer may be older than what is already known. */
  function isOlder(question: Question, id: string, data: DocumentData | null) {
    const known = records.get(id)
    if (!known) return false
    // A record mostly leaves a part by changing, so what is not newer is out of date, unless it was asked for since.
    // That it is gone is news.
    if (known.value === undefined) {
      return data !== null && (data.versi < known.version || (data.versi === known.version && known.learntAt > question.askedAt))
    }
    if (!data || known.value === null) return known.learntAt > question.askedAt
    return data.versi < known.version
  }

  /**
   * Takes in an answer that names every record of a part. What it leaves out is `missing` from there, unless something
   * newer is known. Either way its id is given back.
   */
  function learnList(question: Question, { name, covers }: Part<T>, answer: Map<string, DocumentData>, missing: null | undefined): string[] {
    if (question.about !== records) return []
    const leftOut: string[] = []
    for (const [id, data] of answer) {
      if (!isOlder(question, id, data)) learn(id, data)
    }
    for (const [id, { value, version }] of records) {
      if (value === null || value === undefined || answer.has(id) || !covers(value)) continue
      leftOut.push(id)
      if (!isOlder(question, id, null)) records.set(id, { value: missing, version, learntAt: ++time })
    }
    partsRead.add(name)
    announce()
    return leftOut
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    /** Every known record in order, or null until all those of the named part, or simply all, have been read. */
    list: (part = ALL) => (partsRead.has(part) ? list : null),

    /** Null when the record is gone, undefined when it has to be asked for. */
    get: (id: string): T | null | undefined => records.get(id)?.value,

    ask: (): Question => ({ about: records, askedAt: ++time }),

    /** The database answered with every record there is. */
    learnAll: (question: Question, answer: Map<string, DocumentData>) =>
      learnList(question, { name: ALL, covers: () => true }, answer, null),

    /**
     * The database answered with every record of one part. It says nothing about any other. So those that seemed to be
     * in this part but were left out, whose ids it gives back, have to be asked for to know what they are now.
     */
    learnPart: (question: Question, part: Part<T>, answer: Map<string, DocumentData>) =>
      learnList(question, part, answer, undefined),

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
      partsRead = new Set()
      announce()
    },
  }
}
