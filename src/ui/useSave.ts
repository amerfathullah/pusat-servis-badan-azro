import { useState } from 'react'
import type { SaveProblem, SaveResult } from '../data/saving.ts'
import { useOfferUndo } from './Undo.tsx'

/**
 * Saves a change, then offers Undur. While `saving`, disable whatever started
 * it, so that a second tap does not save twice. Show `problem` with
 * SAVE_PROBLEMS and keep what was typed.
 */
export function useSave(onChanged: () => Promise<void>) {
  const offerUndo = useOfferUndo()
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<SaveProblem | null>(null)

  /** Resolves to whether the change was saved. */
  async function save(change: () => Promise<SaveResult>, message: string): Promise<boolean> {
    setSaving(true)
    setProblem(null)
    const result = await change()
    setProblem(result.problem)
    if (result.problem === null) offerUndo({ message, undo: result.undo, onChanged })
    if (result.problem === null || result.problem === 'unsure') await onChanged()
    setSaving(false)
    return result.problem === null
  }

  return { saving, problem, save }
}
