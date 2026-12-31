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
