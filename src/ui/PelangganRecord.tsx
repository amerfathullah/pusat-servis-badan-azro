import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { Link, useParams } from 'react-router'
import type { DataLayer } from '../data/data-layer.ts'
import { TINJAUAN, titleOf, type Pelanggan } from '../data/pelanggan.ts'
import type { LoadProblem } from '../data/reading.ts'
import { showPhone } from '../phone.ts'
import { LoadProblemMessage } from './LoadProblemMessage.tsx'
import { PelangganForm } from './PelangganForm.tsx'
import { useOnReturn } from './useOnReturn.ts'

/** One Pelanggan's details, where the Pemilik changes them. */
export function PelangganRecord({ data }: { data: DataLayer }) {
  const { id = '' } = useParams()
  return (
    <>
      <Link to="/pelanggan" className="text-link">
        <span aria-hidden="true">‹</span> Kembali ke Pelanggan
      </Link>
      {/* Moving from one Pelanggan to another starts afresh. */}
      <Details key={id} data={data} id={id} />
    </>
  )
}

function Details({ data, id }: { data: DataLayer; id: string }) {
  const pelanggan = useSyncExternalStore(data.pelanggan.subscribe, () => data.pelanggan.get(id))
  const { problem, checked, check } = useNewestDetails(data, id)
  /** Kept as it was when the form opened, so that what is typed stays even if the record goes away. */
  const [editing, setEditing] = useState<Pelanggan | null>(null)
  const shown = pelanggan ?? editing

  useEffect(() => {
    // Otherwise the page stays as far down as the list was.
    window.scrollTo(0, 0)
  }, [])

  return (
    <>
      <h1>{shown ? titleOf(shown) : 'Pelanggan'}</h1>
      <LoadProblemMessage what="Maklumat" problem={problem} onRetry={check} />
      {editing ? (
        <PelangganForm
          initial={editing}
          save={(details) => data.pelanggan.edit(id, details)}
          onSaved={() => setEditing(null)}
          onClose={() => setEditing(null)}
        />
      ) : pelanggan ? (
        <>
          <button type="button" className="button-primary" onClick={() => setEditing(pelanggan)} disabled={!checked}>
            Ubah
          </button>
          <dl className="details">
            <Detail label="Nombor telefon" value={pelanggan.phone && showPhone(pelanggan.phone)} />
            <Detail label="Alamat" value={pelanggan.address} />
            <Detail label="Catatan" value={pelanggan.notes} />
            <Detail label="Tinjauan" value={pelanggan.tinjauan && TINJAUAN[pelanggan.tinjauan]} />
            <Detail label="Kali Servis sebelum aplikasi ini" value={String(pelanggan.earlierVisits)} />
          </dl>
        </>
      ) : pelanggan === null ? (
        <p>Pelanggan ini tiada dalam senarai lagi.</p>
      ) : (
        !problem && <p role="status">Memuatkan…</p>
      )}
    </>
  )
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value ?? 'Belum diisi'}</dd>
    </>
  )
}

/**
 * Reads this one record on opening and on return, because the list may be hours
 * old. Until it is `checked`, an edit could undo a change from another device.
 */
function useNewestDetails(data: DataLayer, id: string) {
  const [problem, setProblem] = useState<LoadProblem | null>(null)
  const [checked, setChecked] = useState(false)

  const read = useCallback(
    () =>
      void data.pelanggan.open(id).then((problem) => {
        setProblem(problem)
        setChecked(problem === null)
      }),
    [data, id],
  )
  const check = useCallback(() => {
    setChecked(false)
    read()
  }, [read])

  useEffect(read, [read])
  useOnReturn(check)
  return { problem, checked, check }
}
