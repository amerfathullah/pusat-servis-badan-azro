import { expect, test, type Page } from '@playwright/test'
import {
  addPelangganElsewhere,
  alert,
  button,
  deleteTemuJanjiElsewhere,
  expectLargeTargets,
  mayBeSaved,
  nothingSaved,
  openSignedIn,
  PEMILIK,
  tab,
  uniqueName,
  uniqueNumber,
} from './azro.ts'
import { book, create, dateIn, entry, field, fill, form, monthDay, openMonth, ownMonth, servis, shown, title } from './temu-janji-helpers.ts'

// Like the other tests, each books a Pelanggan of its own, because all share one database.

const detail = (page: Page, term: string) =>
  page.locator('dt', { hasText: new RegExp(`^${term}$`) }).locator('xpath=following-sibling::dd[1]')
const open = async (page: Page, name: string) => {
  await entry(page, name).getByRole('link').tap()
  await expect(title(page, 'Temu Janji')).toBeVisible()
}
const back = (page: Page) => page.getByRole('link', { name: 'Kembali' })

test('a Temu Janji opens with all its details, and its form is filled in with them', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openSignedIn(page, PEMILIK)
  await book(page, { date: dateIn(1), time: '14:30', name })
  await open(page, name)
  await expect(detail(page, 'Pelanggan')).toHaveText(name)
  await expect(detail(page, 'Tarikh')).toContainText(shown(dateIn(1)))
  await expect(detail(page, 'Masa')).toHaveText('2:30 petang')
  await expect(detail(page, 'Servis')).toContainText('Urutan Refleksologi · RM50.00 · 60 minit')
  await expect(detail(page, 'Jumlah')).toHaveText('RM50.00')
  await expect(detail(page, 'Bilangan')).toHaveText(/^\d+$/)

  await button(page, 'Ubah').tap()
  await expect(field(page, 'Tarikh')).toHaveValue(dateIn(1))
  await expect(field(page, 'Masa')).toHaveValue('14:30')
  await expect(form(page).getByRole('group', { name: 'Pelanggan' })).toContainText(name)
  await expect(servis(page, 'Urutan Refleksologi')).toHaveAttribute('aria-pressed', 'true')
  await expect(field(page, 'Jumlah (RM)')).toHaveValue('50.00')

  await fill(page, { time: '16:15' })
  await servis(page, 'Urutan Seluruh Badan').tap()
  await expect(field(page, 'Jumlah (RM)')).toHaveValue('100.00')
  await field(page, 'Jumlah (RM)').fill('90')
  await button(page, 'Simpan').tap()
  await expect(page.getByText(`Temu Janji ${name} pada ${shown(dateIn(1))} dikemas kini.`)).toBeVisible()
  await expect(detail(page, 'Masa')).toHaveText('4:15 petang')

  // The discount stays when the Servis change after that.
  await button(page, 'Ubah').tap()
  await servis(page, 'Urutan Seluruh Badan').tap()
  await expect(field(page, 'Jumlah (RM)')).toHaveValue('90.00')
  await button(page, 'Guna RM50.00').tap()
  await expect(field(page, 'Jumlah (RM)')).toHaveValue('50.00')
  await button(page, 'Kembali').tap()
  await expect(detail(page, 'Jumlah')).toHaveText('RM90.00')

  await back(page).tap()
  await expect(entry(page, name)).toContainText('4:15 petang')
  await expect(entry(page, name)).toContainText('RM90.00')
})

test('a Temu Janji is moved to another month, found there, and the move is undone', async ({ page }) => {
  const name = uniqueName('Aminah')
  const month = ownMonth(1)
  await openSignedIn(page, PEMILIK)
  await book(page, { time: '14:30', name })
  await open(page, name)
  await button(page, 'Ubah').tap()
  await fill(page, { date: `${month}-20` })
  await button(page, 'Simpan').tap()
  await expect(detail(page, 'Tarikh')).toContainText(`20/03/${month.slice(0, 4)}`)
  await expect(detail(page, 'Bilangan')).toHaveText('1')

  await openMonth(page, month)
  await expect(monthDay(page, 20)).toHaveAccessibleName(/, 1 Temu Janji$/)
  await monthDay(page, 20).tap()
  await expect(entry(page, name)).toContainText('2:30 petang')
  await button(page, 'Undur').tap()

  await expect(page.getByText('Perubahan telah diundurkan.')).toBeVisible()
  await expect(monthDay(page, 20)).toHaveAccessibleName(/, tiada Temu Janji$/)
  await expect(entry(page, name)).toHaveCount(0)
  await tab(page, 'Hari Ini').tap()
  await expect(page.getByRole('region', { name: 'Hari ini' })).toContainText(name)
})

test('deleting asks first, naming the Pelanggan, date and time, and can be undone', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openSignedIn(page, PEMILIK)
  await book(page, { time: '10:45', name })
  await open(page, name)

  await button(page, 'Padam').tap()
  const dialog = page.getByRole('dialog')
  for (const words of [name, shown(dateIn(0)), '10:45 pagi']) await expect(dialog).toContainText(words)
  await dialog.getByRole('button', { name: 'Kembali' }).tap()
  await expect(dialog).toHaveCount(0)
  await expect(detail(page, 'Masa')).toHaveText('10:45 pagi')

  await button(page, 'Padam').tap()
  await expectLargeTargets(page)
  await dialog.getByRole('button', { name: 'Padam' }).tap()
  await expect(title(page, 'Hari Ini')).toBeVisible()
  await expect(page.getByText(`Temu Janji ${name} pada ${shown(dateIn(0))} dipadam.`)).toBeVisible()
  await expect(entry(page, name)).toHaveCount(0)

  await button(page, 'Undur').tap()
  await expect(entry(page, name)).toContainText('10:45 pagi')
})

test('the Pelanggan of a Temu Janji can be changed to someone in the list, or to someone new', async ({ page }) => {
  const [first, known, added] = [uniqueName('Aminah'), uniqueName('Budi'), uniqueName('Citra')] as const
  await addPelangganElsewhere(known)
  await openSignedIn(page, PEMILIK)
  await book(page, { time: '11:30', name: first })

  await open(page, first)
  await button(page, 'Ubah').tap()
  await button(page, 'Tukar').tap()
  await fill(page, { name: known })
  await form(page).getByRole('group', { name: 'Pelanggan sepadan' }).getByRole('button', { name: known }).tap()
  await button(page, 'Simpan').tap()
  await expect(detail(page, 'Pelanggan')).toHaveText(known)

  const phone = uniqueNumber()
  await button(page, 'Ubah').tap()
  await button(page, 'Tukar').tap()
  await fill(page, { name: added, phone })
  await button(page, 'Simpan').tap()
  await expect(detail(page, 'Pelanggan')).toHaveText(`${added} · ${phone}`)
  await back(page).tap()
  await expect(entry(page, added)).toHaveCount(1)
  await expect(entry(page, first)).toHaveCount(0)
})

test('an edit or a deletion without internet saves nothing, says so, and keeps what was typed', async ({ page, context }) => {
  const name = uniqueName('Aminah')
  await openSignedIn(page, PEMILIK)
  await book(page, { time: '15:45', name })
  await open(page, name)
  await button(page, 'Ubah').tap()
  await fill(page, { date: dateIn(2), time: '09:10' })
  await field(page, 'Jumlah (RM)').fill('45.50')

  await context.setOffline(true)
  await button(page, 'Simpan').tap()
  await expect(alert(page, nothingSaved)).toBeVisible({ timeout: 20_000 })
  await expect(field(page, 'Tarikh')).toHaveValue(dateIn(2))
  await expect(field(page, 'Masa')).toHaveValue('09:10')
  await expect(field(page, 'Jumlah (RM)')).toHaveValue('45.50')

  await button(page, 'Kembali').tap()
  await button(page, 'Padam').tap()
  await page.getByRole('dialog').getByRole('button', { name: 'Padam' }).tap()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(nothingSaved, { timeout: 20_000 })
  await page.getByRole('dialog').getByRole('button', { name: 'Kembali' }).tap()
  await expect(detail(page, 'Masa')).toHaveText('3:45 petang')

  await context.setOffline(false)
  await expect(button(page, 'Ubah')).toBeEnabled({ timeout: 20_000 })
  await page.reload()
  await expect(detail(page, 'Masa')).toHaveText('3:45 petang')
})

test('a move whose answer was lost is not repeated, and does not offer an Undur that would restore nothing', async ({ page }) => {
  const name = uniqueName('Aminah')
  const month = ownMonth(4)
  await openSignedIn(page, PEMILIK)
  await book(page, { time: '13:20', name })
  await open(page, name)
  await button(page, 'Ubah').tap()
  await fill(page, { date: `${month}-20` })
  // The change reaches the database, but the connection drops before the answer comes back.
  await page.route('**/documents:commit*', async (route) => {
    const response = await route.fetch()
    if (response.ok()) await route.abort('connectionreset')
    else await route.fulfill({ response })
  })
  await button(page, 'Simpan').tap()
  await expect(alert(page, mayBeSaved)).toBeVisible()
  await page.unroute('**/documents:commit*')

  await button(page, 'Simpan').tap()

  await expect(alert(page, 'sudah disimpan pada percubaan sebelum ini')).toBeVisible()
  await expect(button(page, 'Undur')).toHaveCount(0)
  await button(page, 'Kembali').tap()
  await expect(detail(page, 'Tarikh')).toContainText(`20/03/${month.slice(0, 4)}`)
  // A new edit is a change of its own, also when it saves the same again.
  await button(page, 'Ubah').tap()
  await button(page, 'Simpan').tap()
  await expect(button(page, 'Undur')).toBeVisible()
})

test('one that was deleted on another device says so instead of offering to change it', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openSignedIn(page, PEMILIK)
  await book(page, { time: '12:15', name })
  await open(page, name)
  await expect(button(page, 'Ubah')).toBeEnabled()
  await deleteTemuJanjiElsewhere(name)

  // Coming back to the app reads the newest details again.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))

  await expect(page.getByText('Temu Janji ini telah dipadam')).toBeVisible()
  await expect(button(page, 'Ubah')).toHaveCount(0)
  await back(page).tap()
  await expect(entry(page, name)).toHaveCount(0)
})

test('any month can be viewed, and an empty day offers to add a Temu Janji on that date', async ({ page }) => {
  const name = uniqueName('Aminah')
  const month = ownMonth(2)
  const year = month.slice(0, 4)
  await openSignedIn(page, PEMILIK)
  await openMonth(page, month)
  await expect(title(page, `Mac ${year}`)).toBeVisible()
  await page.getByRole('link', { name: 'Sebelumnya' }).tap()
  await expect(title(page, `Februari ${year}`)).toBeVisible()
  // A field that was emptied follows the month again.
  await page.getByLabel('Pilih bulan').fill('')
  await page.getByRole('link', { name: 'Seterusnya' }).tap()
  await expect(page.getByLabel('Pilih bulan')).toHaveValue(month)
  await page.getByRole('link', { name: 'Sebelumnya' }).tap()
  await expect(page.getByLabel('Pilih bulan')).toHaveValue(`${year}-02`)
  await page.getByRole('link', { name: 'Seterusnya' }).tap()
  await monthDay(page, 15).tap()
  await expect(page.getByText(`Tiada Temu Janji pada 15/03/${year}.`)).toBeVisible()

  await create(page).tap()
  await expect(field(page, 'Tarikh')).toHaveValue(`${month}-15`)
  await fill(page, { time: '14:30', name })
  await servis(page, 'Urutan Refleksologi').tap()
  await button(page, 'Simpan').tap()
  await expect(title(page, `Mac ${year}`)).toBeVisible()
  await expect(entry(page, name)).toContainText('2:30 petang')
  await expect(entry(page, name)).toContainText('Bilangan 1')

  // Adding another that is earlier in the day puts it first.
  const early = uniqueName('Budi')
  await create(page).tap()
  await fill(page, { time: '09:00', name: early })
  await servis(page, 'Urutan Refleksologi').tap()
  await button(page, 'Simpan').tap()
  await expect(monthDay(page, 15)).toHaveAccessibleName(/, 2 Temu Janji$/)
  await expect(page.getByRole('region').getByRole('listitem')).toContainText([early, name])

  await open(page, name)
  await back(page).tap()
  await expect(entry(page, name)).toBeVisible()
  await page.getByRole('link', { name: 'Bulan ini' }).tap()
  await expect(page.getByLabel('Pilih bulan')).toHaveValue(dateIn(0).slice(0, 7))
  await expect(page.getByRole('link', { name: 'Bulan ini' })).toHaveCount(0)
})

test('a past month can be viewed, and one that did not load says so and never looks empty', async ({ page, context }) => {
  const name = uniqueName('Aminah')
  await openSignedIn(page, PEMILIK)
  await book(page, { date: '2024-02-29', time: '09:00', name })
  await openMonth(page, '2024-02')
  await monthDay(page, 29).tap()
  await expect(entry(page, name)).toBeVisible()

  await context.setOffline(true)
  await page.getByRole('link', { name: 'Sebelumnya' }).tap()
  await expect(alert(page, 'tidak dapat dimuatkan')).toBeVisible({ timeout: 20_000 })
  await expect(monthDay(page, 1)).toHaveCount(0)

  await context.setOffline(false)
  await expect(monthDay(page, 31)).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('everything that can be tapped is at least 44px, and nothing runs off the side', async ({ page }) => {
  const name = uniqueName('Aminah')
  const month = ownMonth(3)
  await openSignedIn(page, PEMILIK)
  await book(page, { date: `${month}-31`, time: '18:00', name })
  await expectLargeTargets(page)
  await openMonth(page, month)
  await monthDay(page, 31).tap()
  await expect(entry(page, name)).toBeVisible()
  await expectLargeTargets(page)
  // The day that was tapped can be read without looking for it.
  await expect(entry(page, name)).toBeInViewport({ ratio: 1 })
  // Seven days side by side are the tightest on the narrowest phones.
  const size = page.viewportSize()!
  for (const width of [320, 352]) {
    await page.setViewportSize({ width, height: size.height })
    await expectLargeTargets(page)
  }
  await page.setViewportSize(size)

  await open(page, name)
  await expect(button(page, 'Ubah')).toBeEnabled()
  await expectLargeTargets(page)
  await button(page, 'Ubah').tap()
  await expect(servis(page, 'Urutan Refleksologi')).toBeVisible()
  await expectLargeTargets(page)
})
