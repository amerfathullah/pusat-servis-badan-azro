import type { Status } from '../data/temu-janji.ts'

/** How a Temu Janji ended, as a word. Belum Disahkan also stands out by colour. */
export const StatusBadge = ({ status }: { status: Status }) => (
  <span className={status === 'Belum Disahkan' ? 'badge badge-accent' : 'badge'}>{status}</span>
)
