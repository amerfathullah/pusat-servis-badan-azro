import { useCallback, useEffect, useRef, useState } from 'react'
import type { DataLayer } from '../data/data-layer.ts'
import type { LoadProblem } from '../data/reading.ts'
import type { ServisList } from '../data/servis.ts'
import { useChanges } from './Saves.tsx'
import { useOnReturn } from './useOnReturn.ts'

/** The list of Servis, loaded on opening, on return to the app and after every change. */
export function useServisList(data: DataLayer) {
  const changes = useChanges()
  const [list, setList] = useState<ServisList | null>(null)
  const [problem, setProblem] = useState<LoadProblem | null>(null)
  /** The value of `changes` that the latest load answers. */
  const [loadedFor, setLoadedFor] = useState(changes)
  const latestLoad = useRef(0)

  const reload = useCallback(() => {
    const load = ++latestLoad.current
    return data.servis.load().then((loaded) => {
      // A slower, older answer must not replace a newer one.
      if (load !== latestLoad.current) return
      setLoadedFor(changes)
      setProblem(loaded.problem)
      if (loaded.problem === null) setList(loaded)
    })
  }, [data, changes])

  useEffect(() => void reload(), [reload])
  useOnReturn(reload)

  return { list, problem, outdated: loadedFor !== changes, reload }
}
