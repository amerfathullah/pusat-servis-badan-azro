import type { ReactNode } from 'react'
import { titleOf, type Pelanggan } from '../data/pelanggan.ts'

/** Says who already has the phone number, with the way forward as `children`. */
export function NumberTaken({ holder, children }: { holder: Pelanggan; children: ReactNode }) {
  return (
    <div className="taken">
      <p className="attention" role="alert">
        {holder.name
          ? `Nombor telefon ini sudah digunakan oleh ${holder.name}. Tiada apa-apa disimpan.`
          : `Nombor telefon ${titleOf(holder)} sudah ada pada Pelanggan lain yang belum bernama. Tiada apa-apa disimpan.`}
      </p>
      {children}
    </div>
  )
}
