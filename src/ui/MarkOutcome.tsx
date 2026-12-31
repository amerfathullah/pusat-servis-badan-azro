import type { DataLayer } from '../data/data-layer.ts'
import { hasStarted, needsStart, OUTCOMES, type Outcome, type TemuJanji } from '../data/temu-janji.ts'
import { showDate, showTime } from '../dates.ts'
import { useSave } from './Saves.tsx'
import { useNow } from './useNow.ts'
import { usePelanggan } from './usePelanggan.ts'

const CHOICES = Object.keys(OUTCOMES) as Outcome[]

/** Where the Pemilik records how a Temu Janji ended, or corrects or clears that. */
export function MarkOutcome({ data, temuJanji }: { data: DataLayer; temuJanji: TemuJanji }) {
  const { date, time, outcome } = temuJanji
  // Another device may have deleted or marked it. It then leaves the list, but what went wrong must stay to be read.
  const { busy, save } = useSave({ showsProblem: false })
  const { title } = usePelanggan(data, temuJanji)
  const isStarted = hasStarted(temuJanji, useNow(data))
  const what = `Temu Janji ${title} pada ${showDate(date)}`

  const mark = (next: Outcome | null) =>
    void save(
      () => data.temuJanji.mark(temuJanji, next),
      next ? `${what} ditanda ${OUTCOMES[next]}.` : `Status ${what} dikosongkan.`,
    )

  return (
    <div className="mark-outcome" role="group" aria-label={`Status ${what}`}>
      <div className="actions">
        {CHOICES.filter((choice) => choice !== outcome).map((choice) => (
          <button
            key={choice}
            type="button"
            className="button-outline"
            onClick={() => mark(choice)}
            disabled={busy || (needsStart(choice) && !isStarted)}
          >
            {OUTCOMES[choice]}
          </button>
        ))}
        {outcome && (
          <button type="button" className="button-outline" onClick={() => mark(null)} disabled={busy}>
            Kosongkan Status
          </button>
        )}
      </div>
      {!isStarted && (
        <p className="meta-note">
          Selesai dan Tidak Hadir boleh ditanda mulai {showDate(date)}, {showTime(time)}.
        </p>
      )}
    </div>
  )
}
