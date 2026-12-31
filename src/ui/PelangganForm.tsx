import { useId, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import {
  LONGEST,
  MOST_EARLIER_VISITS,
  parsePelanggan,
  TINJAUAN,
  type Pelanggan,
  type PelangganDetails,
  type SavePelangganResult,
  type Tinjauan,
} from '../data/pelanggan.ts'
import { showPhone } from '../phone.ts'
import { Field, LongField } from './Field.tsx'
import { SaveProblemMessage } from './SaveProblemMessage.tsx'
import { useSave } from './Saves.tsx'

/** What a Pelanggan is called on screen: the name, or the number of someone known only by that. */
export const titleOf = ({ name, phone }: Pick<Pelanggan, 'name' | 'phone'>) => name ?? showPhone(phone ?? '')

export function PelangganForm(props: {
  /** Null for a new Pelanggan. */
  initial: Pelanggan | null
  save: (details: PelangganDetails) => Promise<SavePelangganResult>
  onSaved: () => void
  onClose: () => void
}) {
  const { initial } = props
  const { busy, saving, problem, save } = useSave()
  const navigate = useNavigate()
  const [tinjauan, setTinjauan] = useState(initial?.tinjauan ?? null)
  const [wrong, setWrong] = useState<ReturnType<typeof parsePelanggan>['wrong']>({})
  /** Who has the number, after a save was refused for it. */
  const [holder, setHolder] = useState<Pelanggan | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const typed = new FormData(form)
    const read = (field: keyof PelangganDetails) => String(typed.get(field))
    const { details, wrong } = parsePelanggan({
      name: read('name'),
      phone: read('phone'),
      address: read('address'),
      notes: read('notes'),
      earlierVisits: read('earlierVisits'),
      tinjauan,
    })
    setWrong(wrong)
    if (!details) {
      const first = [...form.elements].find((element) => (element.getAttribute('name') ?? '') in wrong)
      if (first instanceof HTMLElement) first.focus()
      return
    }

    async function change() {
      const result = await props.save(details!)
      setHolder('holder' in result ? result.holder : null)
      return result
    }
    if (await save(change, `${titleOf(details)} ${initial ? 'dikemas kini' : 'ditambah'}.`)) props.onSaved()
  }

  return (
    <form className="form" aria-label={initial ? `Ubah ${titleOf(initial)}` : 'Tambah Pelanggan'} onSubmit={submit} noValidate>
      <Field
        label="Nama"
        name="name"
        defaultValue={initial?.name ?? ''}
        error={
          (wrong.name === 'missing' && 'Taip nama atau nombor telefon.') ||
          (wrong.name === 'unusable' && tooLong('Nama', LONGEST.name))
        }
        autoFocus
      />
      <Field
        label="Nombor telefon"
        name="phone"
        type="tel"
        defaultValue={initial?.phone ? showPhone(initial.phone) : ''}
        error={
          wrong.phone &&
          'Nombor telefon ini tidak boleh digunakan. Taip seperti 012-345 6789, atau mulakan dengan + untuk nombor luar negara.'
        }
      />
      <LongField
        label="Alamat"
        name="address"
        defaultValue={initial?.address ?? ''}
        error={wrong.address && tooLong('Alamat', LONGEST.address)}
      />
      <LongField
        label="Catatan"
        name="notes"
        defaultValue={initial?.notes ?? ''}
        error={wrong.notes && tooLong('Catatan', LONGEST.notes)}
      />
      <TinjauanChoices chosen={tinjauan} onChoose={setTinjauan} />
      <Field
        label="Kali Servis sebelum aplikasi ini"
        name="earlierVisits"
        inputMode="numeric"
        defaultValue={initial?.earlierVisits ?? 0}
        error={wrong.earlierVisits && `Taip nombor bulat antara 0 hingga ${MOST_EARLIER_VISITS}.`}
      />
      {problem === 'taken' && holder ? (
        <div className="taken">
          <p className="attention" role="alert">
            {holder.name
              ? `Nombor telefon ini sudah digunakan oleh ${holder.name}. Tiada apa-apa disimpan.`
              : `Nombor telefon ${titleOf(holder)} sudah ada pada Pelanggan lain yang belum bernama. Tiada apa-apa disimpan.`}
          </p>
          <button type="button" className="button-outline" onClick={() => navigate(`/pelanggan/${holder.id}`)}>
            Buka {titleOf(holder)}
          </button>
        </div>
      ) : (
        <SaveProblemMessage problem={problem} />
      )}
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

const tooLong = (what: string, longest: number) => `${what} terlalu panjang. Hadnya ${longest} aksara.`

/** One tap chooses, and a second tap on the same choice clears it. */
function TinjauanChoices({ chosen, onChoose }: { chosen: Tinjauan | null; onChoose: (next: Tinjauan | null) => void }) {
  const id = useId()
  return (
    <div className="field" role="group" aria-labelledby={id} aria-describedby={`${id}-help`}>
      <span id={id} className="label">
        Tinjauan
      </span>
      <p id={`${id}-help`} className="meta-note">
        Dari mana anda mengetahui tentang kami? Boleh dilangkau. Tekan pilihan sekali lagi untuk mengosongkannya.
      </p>
      <div className="choices">
        {(Object.keys(TINJAUAN) as Tinjauan[]).map((choice) => (
          <button
            key={choice}
            type="button"
            className="button-outline"
            aria-pressed={choice === chosen}
            onClick={() => onChoose(choice === chosen ? null : choice)}
          >
            {TINJAUAN[choice]}
          </button>
        ))}
      </div>
    </div>
  )
}
