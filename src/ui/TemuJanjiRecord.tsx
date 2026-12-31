import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import type { DataLayer } from '../data/data-layer.ts'
import { statusOf, type TemuJanji } from '../data/temu-janji.ts'
import { showDate, showTime, showWeekday } from '../dates.ts'
import { showSen } from '../money.ts'
import { ConfirmDialog } from './ConfirmDialog.tsx'
import { Detail } from './Detail.tsx'
import { LoadProblemMessage } from './LoadProblemMessage.tsx'
import { MarkOutcome } from './MarkOutcome.tsx'
import { priceAndTime } from './priceAndTime.ts'
import { useSave } from './Saves.tsx'
import { StatusBadge } from './StatusBadge.tsx'
import { TemuJanjiForm } from './TemuJanjiForm.tsx'
import { useIsOpen } from './useIsOpen.ts'
import { useNewestDetails } from './useNewestDetails.ts'
import { useNow } from './useNow.ts'
import { usePelanggan } from './usePelanggan.ts'
import { Who } from './Who.tsx'

/** One Temu Janji's details, where the Pemilik records its outcome, or changes, moves or deletes it. */
export function TemuJanjiRecord({ data }: { data: DataLayer }) {
  const { id = '' } = useParams()
  const { state } = useLocation()
  const from: string = state?.from ?? '/hari-ini'
  return (
    <>
      <Link to={from} className="text-link">
        <span aria-hidden="true">‹</span> Kembali
      </Link>
      <h1>Temu Janji</h1>
      {/* Moving from one Temu Janji to another starts afresh. */}
      <Details key={id} data={data} id={id} from={from} />
    </>
  )
}

function Details({ data, id, from }: { data: DataLayer; id: string; from: string }) {
  const temuJanji = useSyncExternalStore(data.temuJanji.subscribe, () => data.temuJanji.get(id))
  const { problem, checked, check } = useNewestDetails(data.temuJanji, id)
  /** Kept as it was when the form opened, so that what is typed stays even if the record goes away. */
  const [editing, setEditing] = useState<TemuJanji | null>(null)
  /** As it was when Padam was tapped. The question names the newest details, if another device changes them meanwhile. */
  const [deleting, setDeleting] = useState<TemuJanji | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    // Otherwise the page stays as far down as the list was, or as the form was.
    window.scrollTo(0, 0)
  }, [editing])

  return (
    <>
      <LoadProblemMessage what="Maklumat" problem={problem} onRetry={check} />
      {editing ? (
        <TemuJanjiForm data={data} editing={editing} onSaved={() => setEditing(null)} onClose={() => setEditing(null)} />
      ) : temuJanji ? (
        <>
          <div className="actions">
            <button type="button" className="button-primary" onClick={() => setEditing(temuJanji)} disabled={!checked}>
              Ubah
            </button>
            <button type="button" className="button-outline" onClick={() => setDeleting(temuJanji)} disabled={!checked}>
              Padam
            </button>
          </div>
          <section className="outcome" aria-labelledby="tanda-sebagai">
            <h2 id="tanda-sebagai">Tanda sebagai</h2>
            <MarkOutcome data={data} temuJanji={temuJanji} />
          </section>
          <Saved data={data} temuJanji={temuJanji} />
        </>
      ) : temuJanji === null ? (
        <p>Temu Janji ini telah dipadam, mungkin pada peranti lain.</p>
      ) : (
        !problem && <p role="status">Memuatkan…</p>
      )}
      {deleting && (
        <DeleteTemuJanji
          data={data}
          temuJanji={temuJanji ?? deleting}
          onDeleted={() => navigate(from)}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}

function Saved({ data, temuJanji }: { data: DataLayer; temuJanji: TemuJanji }) {
  const { date, time, servis, pakejPenuh, jumlah, bilangan } = temuJanji
  const { pelanggan, title } = usePelanggan(data, temuJanji)
  const status = statusOf(temuJanji, useNow(data))
  return (
    <dl className="details">
      {status && <Detail label="Status" value={<StatusBadge status={status} />} />}
      <Detail label="Pelanggan" value={pelanggan ? <Who pelanggan={pelanggan} /> : title} />
      <Detail label="Tarikh" value={`${showDate(date)} (${showWeekday(date)})`} />
      <Detail label="Masa" value={showTime(time)} />
      <Detail label="Servis" value={servis.map((entry) => `${entry.name} · ${priceAndTime(entry)}`).join('\n')} />
      {pakejPenuh && <Detail label="Pakej Penuh" value={`${pakejPenuh.name} · ${priceAndTime(pakejPenuh)}`} />}
      <Detail label="Jumlah" value={showSen(jumlah)} />
      <Detail label="Bilangan" value={bilangan} />
    </dl>
  )
}

function DeleteTemuJanji(props: { data: DataLayer; temuJanji: TemuJanji; onDeleted: () => void; onClose: () => void }) {
  const { data, temuJanji } = props
  const { save, ...state } = useSave()
  const isOpen = useIsOpen()
  const { title } = usePelanggan(data, temuJanji)
  const what = `Temu Janji ${title} pada ${showDate(temuJanji.date)}`

  async function remove() {
    const isDeleted = await save(() => data.temuJanji.remove(temuJanji.id), `${what} dipadam.`)
    if (isDeleted && isOpen.current) props.onDeleted()
  }

  return (
    <ConfirmDialog title="Padam Temu Janji ini?" {...state} onConfirm={remove} onClose={props.onClose}>
      {what}, {showTime(temuJanji.time)}, akan dipadam. Bilangannya tidak akan diberi kepada Temu Janji lain.
    </ConfirmDialog>
  )
}
