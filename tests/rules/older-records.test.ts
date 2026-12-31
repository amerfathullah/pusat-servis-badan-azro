import { beforeEach, expect, test } from 'vitest'
import { adminDb, openAsPemilik, seed } from './harness.ts'

// Records exactly as earlier releases saved them, with invented data.
//
// When a stored format changes, add an example of the new format and keep the
// old ones: live records may still be in any of them. A new kind of record gets
// its own list and test, which read it, then change it, through the data layer.

const SETTINGS = [
  {
    savedBy: 'the first release',
    record: { namaPerniagaan: 'Pusat Servis Lama (Contoh)' },
    reads: { businessName: 'Pusat Servis Lama (Contoh)' },
  },
]

beforeEach(() => seed())

test.each(SETTINGS)('settings saved by $savedBy can be read and changed', async ({ record, reads }) => {
  await adminDb.doc('tetapan/utama').set(record)

  const app = await openAsPemilik()
  expect(app.data.access()).toEqual({ status: 'allowed', settings: reads })

  // The access rules check the whole record on a save, old fields included.
  await app.data.saveBusinessName('Pusat Servis Baharu (Contoh)')
  expect(app.data.access()).toEqual({
    status: 'allowed',
    settings: { ...reads, businessName: 'Pusat Servis Baharu (Contoh)' },
  })
})

const SERVIS = [
  {
    savedBy: 'the first release with a Servis list',
    id: 'bekam',
    record: { nama: 'Bekam Lama (Contoh)', harga: 4550, tempoh: 45, tersembunyi: true, versi: 7 },
    reads: { id: 'bekam', name: 'Bekam Lama (Contoh)', price: 4550, minutes: 45, hidden: true, canDelete: false },
  },
]

test.each(SERVIS)('a Servis saved by $savedBy can be read and changed', async ({ id, record, reads }) => {
  await adminDb.doc(`servis/${id}`).set(record)

  const app = await openAsPemilik()
  expect(await app.data.servis.load()).toMatchObject({ problem: null, servis: [reads] })

  expect(await app.data.servis.edit(id, { name: 'Bekam (Contoh)', price: 5000, minutes: 60 })).toMatchObject({
    problem: null,
  })
  expect(await app.data.servis.load()).toMatchObject({
    servis: [{ ...reads, name: 'Bekam (Contoh)', price: 5000, minutes: 60 }],
  })
})

const PELANGGAN = [
  {
    savedBy: 'the first release with Pelanggan',
    id: 'pelanggan-lama',
    record: {
      nama: 'Aminah Lama (Contoh)',
      telefon: '+60123456789',
      alamat: '1 Jalan Contoh',
      catatan: 'Contoh',
      tinjauan: 'kawan-keluarga',
      kaliSebelum: 12,
      versi: 7,
    },
    number: { pelanggan: 'pelanggan-lama', versi: 2 },
    reads: {
      id: 'pelanggan-lama',
      name: 'Aminah Lama (Contoh)',
      phone: '+60123456789',
      address: '1 Jalan Contoh',
      notes: 'Contoh',
      tinjauan: 'kawan-keluarga',
      earlierVisits: 12,
    },
  },
  {
    savedBy: 'the first release with Pelanggan, with only a number',
    id: 'nombor-sahaja',
    record: { nama: null, telefon: '+60123456789', alamat: null, catatan: null, tinjauan: null, kaliSebelum: 0, versi: 1 },
    number: { pelanggan: 'nombor-sahaja', versi: 1 },
    reads: { id: 'nombor-sahaja', name: null, phone: '+60123456789', address: null, notes: null, tinjauan: null, earlierVisits: 0 },
  },
] as const

test.each(PELANGGAN)('a Pelanggan saved by $savedBy can be read and changed', async ({ id, record, number, reads }) => {
  await adminDb.doc(`pelanggan/${id}`).set(record)
  await adminDb.doc(`nomborTelefon/${record.telefon}`).set(number)

  const app = await openAsPemilik()
  expect(await app.data.pelanggan.load()).toBeNull()
  expect(app.data.pelanggan.list()).toEqual([reads])

  // The old number record says who has the number, and can be freed.
  expect(await app.data.pelanggan.add({ ...reads, name: 'Budi (Contoh)' })).toEqual({ problem: 'taken', holder: reads })
  const changed = { ...reads, name: 'Aminah (Contoh)', phone: '+60198765432' }
  expect(await app.data.pelanggan.edit(id, changed)).toMatchObject({ problem: null })
  expect(app.data.pelanggan.list()).toEqual([changed])
  expect(await app.data.pelanggan.add({ ...reads, name: 'Budi (Contoh)' })).toMatchObject({ problem: null })
})

const TEMU_JANJI = [
  {
    savedBy: 'the first release with Temu Janji',
    id: 'temu-janji-lama',
    record: {
      tarikh: '2026-12-15',
      masa: '14:30',
      bilangan: 7,
      pelanggan: 'pelanggan-lama',
      servis: [{ id: 'servis-lama', nama: 'Bedak Lama (Contoh)', harga: 3050, tempoh: 30 }],
      pakejPenuh: null,
      jumlah: 3000,
      versi: 1,
    },
    reads: {
      id: 'temu-janji-lama',
      date: '2026-12-15',
      time: '14:30',
      bilangan: 7,
      pelanggan: 'pelanggan-lama',
      servis: [{ id: 'servis-lama', name: 'Bedak Lama (Contoh)', price: 3050, minutes: 30 }],
      pakejPenuh: null,
      jumlah: 3000,
    },
  },
  {
    savedBy: 'the first release with Temu Janji, with Pakej Penuh',
    id: 'pakej-lama',
    record: {
      tarikh: '2026-12-31',
      masa: '09:00',
      bilangan: 7,
      pelanggan: 'pelanggan-lama',
      servis: [
        { id: 'urutan-seluruh-badan', nama: 'Urutan Seluruh Badan', harga: 5000, tempoh: 60 },
        { id: 'urutan-refleksologi', nama: 'Urutan Refleksologi', harga: 5000, tempoh: 60 },
        { id: 'bekam', nama: 'Bekam', harga: 5000, tempoh: 60 },
        { id: 'sauna', nama: 'Sauna', harga: 5000, tempoh: 60 },
      ],
      pakejPenuh: { id: 'pakej-penuh', nama: 'Pakej Penuh', harga: 15000, tempoh: 180 },
      jumlah: 0,
      versi: 1,
    },
    reads: {
      id: 'pakej-lama',
      date: '2026-12-31',
      time: '09:00',
      bilangan: 7,
      pelanggan: 'pelanggan-lama',
      servis: [
        { id: 'urutan-seluruh-badan', name: 'Urutan Seluruh Badan', price: 5000, minutes: 60 },
        { id: 'urutan-refleksologi', name: 'Urutan Refleksologi', price: 5000, minutes: 60 },
        { id: 'bekam', name: 'Bekam', price: 5000, minutes: 60 },
        { id: 'sauna', name: 'Sauna', price: 5000, minutes: 60 },
      ],
      pakejPenuh: { id: 'pakej-penuh', name: 'Pakej Penuh', price: 15000, minutes: 180 },
      jumlah: 0,
    },
  },
  {
    savedBy: 'the first release with outcomes, without one',
    id: 'belum-ditanda',
    record: {
      tarikh: '2026-12-15',
      masa: '14:30',
      bilangan: 7,
      pelanggan: 'pelanggan-lama',
      servis: [{ id: 'servis-lama', nama: 'Bedak Lama (Contoh)', harga: 3050, tempoh: 30 }],
      pakejPenuh: null,
      jumlah: 3050,
      hasil: null,
      versi: 1,
    },
    reads: {
      id: 'belum-ditanda',
      date: '2026-12-15',
      time: '14:30',
      bilangan: 7,
      pelanggan: 'pelanggan-lama',
      servis: [{ id: 'servis-lama', name: 'Bedak Lama (Contoh)', price: 3050, minutes: 30 }],
      pakejPenuh: null,
      jumlah: 3050,
      outcome: null,
    },
  },
  {
    savedBy: 'the first release with outcomes, with one',
    id: 'batal-lama',
    record: {
      tarikh: '2026-12-15',
      masa: '14:30',
      bilangan: 7,
      pelanggan: 'pelanggan-lama',
      servis: [{ id: 'servis-lama', nama: 'Bedak Lama (Contoh)', harga: 3050, tempoh: 30 }],
      pakejPenuh: null,
      jumlah: 3050,
      hasil: 'batal',
      versi: 2,
    },
    reads: {
      id: 'batal-lama',
      date: '2026-12-15',
      time: '14:30',
      bilangan: 7,
      pelanggan: 'pelanggan-lama',
      servis: [{ id: 'servis-lama', name: 'Bedak Lama (Contoh)', price: 3050, minutes: 30 }],
      pakejPenuh: null,
      jumlah: 3050,
      outcome: 'batal',
    },
  },
]

/** The records that release kept beside a Temu Janji. */
const BESIDE_TEMU_JANJI = {
  'bilanganBulan/2026-12': { terakhir: 7, versi: 7 },
  'kiraanPelanggan/pelanggan-lama': { temuJanji: 1, versi: 3 },
  'servisDigunakan/servis-lama': { versi: 1 },
  'servis/servis-lama': { nama: 'Bedak Lama (Contoh)', harga: 3050, tempoh: 30, tersembunyi: false, versi: 1 },
  'pelanggan/pelanggan-lama': {
    nama: 'Aminah Lama (Contoh)',
    telefon: null,
    alamat: null,
    catatan: null,
    tinjauan: null,
    kaliSebelum: 0,
    versi: 1,
  },
}

/** Puts a Temu Janji in the database with everything that was kept beside it. */
async function store(id: string, record: object) {
  await adminDb.doc(`temuJanji/${id}`).set(record)
  for (const [path, beside] of Object.entries(BESIDE_TEMU_JANJI)) await adminDb.doc(path).set(beside)
}

/** Those from before there were outcomes read as having none. */
const withOutcome = <Reads extends object>(reads: Reads) => ({ outcome: null, ...reads })

test.each(TEMU_JANJI)('a Temu Janji saved by $savedBy can be read, and the next one follows it', async ({ id, record, reads: details }) => {
  const reads = withOutcome(details)
  await store(id, record)

  const app = await openAsPemilik({ clock: () => new Date('2026-12-15T04:00:00Z') })
  expect(await app.data.temuJanji.load()).toBeNull()
  expect(app.data.temuJanji.list()).toEqual([reads])

  // The counter, the count and the mark are all read and changed by the next one and its Undur.
  const { date, time, servis, pakejPenuh, jumlah, pelanggan } = reads
  const added = await app.data.temuJanji.add({ date, time, servis, pakejPenuh, jumlah, pelanggan })
  expect(app.data.temuJanji.list()).toMatchObject([{ bilangan: 7 }, { bilangan: 8 }])
  if (added.problem !== null) throw new Error(`not saved: ${added.problem}`)
  expect(await added.undo()).toBeNull()
  expect(app.data.temuJanji.list()).toEqual([reads])
  expect(await app.data.servis.remove('servis-lama')).toEqual({ problem: 'servis-used' })
})

test.each(TEMU_JANJI)('a Temu Janji saved by $savedBy can be edited, moved and deleted, and each undone', async ({ id, record, reads: details }) => {
  const reads = withOutcome(details)
  await store(id, record)

  const app = await openAsPemilik({ clock: () => new Date('2026-12-15T04:00:00Z') })
  expect(await app.data.temuJanji.open(id)).toBeNull()
  const { date, servis, pakejPenuh, jumlah, pelanggan } = reads
  const same = { date, time: '10:00', servis, pakejPenuh, jumlah, pelanggan }
  expect(await app.data.temuJanji.edit(id, same)).toMatchObject({ problem: null })
  expect(app.data.temuJanji.get(id)).toEqual({ ...reads, time: '10:00' })

  const someoneNew = { name: 'Budi (Contoh)', phone: null, address: null, notes: null, tinjauan: null, earlierVisits: 0 }
  const moved = await app.data.temuJanji.edit(id, { ...same, date: '2027-01-01', pelanggan: someoneNew })
  expect(app.data.temuJanji.get(id)).toMatchObject({ date: '2027-01-01', bilangan: 1 })
  if (moved.problem !== null) throw new Error(`not saved: ${moved.problem}`)
  expect(await moved.undo()).toBeNull()

  const removed = await app.data.temuJanji.remove(id)
  expect(app.data.temuJanji.get(id)).toBeNull()
  if (removed.problem !== null) throw new Error(`not saved: ${removed.problem}`)
  expect(await removed.undo()).toBeNull()
  expect(app.data.temuJanji.get(id)).toEqual({ ...reads, time: '10:00' })
})

test.each(TEMU_JANJI)('a Temu Janji saved by $savedBy can be given an outcome, which can be cleared and undone', async ({ id, record, reads: details }) => {
  const reads = withOutcome(details)
  await store(id, record)

  const app = await openAsPemilik({ clock: () => new Date('2026-12-31T04:00:00Z') })
  const { temuJanji } = app.data
  expect(await temuJanji.open(id)).toBeNull()
  const marked = await temuJanji.mark(temuJanji.get(id)!, 'selesai')
  if (marked.problem !== null) throw new Error(`not saved: ${marked.problem}`)
  expect(temuJanji.get(id)).toEqual({ ...reads, outcome: 'selesai' })
  expect(await marked.undo()).toBeNull()
  expect(temuJanji.get(id)).toEqual(reads)
  expect(await temuJanji.mark(temuJanji.get(id)!, null)).toMatchObject({ problem: null })
  expect(temuJanji.get(id)).toEqual({ ...reads, outcome: null })
})

test.each(TEMU_JANJI)('an earlier Temu Janji saved by $savedBy stays in its month and can be opened after Hari Ini was loaded', async ({ id, record, reads: details }) => {
  const reads = withOutcome(details)
  await store(id, record)

  const app = await openAsPemilik({ clock: () => new Date('2027-02-01T04:00:00Z') })
  const { temuJanji } = app.data
  expect(await temuJanji.loadMonth('2026-12')).toBeNull()
  expect(await temuJanji.load()).toBeNull()

  expect(temuJanji.inMonth('2026-12')).toEqual([reads])
  expect(await temuJanji.open(id)).toBeNull()
  expect(temuJanji.get(id)).toEqual(reads)
})
