import type { SaveProblem } from '../data/saving.ts'

const MESSAGES: Record<SaveProblem, string> = {
  offline: 'Tiada sambungan internet. Tiada apa-apa disimpan. Sambungkan peranti ini ke internet, kemudian cuba lagi.',
  unsure:
    'Sambungan terputus semasa menyimpan, jadi aplikasi tidak pasti sama ada perubahan ini telah disimpan. Semak senarai sebelum mencuba lagi.',
  missing: 'Rekod ini telah dipadam, mungkin pada peranti lain. Tiada apa-apa disimpan.',
  changed: 'Rekod ini telah berubah sejak itu, mungkin pada peranti lain. Perubahan yang lebih baharu dikekalkan.',
  taken: 'Nombor telefon itu kini digunakan oleh Pelanggan lain. Tiada apa-apa disimpan.',
  failed: 'Berlaku masalah yang tidak dijangka. Tiada apa-apa disimpan. Tunggu sebentar, kemudian cuba lagi.',
}

/** What the Pemilik reads when a change, or its Undur, does not go through. */
export function SaveProblemMessage({ problem }: { problem: SaveProblem | null }) {
  return (
    problem && (
      <p className="attention" role="alert">
        {MESSAGES[problem]}
      </p>
    )
  )
}
