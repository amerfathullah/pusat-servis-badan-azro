import type { Firestore } from 'firebase-admin/firestore'

/** The allowed list. It is set by hand in each project, so a reset never touches it. */
const ALLOWED_LIST = 'akses'

/** Empties the test database, except the allowed list, and loads invented data. */
export async function resetTestData(db: Firestore): Promise<void> {
  for (const collection of await db.listCollections()) {
    if (collection.id !== ALLOWED_LIST) await db.recursiveDelete(collection)
  }
  await db.doc('tetapan/utama').set({ namaPerniagaan: 'Pusat Servis Contoh (Ujian)' })
}
