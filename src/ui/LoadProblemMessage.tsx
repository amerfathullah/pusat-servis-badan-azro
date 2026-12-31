import type { LoadProblem } from '../data/reading.ts'

const MESSAGES: Record<LoadProblem, string> = {
  offline: 'Tiada sambungan internet, jadi senarai terkini tidak dapat dimuatkan.',
  failed: 'Senarai terkini tidak dapat dimuatkan. Tunggu sebentar, kemudian cuba lagi.',
}

/** What the Pemilik reads when records cannot be loaded, with a way to try again. */
export function LoadProblemMessage({ problem, onRetry }: { problem: LoadProblem | null; onRetry: () => void }) {
  return (
    problem && (
      <div className="load-problem">
        <p className="attention" role="alert">
          {MESSAGES[problem]}
        </p>
        <button type="button" className="button-outline" onClick={onRetry}>
          Cuba Lagi
        </button>
      </div>
    )
  )
}
