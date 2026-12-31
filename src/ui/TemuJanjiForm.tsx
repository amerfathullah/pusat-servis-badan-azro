import { useId, useState, type FormEvent, type ReactNode } from 'react'
import type { DataLayer } from '../data/data-layer.ts'
import { LONGEST, suggestPelanggan, titleOf, type Pelanggan } from '../data/pelanggan.ts'
import { NOTHING_CHOSEN, offeredIn, priceOf, takePakejPenuh, toggleServis, type Priced } from '../data/pricing.ts'
import type { ServisList } from '../data/servis.ts'
import { MOST_SERVIS, parseTemuJanji, typedFor, type TemuJanji } from '../data/temu-janji.ts'
import { isDate, partsOf, showDate } from '../dates.ts'
import { showSen, toRinggit } from '../money.ts'
import { showPhone } from '../phone.ts'
import { Field, focusFirstWrong, tooLong, UNUSABLE_PHONE } from './Field.tsx'
import { LoadProblemMessage } from './LoadProblemMessage.tsx'
import { NumberTaken } from './NumberTaken.tsx'
import { priceAndTime } from './priceAndTime.ts'
import { SaveProblemMessage } from './SaveProblemMessage.tsx'
import { useSave } from './Saves.tsx'
import { useIsOpen } from './useIsOpen.ts'
import { usePelangganList } from './usePelangganList.ts'
import { useServisList } from './useServisList.ts'

type Wrong = ReturnType<typeof parseTemuJanji>['wrong']

/** Until the list is loaded, only what was already booked can be priced. */
const NO_LIST: ServisList = { problem: null, servis: [], pakejPenuh: { available: false, hidden: [] } }

/** Where the Pemilik records a Temu Janji, also for a walk-in on the spot, or changes one. */
export function TemuJanjiForm(props: {
  data: DataLayer
  /** The one being changed, with its newest details. Null for a new one. */
  editing: TemuJanji | null
  /** What a new one starts with. */
  date?: string
  /** Hears the date that was saved, unless the Pemilik has left this screen. */
  onSaved: (date: string) => void
  /** Offers to leave the form without saving. */
  onClose?: () => void
}) {
  const { data, editing } = props
  const { list, problem: servisProblem, reload } = useServisList(data)
  const people = usePelangganList(data)
  const { busy, saving, problem, save } = useSave()
  const isOpen = useIsOpen()

  /** The same for every try, so that a second one after a lost answer saves nothing twice. */
  const [tryId] = useState(data.temuJanji.newId)
  const [initial] = useState(() =>
    editing
      ? typedFor(editing, data.pelanggan.get(editing.pelanggan) ?? null)
      : { date: props.date ?? data.now().date, time: '', pelanggan: null, name: '', phone: '', choice: NOTHING_CHOSEN, jumlah: null },
  )
  const [date, setDate] = useState(initial.date)
  const [time, setTime] = useState(initial.time)
  const [name, setName] = useState(initial.name)
  const [phone, setPhone] = useState(initial.phone)
  const [pelanggan, setPelanggan] = useState(initial.pelanggan)
  const [choice, setChoice] = useState(initial.choice)
  /** Null until it is changed by hand. Until then it follows the list price. */
  const [jumlah, setJumlah] = useState(initial.jumlah)
  const [wrong, setWrong] = useState<Wrong>({})
  /** Who has the number, after a save was refused for it. */
  const [holder, setHolder] = useState<Pelanggan | null>(null)
  const [phoneSettled, setPhoneSettled] = useState(false)
  const booked = editing ?? undefined
  const chosen = priceOf(choice, list ?? NO_LIST, booked)

  function chooseNow() {
    const now = data.now()
    setDate(now.date)
    setTime(now.time)
  }

  function choosePelanggan(next: Pelanggan | null) {
    setPelanggan(next)
    setPhoneSettled(true)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const { details, wrong } = parseTemuJanji({ date, time, pelanggan, name, phone, chosen, jumlah })
    setWrong(wrong)
    if (!details) {
      focusFirstWrong(event.currentTarget, wrong)
      return
    }

    async function change() {
      const result = await (editing
        ? data.temuJanji.edit(editing.id, details!, tryId)
        : data.temuJanji.add(details!, tryId))
      setHolder('holder' in result ? result.holder : null)
      setPhoneSettled(false)
      return result
    }
    const who = titleOf(typeof details.pelanggan === 'string' ? pelanggan! : details.pelanggan)
    const message = `Temu Janji ${who} pada ${showDate(date)} ${editing ? 'dikemas kini' : 'ditambah'}.`
    // The Pemilik may have moved to another screen meanwhile.
    if ((await save(change, message)) && isOpen.current) props.onSaved(date)
  }

  return (
    <>
      <LoadProblemMessage
        problem={servisProblem ?? people.problem}
        onRetry={() => {
          void reload()
          people.load()
        }}
      />
      <form className="form" aria-label={`${editing ? 'Ubah' : 'Tambah'} Temu Janji`} onSubmit={submit} noValidate>
        <Field
          label="Tarikh"
          name="date"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          error={wrong.date && 'Pilih tarikh yang betul.'}
        />
        {isDate(date) && <DateParts date={date} />}
        <Field
          label="Masa"
          name="time"
          type="time"
          value={time}
          onChange={(event) => setTime(event.target.value)}
          error={wrong.time && 'Pilih masa.'}
        />
        <div className="field">
          <button type="button" className="button-outline" onClick={chooseNow}>
            Sekarang
          </button>
        </div>

        {pelanggan ? (
          <Group label="Pelanggan">
            <div className="settled">
              <Who pelanggan={pelanggan} />
              <button type="button" className="button-outline" onClick={() => choosePelanggan(null)}>
                Tukar
              </button>
            </div>
          </Group>
        ) : (
          <>
            <Field
              label="Nama"
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              error={
                (wrong.name === 'missing' && 'Pilih Pelanggan daripada senarai, atau taip nama atau nombor telefon.') ||
                (wrong.name === 'unusable' && tooLong('Nama', LONGEST.name))
              }
            />
            <Field
              label="Nombor telefon"
              name="phone"
              type="tel"
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value)
                setPhoneSettled(true)
              }}
              error={wrong.phone && UNUSABLE_PHONE}
            />
            <Suggestions found={suggestPelanggan(people.list ?? [], name, phone)} onChoose={choosePelanggan} />
          </>
        )}

        <Group
          label="Servis"
          error={
            (wrong.servis === 'missing' && 'Pilih sekurang-kurangnya satu Servis.') ||
            (wrong.servis === 'unusable' && `Pilih paling banyak ${MOST_SERVIS} Servis.`)
          }
        >
          {!list && !servisProblem && <p role="status">Memuatkan…</p>}
          <div className="choices">
            {list &&
              offeredIn(list, booked).map((servis) => (
                <button
                  key={servis.id}
                  type="button"
                  name="servis"
                  className="button-outline"
                  aria-pressed={chosen.servis.includes(servis)}
                  onClick={() => setChoice(toggleServis(choice, servis.id))}
                >
                  {servis.name} · {priceAndTime(servis)}
                </button>
              ))}
          </div>
          <PakejPenuh chosen={chosen} onTake={() => setChoice(takePakejPenuh(choice))} />
        </Group>

        <Field
          label="Jumlah (RM)"
          name="jumlah"
          inputMode="decimal"
          value={jumlah ?? (chosen.servis.length > 0 ? toRinggit(chosen.price) : '')}
          onChange={(event) => setJumlah(event.target.value)}
          error={wrong.jumlah && 'Taip Jumlah seperti 50 atau 50.50. RM0.00 dibenarkan.'}
        />
        {chosen.servis.length > 0 && (
          <div className="field settled">
            <p>Harga senarai: {priceAndTime(chosen)}</p>
            {jumlah !== null && (
              <button type="button" className="button-outline" onClick={() => setJumlah(null)}>
                Guna {showSen(chosen.price)}
              </button>
            )}
          </div>
        )}

        {/* A number that was corrected, or whose Pelanggan was chosen, is no longer a problem. */}
        {problem === 'taken' && phoneSettled ? null : problem === 'taken' && holder ? (
          <NumberTaken holder={holder}>
            <button type="button" className="button-outline" onClick={() => choosePelanggan(holder)}>
              Gunakan {titleOf(holder)}
            </button>
          </NumberTaken>
        ) : (
          <SaveProblemMessage problem={problem} />
        )}
        <div className="actions">
          <button type="submit" className="button-primary" disabled={busy || !list}>
            {saving ? 'Menyimpan…' : 'Simpan'}
          </button>
          {props.onClose && (
            <button type="button" className="button-outline" onClick={props.onClose} disabled={saving}>
              Kembali
            </button>
          )}
        </div>
      </form>
    </>
  )
}

function DateParts({ date }: { date: string }) {
  const { year, month, day } = partsOf(date)
  return (
    <dl className="date-parts">
      {[['Tahun', year], ['Bulan', month], ['Hari', day]].map(([term, value]) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Several controls under one label, with underneath what to fix. */
function Group({ label, error, children }: { label: string; error?: string | false; children: ReactNode }) {
  const id = useId()
  return (
    <div className="field" role="group" aria-labelledby={id} aria-describedby={`${id}-error`}>
      <span id={id} className="label">
        {label}
      </span>
      {children}
      <p id={`${id}-error`} className="attention">
        {error}
      </p>
    </div>
  )
}

const MOST_SUGGESTIONS = 5

function Suggestions({ found, onChoose }: { found: Pelanggan[]; onChoose: (pelanggan: Pelanggan) => void }) {
  const id = useId()
  if (found.length === 0) return null
  const more = found.length - MOST_SUGGESTIONS
  return (
    <div className="field suggestions" role="group" aria-labelledby={id}>
      <span id={id} className="label">
        Pelanggan sepadan
      </span>
      <div className="choices">
        {found.slice(0, MOST_SUGGESTIONS).map((pelanggan) => (
          <button key={pelanggan.id} type="button" className="button-outline" onClick={() => onChoose(pelanggan)}>
            <Who pelanggan={pelanggan} />
          </button>
        ))}
      </div>
      {more > 0 && <p className="meta-note">Ada {more} lagi. Taip lebih lengkap untuk mencarinya.</p>}
    </div>
  )
}

export const Who = ({ pelanggan }: { pelanggan: Pelanggan }) => (
  <span>
    {titleOf(pelanggan)}
    {pelanggan.name && pelanggan.phone && ` · ${showPhone(pelanggan.phone)}`}
  </span>
)

/** Offers the package, or says that it applies. Removing one of the four is how it ends. */
function PakejPenuh({ chosen: { offer, pakejPenuh }, onTake }: { chosen: Priced; onTake: () => void }) {
  return (
    <div role="status">
      {offer && (
        <div className="settled">
          <p>
            {offer.name}: {priceAndTime(offer)}
          </p>
          <button type="button" className="button-outline" onClick={onTake}>
            Guna {offer.name}
          </button>
        </div>
      )}
      {pakejPenuh && (
        <p>
          <span aria-hidden="true">✓</span> {pakejPenuh.name} digunakan: {priceAndTime(pakejPenuh)}
        </p>
      )}
    </div>
  )
}
