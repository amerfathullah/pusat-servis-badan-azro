import { useSyncExternalStore } from 'react'
import { Link, useLocation } from 'react-router'
import type { DataLayer } from '../data/data-layer.ts'
import { titleOf } from '../data/pelanggan.ts'
import { chargedFor } from '../data/pricing.ts'
import type { TemuJanji } from '../data/temu-janji.ts'
import { showDate, showTime } from '../dates.ts'
import { showSen } from '../money.ts'
import { TEMU_JANJI } from './paths.ts'

/** Some Temu Janji in the order given, each of which opens. */
export function TemuJanjiEntries({ data, list, withDate = false }: { data: DataLayer; list: TemuJanji[]; withDate?: boolean }) {
  return (
    <ul className="records">
      {list.map((temuJanji) => (
        <Entry key={temuJanji.id} data={data} temuJanji={temuJanji} withDate={withDate} />
      ))}
    </ul>
  )
}

function Entry({ data, temuJanji, withDate }: { data: DataLayer; temuJanji: TemuJanji; withDate: boolean }) {
  const { id, date, time, bilangan, jumlah } = temuJanji
  const { pathname } = useLocation()
  const pelanggan = useSyncExternalStore(data.pelanggan.subscribe, () => data.pelanggan.get(temuJanji.pelanggan))
  const servis = chargedFor(temuJanji).map(({ name }) => name)
  return (
    <li>
      <Link to={`${TEMU_JANJI}/${id}`} state={{ from: pathname }} className="record-link">
        <div>
          <h3>
            {withDate && `${showDate(date)}, `}
            {showTime(time)} · {pelanggan ? titleOf(pelanggan) : 'Pelanggan'}
          </h3>
          <div>{servis.join(', ')}</div>
          <div>
            {showSen(jumlah)} · Bilangan {bilangan}
          </div>
        </div>
        <span aria-hidden="true">›</span>
      </Link>
    </li>
  )
}
