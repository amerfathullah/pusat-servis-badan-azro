import { expect, test, type Page } from '@playwright/test'
import { button, openSignedIn, PEMILIK } from './azro.ts'

export const entry = (page: Page, text: string) => page.getByRole('listitem').filter({ hasText: text })
export const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true })
export const form = (page: Page) => page.getByRole('form', { name: /^(Tambah|Ubah) Temu Janji$/ })
export const create = (page: Page) => page.getByRole('link', { name: 'Tambah Temu Janji' })
export const field = (page: Page, label: string) => form(page).getByLabel(label, { exact: true })
export const servis = (page: Page, name: string) => form(page).getByRole('group', { name: 'Servis' }).getByRole('button', { name })
export const day = (page: Page, name: 'Belum Disahkan' | 'Hari ini' | 'Akan datang') => page.getByRole('region', { name })

/** A date in Malaysia, some days from now, as 2026-12-31. */
export function dateIn(days: number) {
  return new Date(Date.now() + (days * 24 + 8) * 3_600_000).toISOString().slice(0, 10)
}
export const shown = (date: string) => date.split('-').reverse().join('/')

/**
 * Sets the clock, and lets the app see it as if the Pemilik came back to it. Use a day before today: the sign-in would
 * look expired by a later clock.
 */
export async function setClock(page: Page, days: number, time: string) {
  await page.clock.setFixedTime(new Date(`${dateIn(days)}T${time}:00+08:00`))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
}

/** One line in the details of a record. */
export const detail = (page: Page, term: string) =>
  page.locator('dt', { hasText: new RegExp(`^${term}$`) }).locator('xpath=following-sibling::dd[1]')

/** Opens a Temu Janji from the list it is in. */
export async function open(page: Page, name: string) {
  await entry(page, name).getByRole('link').tap()
  await expect(title(page, 'Temu Janji')).toBeVisible()
}

export async function openForm(page: Page) {
  await openSignedIn(page, PEMILIK)
  await create(page).tap()
  await expect(servis(page, 'Urutan Refleksologi')).toBeVisible()
}

export async function fill(page: Page, values: { date?: string; time?: string; name?: string; phone?: string }) {
  if (values.date !== undefined) await field(page, 'Tarikh').fill(values.date)
  if (values.time !== undefined) await field(page, 'Masa').fill(values.time)
  if (values.name !== undefined) await field(page, 'Nama').fill(values.name)
  if (values.phone !== undefined) await field(page, 'Nombor telefon').fill(values.phone)
}

export async function book(page: Page, values: { date?: string; time: string; name: string }) {
  await create(page).tap()
  await fill(page, values)
  await servis(page, 'Urutan Refleksologi').tap()
  await button(page, 'Simpan').tap()
  await expect(title(page, 'Hari Ini')).toBeVisible()
}

/** A month that no other test books in, such as 2041-03, for tests that count. Give each test its own number. */
export const ownMonth = (number: number) => `${(test.info().project.name === 'phone' ? 2040 : 2070) + number}-03`

/** Opens a month from Hari Ini. */
export async function openMonth(page: Page, month: string) {
  await page.getByRole('link', { name: 'Hari Ini' }).tap()
  await page.getByRole('link', { name: 'Lihat bulan' }).tap()
  await page.getByLabel('Pilih bulan').fill(month)
  await expect(monthDay(page, 1)).toBeVisible()
}

/** A day in the month being viewed. */
export const monthDay = (page: Page, number: number) => page.getByRole('link', { name: new RegExp(`^\\p{L}+, ${number} `, 'u') })
