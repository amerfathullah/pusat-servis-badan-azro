import type { SaveProblem } from '../data/saving.ts'

const MESSAGES: Record<SaveProblem, string> = {
  offline: 'Tiada sambungan internet. Tiada apa-apa disimpan. Sambungkan peranti ini ke internet, kemudian cuba lagi.',
  unsure:
    'Sambungan terputus semasa menyimpan, jadi aplikasi tidak pasti sama ada perubahan ini telah disimpan. Semak senarai sebelum mencuba lagi.',
  missing: 'Rekod ini telah dipadam, mungkin pada peranti lain. Tiada apa-apa disimpan.',
  changed: 'Rekod ini telah berubah sejak itu, mungkin pada peranti lain. Perubahan yang lebih baharu dikekalkan.',
  taken: 'Nombor telefon itu kini digunakan oleh Pelanggan lain. Tiada apa-apa disimpan.',
  'saved-before':
    'Temu Janji ini sudah disimpan pada percubaan sebelum ini, jadi ia tidak disimpan sekali lagi. Lihat di Hari Ini jika tarikhnya hari ini atau akan datang.',
  'servis-gone':
    'Servis yang dipilih telah dipadam, mungkin pada peranti lain. Tiada apa-apa disimpan. Semak Servis dan Jumlah, kemudian simpan semula.',
  'pelanggan-gone':
    'Pelanggan yang dipilih telah dipadam, mungkin pada peranti lain. Tiada apa-apa disimpan. Pilih Pelanggan lain, kemudian simpan semula.',
  'undo-pelanggan-gone':
    'Pelanggan asal Temu Janji ini telah dipadam, mungkin pada peranti lain, jadi perubahan ini tidak boleh diundurkan. Tiada apa-apa diubah.',
  'servis-used':
    'Servis ini pernah digunakan dalam Temu Janji, jadi tidak boleh dipadam. Sembunyikan Servis ini jika tidak mahu menawarkannya lagi.',
  'pelanggan-used':
    'Pelanggan ini sudah digunakan dalam Temu Janji lain, jadi penambahannya tidak boleh diundurkan. Tiada apa-apa diubah.',
  'not-started':
    'Temu Janji ini belum bermula, jadi Selesai dan Tidak Hadir belum boleh ditanda. Tiada apa-apa disimpan. Batal boleh ditanda pada bila-bila masa.',
  'has-outcome':
    'Temu Janji ini sudah ditanda Selesai atau Tidak Hadir, jadi tidak boleh dipindahkan ke masa yang belum tiba. Tiada apa-apa disimpan. Tekan Kembali dan kosongkan statusnya dahulu, kemudian ubah semula.',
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
