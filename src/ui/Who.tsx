import { titleOf, type Pelanggan } from '../data/pelanggan.ts'
import { showPhone } from '../phone.ts'

/** A Pelanggan by name and number, or by the only one of these there is. */
export const Who = ({ pelanggan }: { pelanggan: Pelanggan }) => (
  <span>
    {titleOf(pelanggan)}
    {pelanggan.name && pelanggan.phone && ` · ${showPhone(pelanggan.phone)}`}
  </span>
)
