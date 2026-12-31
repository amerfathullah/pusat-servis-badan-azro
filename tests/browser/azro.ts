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
