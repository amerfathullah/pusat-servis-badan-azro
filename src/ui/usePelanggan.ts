import { useSyncExternalStore } from 'react'
import type { DataLayer } from '../data/data-layer.ts'
import { titleOf } from '../data/pelanggan.ts'
import type { TemuJanji } from '../data/temu-janji.ts'

/** Who a Temu Janji is for, and what to call them, also while nothing is known about them yet. */
export function usePelanggan(data: DataLayer, temuJanji: TemuJanji) {
  const pelanggan = useSyncExternalStore(data.pelanggan.subscribe, () => data.pelanggan.get(temuJanji.pelanggan))
  return { pelanggan, title: pelanggan ? titleOf(pelanggan) : 'Pelanggan' }
}
