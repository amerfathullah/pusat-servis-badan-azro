import { useSyncExternalStore } from 'react'
import type { DataLayer } from '../data/data-layer.ts'

/** Today's date as 2026-12-31, kept right when the app stays open past midnight. */
export function useToday(data: DataLayer): string {
  return useSyncExternalStore(everyMinute, () => data.now().date)
}

function everyMinute(onChange: () => void) {
  const timer = setInterval(onChange, 60_000)
  document.addEventListener('visibilitychange', onChange)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onChange)
  }
}
