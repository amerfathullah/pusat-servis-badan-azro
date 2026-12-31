import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import { resetTestData } from './test-data.ts'

/** Invented accounts for the local emulators only. The real list never enters the repository. */
export const LOCAL_PEMILIK = 'pemilik@example.com'

/** Fills the local emulators for development and browser tests. */
export async function loadLocalData(db: Firestore): Promise<void> {
  await db.doc('akses/dibenarkan').set({ emel: FieldValue.arrayUnion(LOCAL_PEMILIK) }, { merge: true })
  await resetTestData(db)
}
