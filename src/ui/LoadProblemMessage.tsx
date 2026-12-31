import type { LoadProblem } from '../data/reading.ts'

const MESSAGES: Record<LoadProblem, (what: string) => string> = {
  offline: (what) => `Tiada sambungan internet, jadi ${what.toLowerCase()} terkini tidak dapat dimuatkan.`,
  failed: (what) => `${what} terkini tidak dapat dimuatkan. Tunggu sebentar, kemudian cuba lagi.`,
}

/** What the Pemilik reads when a list, or the details of one record, cannot be loaded. */
export function LoadProblemMessage(props: { what?: 'Senarai' | 'Maklumat' | 'Sejarah'; problem: LoadProblem | null; onRetry: () => void }) {
  const { what = 'Senarai', problem, onRetry } = props
  return (
    problem && (
      <div className="load-problem">
        <p className="attention" role="alert">
          {MESSAGES[problem](what)}
        </p>
        <button type="button" className="button-outline" onClick={onRetry}>
          Cuba Lagi
        </button>
      </div>
    )
  )
}
