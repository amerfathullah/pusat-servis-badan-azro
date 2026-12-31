import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { DataLayer } from '../data/data-layer.ts'
import type { LoadProblem } from '../data/reading.ts'
import { useChanges } from './Saves.tsx'
import { useOnReturn } from './useOnReturn.ts'

/** Every Pelanggan, read from the database once and then kept in step with the changes on this device. */
export function usePelangganList(data: DataLayer) {
  const list = useSyncExternalStore(data.pelanggan.subscribe, data.pelanggan.list)
  const [problem, setProblem] = useState<LoadProblem | null>(null)

  // Not the whole list each time: the free plan limits how many records are read in a day.
  const load = useCallback(() => void data.pelanggan.load().then(setProblem), [data])
  // After a change too, because one whose answer was lost may or may not be in the list.
  const changes = useChanges()
  useEffect(load, [load, changes])
  useOnReturn(load)

  /** Reads the whole list, to see changes from other devices. */
  const reload = async () => setProblem(await data.pelanggan.reload())
  return { list, problem, load, reload }
}
