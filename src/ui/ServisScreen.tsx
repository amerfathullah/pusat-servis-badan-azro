import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { DataLayer } from '../data/data-layer.ts'
import {
  MAX_MINUTES,
  MAX_NAME,
  PAKEJ_PENUH,
  parseServis,
  type LoadProblem,
  type Servis,
  type ServisDetails,
  type ServisList,
} from '../data/servis.ts'
import { showSen, toRinggit } from '../money.ts'
import { ConfirmDialog } from './ConfirmDialog.tsx'
import { Field } from './Field.tsx'
import { SaveProblemMessage } from './SaveProblemMessage.tsx'
import { useChanges, useSave } from './Saves.tsx'
import { useOnReturn } from './useOnReturn.ts'

const LOAD_PROBLEMS: Record<LoadProblem, string> = {
  offline: 'Tiada sambungan internet, jadi senarai terkini tidak dapat dimuatkan.',
  failed: 'Senarai terkini tidak dapat dimuatkan. Tunggu sebentar, kemudian cuba lagi.',
}

const names = new Intl.ListFormat('ms', { type: 'conjunction' })

/** The list of what the Pemilik offers, where he changes it. */
export function ServisScreen({ data }: { data: DataLayer }) {
  const { list, problem, outdated, reload } = useServisList(data)
  /** The one entry whose form is open, or 'new'. */
  const [editing, setEditing] = useState<Servis | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Servis | null>(null)

  function closeForm() {
    setEditing(null)
    void reload()
  }

  function form(servis: Servis | null) {
    return (
      <ServisForm
        initial={servis}
        save={(details) => (servis ? data.servis.edit(servis.id, details) : data.servis.add(details))}
        onClose={closeForm}
      />
    )
  }

  return (
    <>
      <Link to="/lagi" className="text-link">
        <span aria-hidden="true">‹</span> Kembali ke Lagi
      </Link>
      <h1>Servis</h1>
      {problem && (
        <div className="load-problem">
          <p className="attention" role="alert">
            {LOAD_PROBLEMS[problem]}
          </p>
          <button type="button" className="button-outline" onClick={reload}>
            Cuba Lagi
          </button>
        </div>
      )}
      {!list && !problem && <p role="status">Memuatkan…</p>}
      {list && (
        <>
          {editing === 'new' ? (
            form(null)
          ) : (
            <button type="button" className="button-primary" onClick={() => setEditing('new')} disabled={editing !== null || outdated}>
              Tambah Servis
            </button>
          )}
          <ul className="records">
            {withEntryBeingEdited(list.servis, editing).map((servis) => (
              <Entry
                key={servis.id}
                data={data}
                servis={servis}
                unavailable={servis.id === PAKEJ_PENUH ? whyUnavailable(list.pakejPenuh) : null}
                form={editing !== 'new' && editing?.id === servis.id ? form(servis) : null}
                locked={editing !== null || outdated}
                onEdit={() => setEditing(servis)}
                onDelete={() => setDeleting(servis)}
              />
            ))}
          </ul>
        </>
      )}
      {deleting && (
        <DeleteServis
          data={data}
          servis={deleting}
          onClose={() => {
            setDeleting(null)
            void reload()
          }}
        />
      )}
    </>
  )
}

function DeleteServis({ data, servis, onClose }: { data: DataLayer; servis: Servis; onClose: () => void }) {
  const { id, name } = servis
  const { save, ...state } = useSave()

  async function remove() {
    if (await save(() => data.servis.remove(id), `${name} dipadam.`)) onClose()
  }

  return (
    <ConfirmDialog title={`Padam ${name}?`} {...state} onConfirm={remove} onClose={onClose}>
      {name} akan dikeluarkan daripada senarai Servis.
    </ConfirmDialog>
  )
}

function Entry(props: {
  data: DataLayer
  servis: Servis
  /** Why Pakej Penuh cannot be offered now. */
  unavailable: string | null
  form: ReactNode
  /** True while a form is open, so that nothing typed is lost, or while the list still shows old values. */
  locked: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  const { data, servis } = props
  const { id, name, hidden } = servis
  const { busy, problem, save } = useSave()
  const disabled = props.locked || busy

  return (
    <li>
      <h2>{name}</h2>
      <p>
        {showSen(servis.price)} · {servis.minutes} minit {hidden && <span className="badge">Tersembunyi</span>}
      </p>
      {props.unavailable && <p className="meta-note">{props.unavailable}</p>}
      <SaveProblemMessage problem={problem} />
      {props.form ?? (
        <div className="actions">
          <button type="button" className="button-outline" aria-label={`Ubah ${name}`} onClick={props.onEdit} disabled={disabled}>
            Ubah
          </button>
          {hidden ? (
            <button
              type="button"
              className="button-outline"
              aria-label={`Tunjukkan ${name}`}
              onClick={() => save(() => data.servis.show(id), `${name} ditunjukkan semula.`)}
              disabled={disabled}
            >
              Tunjukkan
            </button>
          ) : (
            <button
              type="button"
              className="button-outline"
              aria-label={`Sembunyikan ${name}`}
              onClick={() => save(() => data.servis.hide(id), `${name} disembunyikan.`)}
              disabled={disabled}
            >
              Sembunyikan
            </button>
          )}
          {servis.canDelete && (
            <button
              type="button"
              className="button-outline"
              aria-label={`Padam ${name}`}
              onClick={props.onDelete}
              disabled={disabled}
            >
              Padam
            </button>
          )}
        </div>
      )}
    </li>
  )
}

function ServisForm(props: {
  /** Null for a new Servis. */
  initial: Servis | null
  save: (details: ServisDetails) => ReturnType<DataLayer['servis']['edit']>
  onClose: () => void
}) {
  const { initial } = props
  const { busy, saving, problem, save } = useSave()
  const [wrong, setWrong] = useState<(keyof ServisDetails)[]>([])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const typed = new FormData(form)
    const read = (field: keyof ServisDetails) => String(typed.get(field))
    const { details, wrong } = parseServis({ name: read('name'), price: read('price'), minutes: read('minutes') })
    setWrong(wrong)
    if (!details) {
      form.querySelector<HTMLInputElement>(`[name="${wrong[0]}"]`)?.focus()
      return
    }
    const message = initial ? `${details.name} dikemas kini.` : `${details.name} ditambah.`
    if (await save(() => props.save(details), message)) props.onClose()
  }

  return (
    <form className="form" aria-label={initial ? `Ubah ${initial.name}` : 'Tambah Servis'} onSubmit={submit} noValidate>
      <Field
        label="Nama"
        name="name"
        defaultValue={initial?.name}
        maxLength={MAX_NAME}
        error={wrong.includes('name') && 'Taip nama Servis.'}
        autoFocus
      />
      <Field
        label="Harga (RM)"
        name="price"
        inputMode="decimal"
        defaultValue={initial ? toRinggit(initial.price) : undefined}
        error={wrong.includes('price') && 'Taip harga lebih daripada RM0.00, seperti 50 atau 50.50.'}
      />
      <Field
        label="Tempoh (minit)"
        name="minutes"
        inputMode="numeric"
        defaultValue={initial?.minutes}
        error={wrong.includes('minutes') && `Taip tempoh antara 1 hingga ${MAX_MINUTES} minit.`}
      />
      <SaveProblemMessage problem={problem} />
      <div className="actions">
        <button type="submit" className="button-primary" disabled={busy}>
          {saving ? 'Menyimpan…' : 'Simpan'}
        </button>
        <button type="button" className="button-outline" onClick={props.onClose} disabled={saving}>
          Kembali
        </button>
      </div>
    </form>
  )
}

function useServisList(data: DataLayer) {
  const changes = useChanges()
  const [list, setList] = useState<ServisList | null>(null)
  const [problem, setProblem] = useState<LoadProblem | null>(null)
  /** The value of `changes` that the latest load answers. */
  const [loadedFor, setLoadedFor] = useState(changes)
  const latestLoad = useRef(0)

  const reload = useCallback(() => {
    const load = ++latestLoad.current
    return data.servis.load().then((loaded) => {
      // A slower, older answer must not replace a newer one.
      if (load !== latestLoad.current) return
      setLoadedFor(changes)
      setProblem(loaded.problem)
      if (loaded.problem === null) setList(loaded)
    })
  }, [data, changes])

  useEffect(() => void reload(), [reload])
  useOnReturn(reload)

  return { list, problem, outdated: loadedFor !== changes, reload }
}

/** Keeps an open form on the screen, with what was typed, even after another device deleted its Servis. */
function withEntryBeingEdited(servis: Servis[], editing: Servis | 'new' | null) {
  if (!editing || editing === 'new' || servis.some(({ id }) => id === editing.id)) return servis
  return [...servis, editing]
}

function whyUnavailable({ available, hidden }: ServisList['pakejPenuh']) {
  return available ? null : `Tidak tersedia kerana ${names.format(hidden)} tersembunyi.`
}
