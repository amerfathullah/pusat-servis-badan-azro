import type { ReactNode } from 'react'

/** One line in the details of a record. */
export function Detail({ label, value }: { label: string; value: ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value ?? 'Belum diisi'}</dd>
    </>
  )
}
