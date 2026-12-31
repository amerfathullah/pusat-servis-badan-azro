import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { SaveProblem, Undo } from '../data/saving.ts'
import { SAVE_PROBLEMS } from './saveProblems.ts'

const VISIBLE_MS = 8_000

interface Offer {
  /** What was just done, such as "Bekam disembunyikan." */
  message: string
  undo: Undo
  /** Runs when Undur may have changed something, so that the screen can load it again. */
  onChanged: () => unknown
}

const OfferUndo = createContext<(offer: Offer) => void>(() => {})

/** Offers Undur for the change just made. It replaces the earlier offer, so only the latest change can be undone. */
export const useOfferUndo = () => useContext(OfferUndo)

/** Sits around every screen, so that Undur stays when the Pemilik moves to another one. */
export function UndoProvider({ children }: { children: ReactNode }) {
  const [latest, setLatest] = useState<{ key: number; offer: Offer } | null>(null)
  const close = useCallback(() => setLatest(null), [])

  return (
    <OfferUndo value={(offer) => setLatest((earlier) => ({ key: (earlier?.key ?? 0) + 1, offer }))}>
      {children}
      {/* Always present, because screen readers only announce what is added to a region they already know. */}
      <div className="toast-area" aria-live="polite">
        {latest && <UndoToast key={latest.key} offer={latest.offer} onClose={close} />}
      </div>
    </OfferUndo>
  )
}

function UndoToast({ offer, onClose }: { offer: Offer; onClose: () => void }) {
  const [state, setState] = useState<'offered' | 'undoing' | 'undone' | SaveProblem>('offered')
  const problem = state === 'offered' || state === 'undoing' || state === 'undone' ? null : state
  const canUndo = state !== 'undone' && state !== 'changed' && state !== 'unsure' && state !== 'missing'
  // A problem stays until it is read.
  const goesAway = state === 'offered' || state === 'undone'

  useEffect(() => {
    if (!goesAway) return
    const timer = setTimeout(onClose, VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [goesAway, onClose])

  async function undo() {
    setState('undoing')
    const result = await offer.undo()
    setState(result ?? 'undone')
    if (result !== 'offline' && result !== 'failed') await offer.onChanged()
  }

  return (
    <div className="toast">
      {problem ? (
        <p className="attention" role="alert">
          {SAVE_PROBLEMS[problem]}
        </p>
      ) : (
        <p>{state === 'undone' ? 'Perubahan telah diundurkan.' : offer.message}</p>
      )}
      {canUndo && (
        <button type="button" className="button-outline" onClick={undo} disabled={state === 'undoing'}>
          {state === 'undoing' ? 'Mengundurkan…' : 'Undur'}
        </button>
      )}
      {problem && (
        <button type="button" className="button-outline" onClick={onClose}>
          Tutup
        </button>
      )}
    </div>
  )
}
