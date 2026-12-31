import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import type { DataLayer } from '../data/data-layer.ts'
import { MONTH } from './paths.ts'
import { TemuJanjiForm } from './TemuJanjiForm.tsx'

/** Where the Pemilik adds a Temu Janji, from any screen. A day in the month view gives its date. */
export function AddTemuJanji({ data }: { data: DataLayer }) {
  const { state } = useLocation()
  const navigate = useNavigate()
  const from: string = state?.from ?? '/hari-ini'

  useEffect(() => {
    // Otherwise the form opens as far down as the last screen was.
    window.scrollTo(0, 0)
  }, [])

  return (
    <>
      <Link to={from} className="text-link">
        <span aria-hidden="true">‹</span> Kembali
      </Link>
      <h1>Tambah Temu Janji</h1>
      <TemuJanjiForm
        data={data}
        editing={null}
        date={state?.date}
        onSaved={(date) => {
          window.scrollTo(0, 0)
          navigate(from.startsWith(MONTH) ? `${MONTH}/${date}` : '/hari-ini')
        }}
      />
    </>
  )
}
