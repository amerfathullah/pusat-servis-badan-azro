import { statusOf } from '../data/temu-janji.ts'

/** How a Temu Janji ended, as a word. Belum Disahkan also stands out by colour. */
export const Status = ({ word }: { word: NonNullable<ReturnType<typeof statusOf>> }) => (
  <span className={word === 'Belum Disahkan' ? 'badge attention' : 'badge'}>{word}</span>
)
