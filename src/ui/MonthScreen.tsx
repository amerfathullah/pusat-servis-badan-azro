import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import type { DataLayer } from '../data/data-layer.ts'
import type { LoadProblem } from '../data/reading.ts'
import { countsInMonth, type TemuJanji } from '../data/temu-janji.ts'
import { columnOf, datesIn, isDate, isMonth, monthAfter, monthOf, partsOf, showDate, showMonth, showWeekday, WEEKDAYS } from '../dates.ts'
import { Field } from './Field.tsx'
import { LoadProblemMessage } from './LoadProblemMessage.tsx'
import { MONTH } from './paths.ts'
import { useChanges } from './Saves.tsx'
import { TemuJanjiEntries } from './TemuJanjiEntries.tsx'
import { useOnReturn } from './useOnReturn.ts'
import { useToday } from './useNow.ts'

/** Any month, with how many Temu Janji each day has, and those of the day that was tapped. */
export function MonthScreen({ data }: { data: DataLayer }) {
  const { when = '' } = useParams()
  const day = isDate(when) ? when : null
  const month = day ? monthOf(day) : when
  const today = useToday(data)

  useEffect(() => {
    // Otherwise the page stays as far down as the last screen was.
    if (!day) window.scrollTo(0, 0)
  }, [day])

  if (!isMonth(month)) return <Navigate to="/hari-ini" replace />
  return (
    <>
      <Link to="/hari-ini" className="text-link">
        <span aria-hidden="true">‹</span> Kembali ke Hari Ini
      </Link>
      <h1>{showMonth(month)}</h1>
      <ChooseMonth month={month} thisMonth={monthOf(today)} />
      {/* What went wrong with one month says nothing about another. */}
      <Month key={month} data={data} month={month} day={day} today={today} />
    </>
  )
}

/** Moving between months replaces the address, so that one step back always leaves the month view. */
function ChooseMonth({ month, thisMonth }: { month: string; thisMonth: string }) {
  const navigate = useNavigate()
  /** What is in the field while it is not yet a month, as when only a part of the year is typed. Moving on drops it. */
  const [typed, setTyped] = useState({ month, text: month })
  if (typed.month !== month) setTyped({ month, text: month })
  const [before, after] = [monthAfter(month, -1), monthAfter(month, 1)]

  function choose(next: string) {
    setTyped({ month, text: next })
    if (isMonth(next)) navigate(`${MONTH}/${next}`, { replace: true })
  }

  return (
    <>
      <div className="choose-month">
        <Field label="Pilih bulan" type="month" value={typed.text} onChange={(event) => choose(event.target.value)} />
      </div>
      <nav className="actions" aria-label="Bulan">
        {isMonth(before) && (
          <Link to={`${MONTH}/${before}`} replace className="button-outline">
            <span aria-hidden="true">‹</span> Sebelumnya
          </Link>
        )}
        {isMonth(after) && (
          <Link to={`${MONTH}/${after}`} replace className="button-outline">
            Seterusnya <span aria-hidden="true">›</span>
          </Link>
        )}
        {month !== thisMonth && (
          <Link to={`${MONTH}/${thisMonth}`} replace className="button-outline">
            Bulan ini
          </Link>
        )}
      </nav>
    </>
  )
}

function Month({ data, month, day, today }: { data: DataLayer; month: string; day: string | null; today: string }) {
  const list = useSyncExternalStore(data.temuJanji.subscribe, () => data.temuJanji.inMonth(month))
  const [problem, setProblem] = useState<LoadProblem | null>(null)

  const load = useCallback(() => void data.temuJanji.loadMonth(month).then(setProblem), [data, month])
  const changes = useChanges()
  useEffect(load, [load, changes])
  useOnReturn(load)

  return (
    <>
      <LoadProblemMessage problem={problem} onRetry={load} />
      {!list && !problem && <p role="status">Memuatkan…</p>}
      {list && (
        <>
          <Calendar list={list} month={month} day={day} today={today} />
          {day ? (
            <Day key={day} data={data} date={day} list={list.filter(({ date }) => date === day)} />
          ) : (
            <p className="meta-note">
              Angka dalam kotak ialah banyaknya Temu Janji pada hari itu, tidak termasuk Batal dan Tidak Hadir. Tekan satu
              hari untuk melihat semuanya.
            </p>
          )}
        </>
      )}
    </>
  )
}

function Calendar({ list, month, day, today }: { list: TemuJanji[]; month: string; day: string | null; today: string }) {
  return (
    <div className="month">
      <div className="weekdays" aria-hidden="true">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday}>{weekday}</span>
        ))}
      </div>
      <ol>
        {datesIn(month).map((date) => {
          const count = list.filter((temuJanji) => temuJanji.date === date && countsInMonth(temuJanji)).length
          const number = Number(date.slice(8))
          const name = `${showWeekday(date)}, ${number} ${partsOf(date).month}`
          return (
            <li key={date} style={{ gridColumnStart: columnOf(date) }}>
              <Link
                to={`${MONTH}/${date}`}
                replace
                aria-label={`${name}${date === today ? ', hari ini' : ''}, ${count || 'tiada'} Temu Janji`}
                aria-current={date === day ? 'page' : date === today ? 'date' : undefined}
              >
                <span>{number}</span>
                {count > 0 && <span className="badge">{count}</span>}
              </Link>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Day({ data, date, list }: { data: DataLayer; date: string; list: TemuJanji[] }) {
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    // The braces matter: newer browsers return a promise here, which React would take for a clean-up function.
    section.current?.scrollIntoView({ block: 'nearest' })
  }, [])

  return (
    <section ref={section} className="day" aria-labelledby="hari-dipilih">
      <h2 id="hari-dipilih">
        {showWeekday(date)}, {showDate(date)}
      </h2>
      {list.length === 0 ? <p>Tiada Temu Janji pada {showDate(date)}.</p> : <TemuJanjiEntries data={data} list={list} />}
    </section>
  )
}
