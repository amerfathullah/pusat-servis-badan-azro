import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link, useParams } from 'react-router'
import type { DataLayer } from '../data/data-layer.ts'
import { TINJAUAN, titleOf, type Pelanggan } from '../data/pelanggan.ts'
import { showPhone } from '../phone.ts'
import { Detail } from './Detail.tsx'
import { LoadProblemMessage } from './LoadProblemMessage.tsx'
import { PelangganForm } from './PelangganForm.tsx'
import { PelangganHistory } from './PelangganHistory.tsx'
import { useNewestDetails } from './useNewestDetails.ts'

/** One Pelanggan's details, where the Pemilik changes them, and history. */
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
  const { problem, checked, check } = useNewestDetails(data.pelanggan, id)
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
            <Detail label="Servis terdahulu" value={String(pelanggan.earlierVisits)} />
          </dl>
          <PelangganHistory data={data} id={id} earlierVisits={problem ? null : pelanggan.earlierVisits} />
        </>
      ) : pelanggan === null ? (
        <p>Pelanggan ini tiada dalam senarai lagi.</p>
      ) : (
        !problem && <p role="status">Memuatkan…</p>
      )}
    </>
  )
}
