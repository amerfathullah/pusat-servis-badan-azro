import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { Link, useLocation } from 'react-router'
import type { DataLayer } from '../data/data-layer.ts'
import type { LoadProblem } from '../data/reading.ts'
import { historyOf } from '../data/temu-janji.ts'
import { showDate, showWeekday } from '../dates.ts'
import { Detail } from './Detail.tsx'
import { LoadProblemMessage } from './LoadProblemMessage.tsx'
import { TEMU_JANJI } from './paths.ts'
import { useChanges } from './Saves.tsx'
import { useOnReturn } from './useOnReturn.ts'

/** What a Pelanggan has received. Nothing is counted on screen while the newest records could not be read. */
export function PelangganHistory(props: {
  data: DataLayer
  id: string
  /** Null when the newest number is not known, so that no wrong total is shown. */
  earlierVisits: number | null
}) {
  const { data, id, earlierVisits } = props
  const { pathname } = useLocation()
  const served = useSyncExternalStore(data.temuJanji.subscribe, () => data.temuJanji.servedTo(id))
  /** Undefined until the first answer. What is known from before may be out of date. */
  const [problem, setProblem] = useState<LoadProblem | null | undefined>(undefined)

  const load = useCallback(() => void data.temuJanji.loadServedTo(id).then(setProblem), [data, id])
  const changes = useChanges()
  useEffect(load, [load, changes])
  useOnReturn(load)

  const history = problem === null && served ? historyOf(served, earlierVisits ?? 0) : null
  return (
    <section className="history" aria-labelledby="sejarah">
      <h2 id="sejarah">Sejarah</h2>
      <LoadProblemMessage what="Sejarah" problem={problem ?? null} onRetry={load} />
      {problem === undefined && <p role="status">Memuatkan…</p>}
      {history && (
        <>
          <dl>
            {earlierVisits !== null && <Detail label="Kali Servis" value={history.kaliServis} />}
            <Detail
              label="Servis diterima"
              value={history.received.map(({ name, times }) => `${name} · ${times} kali`).join('\n') || 'Belum ada'}
            />
          </dl>
          {Boolean(earlierVisits) && (
            <p className="meta-note">Servis terdahulu hanya ditambah kepada Kali Servis, kerana butirannya tidak direkodkan.</p>
          )}
          {history.newestFirst.length > 0 && (
            <>
              <h2 id="temu-janji-selesai">Temu Janji Selesai</h2>
              <ul className="records" aria-labelledby="temu-janji-selesai">
                {history.newestFirst.map(({ id, date, servis }) => (
                  <li key={id}>
                    <Link to={`${TEMU_JANJI}/${id}`} state={{ from: pathname }} className="record-link">
                      <div>
                        <h3>
                          {showDate(date)} ({showWeekday(date)})
                        </h3>
                        {servis.map(({ name }) => name).join(', ')}
                      </div>
                      <span aria-hidden="true">›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  )
}
