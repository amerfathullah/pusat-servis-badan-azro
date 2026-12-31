import { Link, useLocation } from 'react-router'
import type { DataLayer } from '../data/data-layer.ts'
import { chargedFor } from '../data/pricing.ts'
import { statusOf, type TemuJanji } from '../data/temu-janji.ts'
import { showDate, showTime } from '../dates.ts'
import { showSen } from '../money.ts'
import { MarkOutcome } from './MarkOutcome.tsx'
import { TEMU_JANJI } from './paths.ts'
import { StatusBadge } from './StatusBadge.tsx'
import { useNow } from './useNow.ts'
import { usePelanggan } from './usePelanggan.ts'

interface EntryOptions {
  data: DataLayer
  withDate?: boolean
  /** Offers to record the outcome of each. */
  withMarking?: boolean
}

/** Some Temu Janji in the order given, each of which opens. */
export function TemuJanjiEntries({ list, ...options }: EntryOptions & { list: TemuJanji[] }) {
  return (
    <ul className="records">
      {list.map((temuJanji) => (
        <Entry key={temuJanji.id} temuJanji={temuJanji} {...options} />
      ))}
    </ul>
  )
}

function Entry({ data, temuJanji, withDate, withMarking }: EntryOptions & { temuJanji: TemuJanji }) {
  const { id, date, time, bilangan, jumlah } = temuJanji
  const { pathname } = useLocation()
  const { title } = usePelanggan(data, temuJanji)
  const status = statusOf(temuJanji, useNow(data))
  const servis = chargedFor(temuJanji).map(({ name }) => name)
  return (
    <li>
      <Link to={`${TEMU_JANJI}/${id}`} state={{ from: pathname }} className="record-link">
        <div>
          <h3>
            {withDate && `${showDate(date)}, `}
            {showTime(time)} · {title}
          </h3>
          <div>{servis.join(', ')}</div>
          <div>
            {showSen(jumlah)} · Bilangan {bilangan}
          </div>
          {status && <StatusBadge status={status} />}
        </div>
        <span aria-hidden="true">›</span>
      </Link>
      {withMarking && <MarkOutcome data={data} temuJanji={temuJanji} />}
    </li>
  )
}
