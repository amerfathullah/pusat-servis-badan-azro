import { useSyncExternalStore } from 'react'
import type { DataLayer } from '../data/data-layer.ts'
import { momentOf, type DateAndTime } from '../dates.ts'

/** The date and time in Malaysia, to the minute and kept right while the app stays open. */
export function useNow(data: DataLayer): DateAndTime {
  // As text, because React compares it with the last one.
  const [date = '', time = ''] = useSyncExternalStore(everyFewSeconds, () => momentOf(data.now())).split(' ')
  return { date, time }
}

/** Today's date as 2026-12-31, kept right when the app stays open past midnight. */
export function useToday(data: DataLayer): string {
  return useSyncExternalStore(everyFewSeconds, () => data.now().date)
}

/** Often enough to see each new minute soon after it starts. Nothing is drawn again until then. */
function everyFewSeconds(onChange: () => void) {
  const timer = setInterval(onChange, 5_000)
  document.addEventListener('visibilitychange', onChange)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onChange)
  }
}
