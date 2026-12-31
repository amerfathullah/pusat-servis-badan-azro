import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { DataLayer } from '../data/data-layer.ts'
import { titleOf } from '../data/pelanggan.ts'
import { chargedFor } from '../data/pricing.ts'
import type { LoadProblem } from '../data/reading.ts'
import { byDay, type TemuJanji } from '../data/temu-janji.ts'
import { showDate, showTime } from '../dates.ts'
import { showSen } from '../money.ts'
import { LoadProblemMessage } from './LoadProblemMessage.tsx'
import { useChanges } from './Saves.tsx'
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
                <Entries data={data} list={days.today} />
              </>
            )}
          </section>
          {days.upcoming.length > 0 && (
            <section className="day" aria-labelledby="akan-datang">
              <h2 id="akan-datang">Akan datang</h2>
              <Entries data={data} list={days.upcoming} withDate />
            </section>
          )}
        </>
      )}
    </>
  )
}

function Entries({ data, list, withDate = false }: { data: DataLayer; list: TemuJanji[]; withDate?: boolean }) {
  return (
    <ul className="records">
      {list.map((temuJanji) => (
        <Entry key={temuJanji.id} data={data} temuJanji={temuJanji} withDate={withDate} />
      ))}
    </ul>
  )
}

function Entry({ data, temuJanji, withDate }: { data: DataLayer; temuJanji: TemuJanji; withDate: boolean }) {
  const { date, time, bilangan, jumlah } = temuJanji
  const pelanggan = useSyncExternalStore(data.pelanggan.subscribe, () => data.pelanggan.get(temuJanji.pelanggan))
  const servis = chargedFor(temuJanji).map(({ name }) => name)
  return (
    <li>
      <h3>
        {withDate && `${showDate(date)}, `}
        {showTime(time)} · {pelanggan ? titleOf(pelanggan) : 'Pelanggan'}
      </h3>
      <div>{servis.join(', ')}</div>
      <div>
        {showSen(jumlah)} · Bilangan {bilangan}
      </div>
    </li>
  )
}
