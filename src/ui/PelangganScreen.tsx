import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router'
import type { DataLayer } from '../data/data-layer.ts'
import { searchPelanggan, titleOf, type Pelanggan } from '../data/pelanggan.ts'
import type { LoadProblem } from '../data/reading.ts'
import { showPhone } from '../phone.ts'
import { Field } from './Field.tsx'
import { LoadProblemMessage } from './LoadProblemMessage.tsx'
import { PelangganForm } from './PelangganForm.tsx'
import { useChanges } from './Saves.tsx'
import { useOnReturn } from './useOnReturn.ts'

/** Every Pelanggan, where the Pemilik finds one or adds one. */
export function PelangganScreen({ data }: { data: DataLayer }) {
  const list = useSyncExternalStore(data.pelanggan.subscribe, data.pelanggan.list)
  const [problem, setProblem] = useState<LoadProblem | null>(null)
  const [reloading, setReloading] = useState(false)
  const [adding, setAdding] = useState(false)
  const [typed, setTyped] = useState('')

  async function reload() {
    setReloading(true)
    setProblem(await data.pelanggan.reload())
    setReloading(false)
  }

  // Not the whole list each time: the free plan limits how many records are read in a day.
  const load = useCallback(() => void data.pelanggan.load().then(setProblem), [data])
  // After a change too, because one whose answer was lost may or may not be in the list.
  const changes = useChanges()
  useEffect(load, [load, changes])
  useOnReturn(load)

  return (
    <>
      <LoadProblemMessage problem={problem} onRetry={load} />
      {!list && !problem && <p role="status">Memuatkan…</p>}
      {list && (
        <>
          {adding ? (
            <PelangganForm
              initial={null}
              save={data.pelanggan.add}
              onSaved={() => {
                setAdding(false)
                // Whoever was just added may not match an earlier search.
                setTyped('')
              }}
              onClose={() => setAdding(false)}
            />
          ) : (
            <>
              <div className="actions">
                <button type="button" className="button-primary" onClick={() => setAdding(true)}>
                  Tambah Pelanggan
                </button>
                <button type="button" className="button-outline" onClick={reload} disabled={reloading}>
                  {reloading ? 'Memuatkan…' : 'Muat Semula'}
                </button>
              </div>
              <p className="meta-note">Tekan Muat Semula untuk melihat perubahan daripada peranti lain.</p>
            </>
          )}
          <SearchableList list={list} typed={typed} onType={setTyped} locked={adding} />
        </>
      )}
    </>
  )
}

function SearchableList(props: {
  list: Pelanggan[]
  typed: string
  onType: (typed: string) => void
  /** True while the form is open, so that a stray tap does not lose what was typed there. */
  locked: boolean
}) {
  if (props.list.length === 0) return <p>Belum ada Pelanggan.</p>
  const found = searchPelanggan(props.list, props.typed)
  return (
    <search>
      <div className="search">
        <Field
          label="Cari nama atau nombor telefon"
          type="search"
          value={props.typed}
          onChange={(event) => props.onType(event.target.value)}
        />
      </div>
      <p role="status">{found.length === 0 && 'Tiada Pelanggan yang sepadan dengan carian ini.'}</p>
      <ul className="records">
        {found.map((pelanggan) => (
          <li key={pelanggan.id}>
            {props.locked ? (
              <Summary pelanggan={pelanggan} />
            ) : (
              <Link to={`/pelanggan/${pelanggan.id}`} className="record-link">
                <Summary pelanggan={pelanggan} />
                <span aria-hidden="true">›</span>
              </Link>
            )}
          </li>
        ))}
      </ul>
    </search>
  )
}

function Summary({ pelanggan }: { pelanggan: Pelanggan }) {
  return (
    <div>
      <h2>{titleOf(pelanggan)}</h2>
      {pelanggan.name && pelanggan.phone && showPhone(pelanggan.phone)}
    </div>
  )
}
