import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router'
import type { DataLayer } from '../data/data-layer.ts'
import type { LoadProblem } from '../data/reading.ts'
import { byDay } from '../data/temu-janji.ts'
import { monthOf, showDate } from '../dates.ts'
import { LoadProblemMessage } from './LoadProblemMessage.tsx'
import { MONTH } from './paths.ts'
import { useChanges } from './Saves.tsx'
import { TemuJanjiEntries } from './TemuJanjiEntries.tsx'
import { useOnReturn } from './useOnReturn.ts'
import { useToday } from './useToday.ts'

/** Today's Temu Janji, then the upcoming ones. */
export function HariIni({ data }: { data: DataLayer }) {
  const today = useToday(data)
  const list = useSyncExternalStore(data.temuJanji.subscribe, data.temuJanji.list)
  const [problem, setProblem] = useState<LoadProblem | null>(null)

  const load = useCallback(() => void data.temuJanji.load().then(setProblem), [data])
  const changes = useChanges()
  useEffect(load, [load, changes])
  useOnReturn(load)

  const days = list && byDay(list, today)
  return (
    <>
      <Link to={`${MONTH}/${monthOf(today)}`} className="text-link">
        Lihat bulan <span aria-hidden="true">›</span>
      </Link>
      <LoadProblemMessage problem={problem} onRetry={load} />
      {!days && !problem && <p role="status">Memuatkan…</p>}
      {days && (
        <>
          <section className="day" aria-label="Hari ini">
            {days.today.length === 0 ? (
              <p>Tiada Temu Janji pada {showDate(today)}.</p>
            ) : (
              <>
                <p>{showDate(today)}</p>
                <TemuJanjiEntries data={data} list={days.today} />
              </>
            )}
          </section>
          {days.upcoming.length > 0 && (
            <section className="day" aria-labelledby="akan-datang">
              <h2 id="akan-datang">Akan datang</h2>
              <TemuJanjiEntries data={data} list={days.upcoming} withDate />
            </section>
          )}
        </>
      )}
    </>
  )
}
