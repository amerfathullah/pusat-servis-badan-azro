import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { SaveProblem, SaveResult, Undo } from '../data/saving.ts'
import { SaveProblemMessage } from './SaveProblemMessage.tsx'

const TOAST_MS = 8_000
const UNDUR = 'undur'
/** After these, the stored records are not what the screens last loaded. */
const TELLS_OF_CHANGES: SaveProblem[] = [
  'unsure',
  'changed',
  'saved-before',
  'servis-gone',
  'pelanggan-gone',
  'undo-pelanggan-gone',
  'servis-used',
  'pelanggan-used',
]

/** Which part of the screen saved last, and how it went. */
interface Attempt {
  owner: string
  outcome: 'saving' | 'saved' | SaveProblem
}

/** Says what was just done or what went wrong, and may offer Undur. */
type Toast = { message: string; undo?: Undo } | { problem: SaveProblem; undo?: Undo }

interface Saves {
  attempt: Attempt | null
  /** Goes up whenever stored records may have changed. */
  changes: number
  save: (owner: string, change: () => Promise<SaveResult>, message: string) => Promise<boolean>
  /** Marks a part of the screen as able to show its own problem, until the returned function runs. */
  watch: (owner: string) => () => void
}

const SavesContext = createContext<Saves | null>(null)

/**
 * Sits around every screen and makes one change at a time. So only the latest
 * change offers Undur, and both Undur and a failure are still seen when the
 * Pemilik has moved to another screen.
 */
export function SavesProvider({ children }: { children: ReactNode }) {
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const [changes, setChanges] = useState(0)
  const [toast, setToast] = useState<Toast | null>(null)
  const running = useRef(false)
  const watching = useRef(new Set<string>())
  const saving = attempt?.outcome === 'saving'
  const undoing = saving && attempt.owner === UNDUR

  async function run<Result>(owner: string, action: () => Promise<Result>, problemIn: (result: Result) => SaveProblem | null) {
    running.current = true
    setAttempt({ owner, outcome: 'saving' })
    const result = await action()
    const problem = problemIn(result)
    running.current = false
    setAttempt({ owner, outcome: problem ?? 'saved' })
    if (problem === null || TELLS_OF_CHANGES.includes(problem)) setChanges((count) => count + 1)
    return result
  }

  async function save(owner: string, change: () => Promise<SaveResult>, message: string) {
    if (running.current) return false
    const result = await run(owner, change, ({ problem }) => problem)
    if (result.problem === null) setToast({ message, undo: result.undo })
    else if (!watching.current.has(owner)) setToast({ problem: result.problem })
    // This change may be the latest one, so the earlier Undur no longer is.
    else if (result.problem === 'unsure') setToast(null)
    return result.problem === null
  }

  async function undoWith(undo: Undo) {
    if (running.current) return
    const problem = await run(UNDUR, undo, (result) => result)
    if (problem === null) setToast({ message: 'Perubahan telah diundurkan.' })
    else setToast(problem === 'offline' || problem === 'failed' ? { problem, undo } : { problem })
  }

  const watch = useCallback((owner: string) => {
    const owners = watching.current
    owners.add(owner)
    return () => void owners.delete(owner)
  }, [])

  // A problem stays until it is read.
  const goesAway = toast !== null && !('problem' in toast) && !undoing
  useEffect(() => {
    if (!goesAway) return
    const timer = setTimeout(() => setToast(null), TOAST_MS)
    return () => clearTimeout(timer)
  }, [goesAway, toast])

  return (
    <SavesContext value={{ attempt, changes, save, watch }}>
      {children}
      {/* Always present, because screen readers only announce what is added to a region they already know. */}
      <div className="toast-area" aria-live="polite">
        {toast && (
          <div className="toast">
            {'problem' in toast ? <SaveProblemMessage problem={toast.problem} /> : <p>{toast.message}</p>}
            {toast.undo && (
              <button type="button" className="button-outline" onClick={() => undoWith(toast.undo!)} disabled={saving}>
                {undoing ? 'Mengundurkan…' : 'Undur'}
              </button>
            )}
            {'problem' in toast && (
              <button type="button" className="button-outline" onClick={() => setToast(null)} disabled={undoing}>
                Tutup
              </button>
            )}
          </div>
        )}
      </div>
    </SavesContext>
  )
}

function useSaves() {
  const saves = useContext(SavesContext)
  if (!saves) throw new Error('This needs a SavesProvider around it.')
  return saves
}

/** A number that goes up whenever stored records may have changed, so that a screen can load them again. */
export const useChanges = () => useSaves().changes

/**
 * Saves a change, then offers Undur. Disable whatever saves while `busy`, and
 * show `problem` with SaveProblemMessage beside what was typed. A part that may
 * be gone by then does not show it: with `showsProblem` false, the message over
 * the page tells what went wrong.
 */
export function useSave({ showsProblem = true } = {}) {
  const owner = useId()
  const { attempt, save, watch } = useSaves()
  useEffect(() => (showsProblem ? watch(owner) : undefined), [showsProblem, watch, owner])
  const outcome = attempt?.owner === owner ? attempt.outcome : 'saved'

  return {
    /** Something in the app is being saved. */
    busy: attempt?.outcome === 'saving',
    /** It is this. */
    saving: outcome === 'saving',
    /** What went wrong here, until something is saved again anywhere. */
    problem: outcome === 'saving' || outcome === 'saved' ? null : outcome,
    /** Resolves to whether the change was saved. */
    save: (change: () => Promise<SaveResult>, message: string) => save(owner, change, message),
  }
}
