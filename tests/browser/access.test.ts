import { expect, test } from '@playwright/test'
import { allow, disallow, openSignedIn, openSignedOut, PEMILIK, signIn, tab } from './azro.ts'

test('Lagi shows the business name from the database', async ({ page }) => {
  await openSignedIn(page, PEMILIK)
  await tab(page, 'Lagi').tap()

  await expect(page.getByText('Pusat Servis Contoh (Ujian)')).toBeVisible()
})

test('the Pemilik stays signed in until Log Keluar', async ({ page }) => {
  await openSignedIn(page, PEMILIK)
  await page.goto('/lagi')
  await page.getByRole('button', { name: 'Log Keluar' }).tap()
  await expect(page.getByRole('button', { name: 'Log masuk dengan Google' })).toBeVisible()

  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Log masuk dengan Google' })).toBeVisible()
  await expect(page.getByText('Sesi anda telah tamat')).toBeHidden()
})

test('an account that is not allowed sees a message, no data and a way out', async ({ page }) => {
  await openSignedOut(page, '/lagi')
  await signIn(page, 'orang.lain@example.com')

  await expect(page.getByRole('heading', { name: 'Akaun ini tidak dibenarkan' })).toBeVisible()
  await expect(page.getByRole('navigation')).toBeHidden()
  await expect(page.getByText('Pusat Servis Contoh (Ujian)')).toBeHidden()

  await page.getByRole('button', { name: 'Log Keluar' }).tap()
  await expect(page.getByRole('button', { name: 'Log masuk dengan Google' })).toBeVisible()
})

test('losing access while the app is open explains it and offers sign-in again', async ({ page }, { project }) => {
  const email = `hilang.akses.${project.name}@example.com`
  await allow(email)
  await openSignedIn(page, email)
  await tab(page, 'Lagi').tap()
  await tab(page, 'Kewangan').tap()
  // Until Kewangan is on screen, going back is not a move that the app would check.
  await expect(page.getByRole('heading', { level: 1, name: 'Kewangan' })).toBeVisible()

  await disallow(email)
  // Back, not a tab: the app may already have noticed and taken the tabs away.
  await page.goBack()

  await expect(page.getByRole('heading', { name: 'Akses anda telah ditamatkan' })).toBeVisible()
  await expect(page.getByText('Pusat Servis Contoh (Ujian)')).toBeHidden()
  await page.getByRole('button', { name: 'Log masuk semula' }).tap()
  await expect(page.getByRole('button', { name: 'Log masuk dengan Google' })).toBeVisible()
})

test('closing the Google window leaves a message, not an error', async ({ page }) => {
  await page.goto('/')
  const popupOpened = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Log masuk dengan Google' }).click()
  await (await popupOpened).close()

  await expect(page.getByRole('alert')).toContainText('Log masuk tidak selesai')
})
