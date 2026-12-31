import { expect, test } from 'vitest'
import { resetTestData } from '../../scripts/test-data.ts'
import { adminDb, openApp, PEMILIK, seed } from './harness.ts'

test('a reset removes old records, loads invented data and keeps the allowed list', async () => {
  await seed()
  await adminDb.doc('pelanggan/lama').set({ nama: 'Pelanggan Lama' })
  await adminDb.doc('pelanggan/lama/catatan/satu').set({ teks: 'Contoh' })
  await adminDb.doc('tetapan/utama').set({ namaPerniagaan: 'Nama Lama' })

  await resetTestData(adminDb)

  expect(await adminDb.doc('pelanggan/lama').get().then((record) => record.exists)).toBe(false)
  expect(await adminDb.doc('pelanggan/lama/catatan/satu').get().then((record) => record.exists)).toBe(false)
  const app = await openApp()
  await app.googleSignIn(PEMILIK)
  expect(await app.waitForAccess('allowed')).toMatchObject({
    settings: { businessName: 'Pusat Servis Contoh (Ujian)' },
  })
})
