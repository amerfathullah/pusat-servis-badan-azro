import { useCallback, useEffect, useState } from 'react'
import type { LoadProblem } from '../data/reading.ts'
import { useOnReturn } from './useOnReturn.ts'

/**
 * Reads this one record on opening and on return, because the list may be hours
 * old. Until it is `checked`, an edit could undo a change from another device.
 */
export function useNewestDetails(list: { open: (id: string) => Promise<LoadProblem | null> }, id: string) {
  const [problem, setProblem] = useState<LoadProblem | null>(null)
  const [checked, setChecked] = useState(false)

  const read = useCallback(
    () =>
      void list.open(id).then((problem) => {
        setProblem(problem)
        setChecked(problem === null)
      }),
    [list, id],
  )
  const check = useCallback(() => {
    setChecked(false)
    read()
  }, [read])

  useEffect(read, [read])
  useOnReturn(check)
  return { problem, checked, check }
}
