import { expect, type Page } from '@playwright/test'
import { initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

export { LOCAL_PEMILIK as PEMILIK } from '../../scripts/local-data.ts'

process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
const adminDb = getFirestore(initializeApp({ projectId: 'demo-azro' }, crypto.randomUUID()))
const allowedList = adminDb.doc('akses/dibenarkan')

export const allow = (email: string) => allowedList.set({ emel: FieldValue.arrayUnion(email) }, { merge: true })
export const disallow = (email: string) => allowedList.update({ emel: FieldValue.arrayRemove(email) })

/** Opens the app signed out, ready for `signIn`. */
export async function openSignedOut(page: Page, path = '/') {
  // The emulator's window ignores clicks until its styling arrives from a CDN, and works without it.
  // Blocked before the page opens: doing it while Firebase adds its hidden frame can swallow the first click.
  await page.context().route(/^https:\/\/(unpkg\.com|fonts\.googleapis\.com)\//, (route) => route.abort())
  await page.goto(path)
}

/** Signs in through the real button. The Authentication emulator stands in for Google's window. */
export async function signIn(page: Page, email: string) {
  const popupOpened = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Log masuk dengan Google' }).click()
  const popup = await popupOpened
  await popup.waitForLoadState()
  await popup.getByRole('button', { name: 'Add new account' }).click()
  await popup.locator('#email-input').fill(email)
  const closed = popup.waitForEvent('close')
  await popup.getByRole('button', { name: 'Sign in with Google.com' }).click()
  await closed
}

export async function openSignedIn(page: Page, email: string) {
  await openSignedOut(page)
  await signIn(page, email)
  await expect(page.getByRole('heading', { level: 1, name: 'Hari Ini' })).toBeVisible()
}

export const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name })

export const nothingSaved = 'Tiada sambungan internet. Tiada apa-apa disimpan.'
export const mayBeSaved = 'aplikasi tidak pasti sama ada perubahan ini telah disimpan'

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
/** Found by its words, because a lost connection can also stop the list from loading and say so. */
export const alert = (page: Page, text: string) => page.getByRole('alert').filter({ hasText: text })
export const uniqueName = (name: string) => `${name} ${crypto.randomUUID().slice(0, 8)}`

/** Everything that can be tapped is at least 44px, and nothing runs off the side. */
export async function expectLargeTargets(page: Page) {
  // Measured all at once, because the Undur message can go away and the list can change in between.
  const sizes = await page
    .locator('main, .toast, dialog')
    .locator('a, button, input, textarea')
    .or(page.locator('.button-floating'))
    .evaluateAll((elements) =>
      elements.map((element) => {
        const { width, height } = element.getBoundingClientRect()
        return { target: element.textContent, width, height }
      }),
    )
  expect(sizes.length).toBeGreaterThan(0)
  expect(sizes.filter(({ width, height }) => width < 44 || height < 44)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
}

/** Saves a Pelanggan the way another device would, without this page knowing. */
export async function addPelangganElsewhere(name: string, notes: string | null = null, phone: string | null = null) {
  const record = { nama: name, telefon: phone, alamat: null, catatan: notes, tinjauan: null, kaliSebelum: 0, versi: 1 }
  const { id } = await adminDb.collection('pelanggan').add(record)
  if (phone) await adminDb.doc(`nomborTelefon/${phone}`).set({ pelanggan: id, versi: 1 })
}

/** Deletes the Temu Janji of a Pelanggan the way another device would, without this page knowing. */
export async function deleteTemuJanjiElsewhere(name: string) {
  const { docs: people } = await adminDb.collection('pelanggan').where('nama', '==', name).get()
  const { docs } = await adminDb.collection('temuJanji').where('pelanggan', '==', people[0]!.id).get()
  await adminDb.batch().delete(docs[0]!.ref).delete(adminDb.doc(`kiraanPelanggan/${people[0]!.id}`)).commit()
}

/** An invented mobile number, as 012-345 6789. */
export function uniqueNumber() {
  const digits = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 10_000_000).padStart(7, '0')
  return `012-${digits.slice(0, 3)} ${digits.slice(3)}`
}
