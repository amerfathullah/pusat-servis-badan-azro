import { expect, test, type Page } from '@playwright/test'
import {
  alert,
  button,
  deleteTemuJanjiElsewhere,
  expectLargeTargets,
  nothingSaved,
  openSignedIn,
  PEMILIK,
  tab,
  uniqueName,
} from './azro.ts'
import { book, dateIn, day, detail, entry, field, fill, monthDay, open, openMonth, setClock, shown, title } from './temu-janji-helpers.ts'

// Like the other tests, each books a Pelanggan of its own, because all share one database.

const mark = (page: Page, name: string, outcome: string) => entry(page, name).getByRole('button', { name: outcome, exact: true })
const undone = (page: Page) => page.getByText('Perubahan telah diundurkan.')

test('a Belum Disahkan is marked Selesai on Hari Ini, seen in the history of the Pelanggan, and corrected', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openSignedIn(page, PEMILIK)
  await book(page, { date: '2024-02-29', time: '09:00', name })
  const waiting = day(page, 'Belum Disahkan').getByRole('listitem').filter({ hasText: name })
  await expect(waiting).toContainText('29/02/2024, 9:00 pagi')
  await expect(waiting).toContainText('Belum Disahkan')
  await expectLargeTargets(page)

  await mark(page, name, 'Selesai').tap()
  await expect(page.getByText(`Temu Janji ${name} pada 29/02/2024 ditanda Selesai.`)).toBeVisible()
  await expect(entry(page, name)).toHaveCount(0)
  await button(page, 'Undur').tap()
  await expect(undone(page)).toBeVisible()
  await mark(page, name, 'Selesai').tap()
  await expect(entry(page, name)).toHaveCount(0)

  await tab(page, 'Pelanggan').tap()
  await entry(page, name).getByRole('link').tap()
  await expect(detail(page, 'Kali Servis')).toHaveText('1')
  await expect(detail(page, 'Servis diterima')).toHaveText('Urutan Refleksologi · 1 kali')
  await expect(page.getByRole('list', { name: 'Temu Janji Selesai' })).toContainText('Urutan Refleksologi')
  await expect(entry(page, '29/02/2024')).toHaveCount(1)
  await expectLargeTargets(page)

  await entry(page, '29/02/2024').getByRole('link').tap()
  await expect(title(page, 'Temu Janji')).toBeVisible()
  await expect(detail(page, 'Status')).toHaveText('Selesai')
  await expectLargeTargets(page)
  await button(page, 'Tidak Hadir').tap()
  await expect(detail(page, 'Status')).toHaveText('Tidak Hadir')
  await page.getByRole('link', { name: 'Kembali' }).tap()
  await expect(title(page, name)).toBeVisible()
  await expect(detail(page, 'Kali Servis')).toHaveText('0')
  await expect(entry(page, '29/02/2024')).toHaveCount(0)

  // Undur corrects it too, on the page that is open.
  await button(page, 'Undur').tap()
  await expect(detail(page, 'Kali Servis')).toHaveText('1')
  await page.reload()
  await expect(detail(page, 'Kali Servis')).toHaveText('1')
})

test('before the start only Batal can be marked, and the screen says from when the others can', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openSignedIn(page, PEMILIK)
  await setClock(page, -1, '14:29')
  await book(page, { time: '14:30', name })
  await expect(day(page, 'Hari ini')).toContainText(name)
  await open(page, name)
  const reason = page.getByText(`Selesai dan Tidak Hadir boleh ditanda mulai ${shown(dateIn(-1))}, 2:30 petang.`)
  await expect(reason).toBeVisible()
  await expect(button(page, 'Selesai')).toBeDisabled()
  await expect(button(page, 'Tidak Hadir')).toBeDisabled()

  await button(page, 'Batal').tap()
  await expect(detail(page, 'Status')).toHaveText('Batal')
  await expect(button(page, 'Selesai')).toBeDisabled()
  await button(page, 'Kosongkan Status').tap()
  await expect(page.getByText(`Status Temu Janji ${name} pada ${shown(dateIn(-1))} dikosongkan.`)).toBeVisible()
  await expect(detail(page, 'Status')).toHaveCount(0)
  await button(page, 'Undur').tap()
  await expect(detail(page, 'Status')).toHaveText('Batal')

  await setClock(page, -1, '14:30')
  await expect(reason).toHaveCount(0)
  await button(page, 'Tidak Hadir').tap()
  await expect(detail(page, 'Status')).toHaveText('Tidak Hadir')
})

test("one from today moves up when its session ends, with the app still open, and returns to today's list once marked", async ({ page }) => {
  const name = uniqueName('Aminah')
  await openSignedIn(page, PEMILIK)
  await setClock(page, -1, '15:29')
  await book(page, { time: '14:30', name })
  await expect(day(page, 'Hari ini')).toContainText(name)
  await expect(entry(page, name)).not.toContainText('Belum Disahkan')

  await setClock(page, -1, '15:30')
  await expect(day(page, 'Belum Disahkan')).toContainText(name)
  await expect(entry(page, name)).toHaveCount(1)
  await mark(page, name, 'Tidak Hadir').tap()

  await expect(day(page, 'Hari ini').getByRole('listitem').filter({ hasText: name })).toContainText('Tidak Hadir')
  await expect(entry(page, name)).toHaveCount(1)
  await expect(entry(page, name).getByRole('button')).toHaveCount(0)
})

test('a Batal and a Tidak Hadir are listed with their word in the month view, but not counted', async ({ page }) => {
  const names = [uniqueName('Aminah'), uniqueName('Budi'), uniqueName('Citra'), uniqueName('Dahlia')] as const
  const outcomes = ['Batal', 'Tidak Hadir', 'Selesai'] as const
  // An earlier month that no other test books in, for each of the two sizes.
  const month = test.info().project.name === 'phone' ? '2021-03' : '2022-03'
  await openSignedIn(page, PEMILIK)
  for (const name of names) await book(page, { date: `${month}-20`, time: '09:00', name })
  for (const [index, outcome] of outcomes.entries()) {
    await mark(page, names[index]!, outcome).tap()
    await expect(entry(page, names[index]!)).toHaveCount(0)
  }

  await openMonth(page, month)
  await expect(monthDay(page, 20)).toHaveAccessibleName(/, 2 Temu Janji$/)
  await monthDay(page, 20).tap()
  for (const [index, word] of [...outcomes, 'Belum Disahkan'].entries()) await expect(entry(page, names[index]!)).toContainText(word)
})

test('a Selesai is not moved to a time still to come, and what was typed is kept', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openSignedIn(page, PEMILIK)
  await book(page, { date: '2024-02-29', time: '09:00', name })
  await open(page, name)
  await button(page, 'Selesai').tap()
  await expect(detail(page, 'Status')).toHaveText('Selesai')

  await button(page, 'Ubah').tap()
  await fill(page, { date: dateIn(1), time: '16:15' })
  await field(page, 'Jumlah (RM)').fill('45')
  await button(page, 'Simpan').tap()
  await expect(alert(page, 'kosongkan statusnya dahulu')).toContainText('Tiada apa-apa disimpan.')
  await expect(field(page, 'Tarikh')).toHaveValue(dateIn(1))
  await expect(field(page, 'Masa')).toHaveValue('16:15')
  await expect(field(page, 'Jumlah (RM)')).toHaveValue('45')

  await button(page, 'Kembali').tap()
  await expect(detail(page, 'Tarikh')).toContainText('29/02/2024')
  await expect(detail(page, 'Status')).toHaveText('Selesai')
})

test('an outcome without internet saves nothing and says so, and a history that did not load shows no number', async ({ page, context }) => {
  const name = uniqueName('Aminah')
  await openSignedIn(page, PEMILIK)
  await book(page, { date: '2024-02-29', time: '09:00', name })
  await expect(entry(page, name)).toBeVisible()

  await context.setOffline(true)
  await mark(page, name, 'Selesai').tap()
  await expect(alert(page, nothingSaved)).toBeVisible({ timeout: 20_000 })
  await expect(entry(page, name)).toContainText('Belum Disahkan')
  await button(page, 'Tutup').tap()

  await tab(page, 'Pelanggan').tap()
  await context.setOffline(false)
  await expect(entry(page, name)).toBeVisible({ timeout: 20_000 })
  await context.setOffline(true)
  await entry(page, name).getByRole('link').tap()
  await expect(alert(page, 'sejarah terkini tidak dapat dimuatkan')).toBeVisible({ timeout: 20_000 })
  await expect(detail(page, 'Kali Servis')).toHaveCount(0)

  await context.setOffline(false)
  await expect(detail(page, 'Kali Servis')).toHaveText('0', { timeout: 20_000 })
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('marking one that another device deleted says so, also after it left the list', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openSignedIn(page, PEMILIK)
  await book(page, { date: '2024-02-29', time: '09:00', name })
  await expect(entry(page, name)).toBeVisible()
  await deleteTemuJanjiElsewhere(name)

  await mark(page, name, 'Selesai').tap()

  await expect(entry(page, name)).toHaveCount(0)
  await expect(alert(page, 'Rekod ini telah dipadam')).toBeVisible()
})

test('a change that the browser sends twice is saved once and not taken for one from another device', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openSignedIn(page, PEMILIK)
  await book(page, { date: '2024-02-29', time: '09:00', name })
  await expect(entry(page, name)).toBeVisible()
  // Browsers do this by themselves when a connection drops. Only the answer to the second one arrives, a refusal.
  await page.route('**/documents:commit*', async (route) => {
    await route.fetch()
    await route.fulfill({ response: await route.fetch() })
  })

  await mark(page, name, 'Selesai').tap()
  await expect(page.getByText(`Temu Janji ${name} pada 29/02/2024 ditanda Selesai.`)).toBeVisible()
  await expect(entry(page, name)).toHaveCount(0)

  await button(page, 'Undur').tap()
  await expect(undone(page)).toBeVisible()
  await expect(entry(page, name)).toContainText('Belum Disahkan')
})
