import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore'
import { beforeEach, expect, test } from 'vitest'
import { adminDb, openApp, openAsPemilik, PEMILIK, seed, STRANGER } from './harness.ts'

const REFUSED = { code: 'permission-denied' }

beforeEach(() => seed())

async function businessNameSeenBy(app: Awaited<ReturnType<typeof openApp>>) {
  await app.data.recheckAccess()
  const access = app.data.access()
  return access.status === 'allowed' ? access.settings.businessName : access.status
}

test('an allowed account saves the business name for every device', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()

  await phone.data.saveBusinessName('Pusat Servis Baharu')

  expect(await businessNameSeenBy(tablet)).toBe('Pusat Servis Baharu')
})

test('a read is refused when signed out', async () => {
  const app = await openApp()
  await app.waitForAccess('signed-out')

  await expect(getDoc(doc(app.db, 'tetapan/utama'))).rejects.toMatchObject(REFUSED)
})

test('a save is refused when signed out', async () => {
  const app = await openApp()
  await app.waitForAccess('signed-out')

  await expect(app.data.saveBusinessName('Nama Lain')).rejects.toMatchObject(REFUSED)

  expect(await businessNameSeenBy(await openAsPemilik())).toBe('Pusat Servis Contoh (Ujian)')
})

test('a save is refused for an account that is not on the allowed list', async () => {
  const app = await openApp()
  await app.googleSignIn(STRANGER)
  await app.waitForAccess('refused')

  await expect(app.data.saveBusinessName('Nama Lain')).rejects.toMatchObject(REFUSED)

  expect(await businessNameSeenBy(await openAsPemilik())).toBe('Pusat Servis Contoh (Ujian)')
})

test('a save is refused for an allowed email that is not verified', async () => {
  const email = `${crypto.randomUUID()}@example.com`
  await seed([PEMILIK, email])
  const app = await openApp()
  await app.unverifiedSignIn(email)
  await app.waitForAccess('refused')

  await expect(app.data.saveBusinessName('Nama Lain')).rejects.toMatchObject(REFUSED)

  expect(await businessNameSeenBy(await openAsPemilik())).toBe('Pusat Servis Contoh (Ujian)')
})

test('a refused save tells the open app that access was lost', async () => {
  const app = await openAsPemilik()
  await seed([])

  await expect(app.data.saveBusinessName('Nama Lain')).rejects.toMatchObject(REFUSED)

  expect(app.data.access()).toEqual({ status: 'refused', email: PEMILIK, lost: true })
})

test('a badly formed business name is refused', async () => {
  const app = await openAsPemilik()

  await expect(app.data.saveBusinessName('')).rejects.toMatchObject(REFUSED)
  await expect(app.data.saveBusinessName('x'.repeat(101))).rejects.toMatchObject(REFUSED)

  expect(app.data.access().status).toBe('allowed')
  expect(await businessNameSeenBy(app)).toBe('Pusat Servis Contoh (Ujian)')
})

test('a save without internet fails, and nothing is saved later', async () => {
  const app = await openAsPemilik()
  await app.connection.cut()

  await expect(app.data.saveBusinessName('Nama Lain')).rejects.toThrow()
  await app.connection.restore()

  expect(await businessNameSeenBy(app)).toBe('Pusat Servis Contoh (Ujian)')
})

test('nobody can read or write a collection without a rule', async () => {
  const app = await openAsPemilik()
  await adminDb.doc('tanpa-peraturan/contoh').set({ nama: 'Contoh' })

  await expect(getDoc(doc(app.db, 'tanpa-peraturan/contoh'))).rejects.toMatchObject(REFUSED)
  await expect(setDoc(doc(app.db, 'tanpa-peraturan/baharu'), { nama: 'Contoh' })).rejects.toMatchObject(REFUSED)
})

test('the app can neither read nor change the allowed list', async () => {
  const app = await openAsPemilik()
  const list = doc(app.db, 'akses/dibenarkan')

  await expect(getDoc(list)).rejects.toMatchObject(REFUSED)
  await expect(setDoc(list, { emel: [PEMILIK, STRANGER] })).rejects.toMatchObject(REFUSED)
  await expect(deleteDoc(list)).rejects.toMatchObject(REFUSED)
})
