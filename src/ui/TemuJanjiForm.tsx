import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import type { DataLayer } from '../data/data-layer.ts'
import { LONGEST, suggestPelanggan, titleOf, type Pelanggan } from '../data/pelanggan.ts'
import { NOTHING_CHOSEN, offeredIn, priceOf, takePakejPenuh, toggleServis, type Priced } from '../data/pricing.ts'
import type { LoadProblem } from '../data/reading.ts'
import type { Servis } from '../data/servis.ts'
import { MOST_SERVIS, parseTemuJanji } from '../data/temu-janji.ts'
import { isDate, partsOf, showDate } from '../dates.ts'
import { showSen, toRinggit } from '../money.ts'
import { showPhone } from '../phone.ts'
import { Field } from './Field.tsx'
import { LoadProblemMessage } from './LoadProblemMessage.tsx'
import { SaveProblemMessage } from './SaveProblemMessage.tsx'
import { useSave } from './Saves.tsx'
import { useOnReturn } from './useOnReturn.ts'
import { useServisList } from './useServisList.ts'

type Wrong = ReturnType<typeof parseTemuJanji>['wrong']

const NOTHING_PRICED: Priced = { servis: [], pakejPenuh: null, offer: null, price: 0, minutes: 0 }

/** Where the Pemilik records a booking, or a walk-in on the spot. */
export function TemuJanjiForm({ data }: { data: DataLayer }) {
  const { list, problem: servisProblem, reload } = useServisList(data)
  const people = usePelangganList(data)
  const { busy, saving, problem, save } = useSave()
  const navigate = useNavigate()
  const { state } = useLocation()
  const isOpen = useIsOpen()

  const [date, setDate] = useState(() => data.now().date)
  const [time, setTime] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [pelanggan, setPelanggan] = useState<Pelanggan | null>(null)
  const [choice, setChoice] = useState(NOTHING_CHOSEN)
  /** Null until it is changed by hand. Until then it follows the list price. */
  const [jumlah, setJumlah] = useState<string | null>(null)
  const [wrong, setWrong] = useState<Wrong>({})
  /** Who has the number, after a save was refused for it. */
  const [holder, setHolder] = useState<Pelanggan | null>(null)
  const chosen = list ? priceOf(choice, list) : NOTHING_PRICED

  useEffect(() => {
    // Otherwise the form opens as far down as the last screen was.
    window.scrollTo(0, 0)
  }, [])

  function chooseNow() {
    const now = data.now()
    setDate(now.date)
    setTime(now.time)
  }

  function choosePelanggan(next: Pelanggan | null) {
    setPelanggan(next)
    setHolder(null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const { details, wrong } = parseTemuJanji({ date, time, pelanggan, name, phone, chosen, jumlah })
    setWrong(wrong)
    if (!details) {
      const first = [...event.currentTarget.elements].find((element) => (element.getAttribute('name') ?? '') in wrong)
      if (first instanceof HTMLElement) first.focus()
      return
    }

    async function add() {
      const result = await data.temuJanji.add(details!)
      setHolder('holder' in result ? result.holder : null)
      return result
    }
    const who = titleOf(typeof details.pelanggan === 'string' ? pelanggan! : details.pelanggan)
    const isSaved = await save(add, `Temu Janji ${who} pada ${showDate(date)} ditambah.`)
    // The Pemilik may have moved to another screen meanwhile.
    if (isSaved && isOpen.current) {
      window.scrollTo(0, 0)
      navigate('/hari-ini')
    }
  }

  return (
    <>
      <Link to={state?.from ?? '/hari-ini'} className="text-link">
        <span aria-hidden="true">‹</span> Kembali
      </Link>
      <h1>Tambah Temu Janji</h1>
      <LoadProblemMessage
        problem={servisProblem ?? people.problem}
        onRetry={() => {
          void reload()
          people.load()
        }}
      />
      <form className="form" aria-label="Tambah Temu Janji" onSubmit={submit} noValidate>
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
                (wrong.name === 'unusable' && `Nama terlalu panjang. Hadnya ${LONGEST.name} aksara.`)
              }
            />
            <Field
              label="Nombor telefon"
              name="phone"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              error={
                wrong.phone &&
                'Nombor telefon ini tidak boleh digunakan. Taip seperti 012-345 6789, atau mulakan dengan + untuk nombor luar negara.'
              }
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
              offeredIn(list).map((servis) => (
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

        {holder ? (
          <div className="taken">
            <p className="attention" role="alert">
              {holder.name
                ? `Nombor telefon ini sudah digunakan oleh ${holder.name}. Tiada apa-apa disimpan.`
                : `Nombor telefon ${titleOf(holder)} sudah ada pada Pelanggan yang belum bernama. Tiada apa-apa disimpan.`}
            </p>
            <button type="button" className="button-outline" onClick={() => choosePelanggan(holder)}>
              Gunakan {titleOf(holder)}
            </button>
          </div>
        ) : (
          // Once the holder of the number is chosen, that problem is settled.
          !(problem === 'taken' && pelanggan) && <SaveProblemMessage problem={problem} />
        )}
        <button type="submit" className="button-primary" disabled={busy || !list}>
          {saving ? 'Menyimpan…' : 'Simpan'}
        </button>
      </form>
    </>
  )
}

const priceAndTime = ({ price, minutes }: Pick<Servis, 'price' | 'minutes'>) => `${showSen(price)} · ${minutes} minit`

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

const Who = ({ pelanggan }: { pelanggan: Pelanggan }) => (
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
          <button type="button" className="button-primary" onClick={onTake}>
            Guna {offer.name}
          </button>
        </div>
      )}
      {pakejPenuh && (
        <p className="settled">
          ✓ {pakejPenuh.name} digunakan: {priceAndTime(pakejPenuh)}
        </p>
      )}
    </div>
  )
}

function usePelangganList(data: DataLayer) {
  const list = useSyncExternalStore(data.pelanggan.subscribe, data.pelanggan.list)
  const [problem, setProblem] = useState<LoadProblem | null>(null)
  const load = useCallback(() => void data.pelanggan.load().then(setProblem), [data])
  useEffect(load, [load])
  useOnReturn(load)
  return { list, problem, load }
}

/** Whether this screen is still the one shown, for work that ends after a wait. */
function useIsOpen() {
  const isOpen = useRef(false)
  useEffect(() => {
    isOpen.current = true
    return () => {
      isOpen.current = false
    }
  }, [])
  return isOpen
}
