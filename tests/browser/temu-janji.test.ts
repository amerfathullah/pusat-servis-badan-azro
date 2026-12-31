import { expect, test, type Page } from '@playwright/test'
import {
  addPelangganElsewhere,
  alert,
  button,
  expectLargeTargets,
  mayBeSaved,
  nothingSaved,
  openSignedIn,
  PEMILIK,
  tab,
  uniqueName,
  uniqueNumber,
} from './azro.ts'

// Every test here shares one database with the others and runs at two sizes at
// once. Each books a Pelanggan of its own. Other tests hide Bekam and Sauna for
// a moment, so these use the two Urutan where they can.

const entry = (page: Page, text: string) => page.getByRole('listitem').filter({ hasText: text })
const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true })
const form = (page: Page) => page.getByRole('form', { name: 'Tambah Temu Janji' })
const create = (page: Page) => page.getByRole('link', { name: 'Tambah Temu Janji' })
const field = (page: Page, label: string) => form(page).getByLabel(label, { exact: true })
const servis = (page: Page, name: string) => form(page).getByRole('group', { name: 'Servis' }).getByRole('button', { name })
const day = (page: Page, name: 'Hari ini' | 'Akan datang') => page.getByRole('region', { name })

/** A date in Malaysia, some days from now, as 2026-12-31. */
function dateIn(days: number) {
  return new Date(Date.now() + (days * 24 + 8) * 3_600_000).toISOString().slice(0, 10)
}
const shown = (date: string) => date.split('-').reverse().join('/')

async function openForm(page: Page) {
  await openSignedIn(page, PEMILIK)
  await create(page).tap()
  await expect(servis(page, 'Urutan Refleksologi')).toBeVisible()
}

async function fill(page: Page, values: { date?: string; time?: string; name?: string; phone?: string }) {
  if (values.date !== undefined) await field(page, 'Tarikh').fill(values.date)
  if (values.time !== undefined) await field(page, 'Masa').fill(values.time)
  if (values.name !== undefined) await field(page, 'Nama').fill(values.name)
  if (values.phone !== undefined) await field(page, 'Nombor telefon').fill(values.phone)
}

async function book(page: Page, values: { date?: string; time: string; name: string }) {
  await create(page).tap()
  await fill(page, values)
  await servis(page, 'Urutan Refleksologi').tap()
  await button(page, 'Simpan').tap()
  await expect(title(page, 'Hari Ini')).toBeVisible()
}

test('the Pemilik adds a Temu Janji and sees it on Hari Ini, also after reopening', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openForm(page)
  await expect(field(page, 'Tarikh')).toHaveValue(dateIn(0))
  await expect(field(page, 'Masa')).toHaveValue('')

  await fill(page, { time: '14:30', name })
  await servis(page, 'Urutan Refleksologi').tap()
  await servis(page, 'Urutan Seluruh Badan').tap()
  await expect(field(page, 'Jumlah (RM)')).toHaveValue('100.00')
  await button(page, 'Simpan').tap()

  await expect(title(page, 'Hari Ini')).toBeVisible()
  for (const reopen of [false, true]) {
    if (reopen) await page.reload()
    const row = day(page, 'Hari ini').getByRole('listitem').filter({ hasText: name })
    await expect(row).toContainText('2:30 petang')
    await expect(row).toContainText('Urutan Seluruh Badan, Urutan Refleksologi')
    await expect(row).toContainText('RM100.00')
    await expect(row).toContainText(/Bilangan \d+/)
  }
})

test('Tambah Temu Janji is within reach on every tab, and leaves the last entry in reach', async ({ page }) => {
  await addPelangganElsewhere(uniqueName('Aminah'), 'Contoh')
  await openSignedIn(page, PEMILIK)
  for (const area of ['Pelanggan', 'Kewangan', 'Lagi', 'Hari Ini']) {
    await tab(page, area).tap()
    await expect(title(page, area)).toBeVisible()
    await expect(create(page)).toBeInViewport({ ratio: 1 })
    await create(page).tap()
    await expect(form(page)).toBeVisible()
    await expect(create(page)).toHaveCount(0)
    await page.getByRole('link', { name: 'Kembali' }).tap()
    await expect(title(page, area)).toBeVisible()
  }

  await tab(page, 'Pelanggan').tap()
  await expect(page.getByRole('listitem').first()).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  const last = (await page.getByRole('listitem').last().boundingBox())!
  expect(last.y + last.height).toBeLessThanOrEqual((await create(page).boundingBox())!.y)
})

test('choosing a date shows its year, month and day, and a past date can be saved', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openForm(page)
  await fill(page, { date: '2024-02-29', time: '09:00', name })
  for (const [term, value] of [['Tahun', '2024'], ['Bulan', 'Februari'], ['Hari', '29 (Khamis)']] as const) {
    await expect(form(page).locator('dt', { hasText: term }).locator('xpath=following-sibling::dd[1]')).toHaveText(value)
  }

  await servis(page, 'Urutan Refleksologi').tap()
  await button(page, 'Simpan').tap()

  await expect(page.getByText(`Temu Janji ${name} pada 29/02/2024 ditambah.`)).toBeVisible()
  await expect(entry(page, name)).toHaveCount(0)
})

test('Sekarang fills in the current date and time in Malaysia, for a walk-in', async ({ page }) => {
  await openForm(page)
  await fill(page, { date: '2024-02-29' })
  await page.clock.setFixedTime('2026-12-31T16:05:00Z')

  await button(page, 'Sekarang').tap()

  await expect(field(page, 'Tarikh')).toHaveValue('2027-01-01')
  await expect(field(page, 'Masa')).toHaveValue('00:05')
})

test('typing part of a name or number suggests the Pelanggan, who can be chosen or let go', async ({ page }) => {
  const [name, phone] = [uniqueName('Aminah'), uniqueNumber()]
  await addPelangganElsewhere(name, null, `+6${phone.replace(/\D/g, '')}`)
  await openForm(page)
  const suggestions = form(page).getByRole('group', { name: 'Pelanggan sepadan' })
  await expect(suggestions.getByRole('button')).toHaveCount(0)

  await fill(page, { name: name.slice(3).toLowerCase() })
  await expect(suggestions.getByRole('button', { name })).toContainText(phone)
  await fill(page, { name: '', phone: phone.slice(0, 11) })
  await suggestions.getByRole('button', { name }).tap()
  await expect(field(page, 'Nama')).toHaveCount(0)
  await button(page, 'Tukar').tap()
  await expect(field(page, 'Nombor telefon')).toHaveValue(phone.slice(0, 11))
  await suggestions.getByRole('button', { name }).tap()

  await fill(page, { time: '10:00' })
  await servis(page, 'Urutan Refleksologi').tap()
  await button(page, 'Simpan').tap()
  await expect(entry(page, name)).toContainText('10:00 pagi')

  await tab(page, 'Pelanggan').tap()
  await expect(entry(page, name)).toHaveCount(1)
})

test('a number already in use names its Pelanggan and offers to use them, keeping the rest', async ({ page }) => {
  const [name, other, phone] = [uniqueName('Aminah'), uniqueName('Budi'), uniqueNumber()]
  await openForm(page)
  // Added on another device, after this one read the list. So nothing is suggested.
  await tab(page, 'Pelanggan').tap()
  await expect(page.getByRole('button', { name: 'Muat Semula' })).toBeVisible()
  await addPelangganElsewhere(name, null, `+6${phone.replace(/\D/g, '')}`)
  await create(page).tap()
  await fill(page, { time: '11:00', name: other, phone })
  await servis(page, 'Urutan Refleksologi').tap()
  await field(page, 'Jumlah (RM)').fill('45')
  await button(page, 'Simpan').tap()

  await expect(alert(page, name)).toContainText('Tiada apa-apa disimpan.')
  await fill(page, { phone: phone.slice(0, 9) })
  await expect(page.getByRole('alert')).toHaveCount(0)
  await fill(page, { phone })
  await button(page, 'Simpan').tap()
  await button(page, `Gunakan ${name}`).tap()
  await expect(alert(page, name)).toHaveCount(0)
  await expect(field(page, 'Masa')).toHaveValue('11:00')
  await expect(field(page, 'Jumlah (RM)')).toHaveValue('45')
  await expect(servis(page, 'Urutan Refleksologi')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Simpan').tap()

  await expect(entry(page, name)).toContainText('RM45.00')
  await expect(entry(page, other)).toHaveCount(0)
})

test('choosing the original four offers Pakej Penuh, and a Jumlah typed by hand stays', async ({ page }) => {
  const name = uniqueName('Aminah')
  const jumlah = field(page, 'Jumlah (RM)')
  await openForm(page)
  await expect(async () => {
    // Another test may have hidden one of the four for a moment.
    await page.reload()
    for (const each of ['Urutan Seluruh Badan', 'Urutan Refleksologi', 'Bekam', 'Sauna']) {
      await servis(page, each).tap({ timeout: 3000 })
    }
    await expect(button(page, 'Guna Pakej Penuh')).toBeVisible({ timeout: 1000 })
  }).toPass()
  await expect(jumlah).toHaveValue('200.00')
  await expect(form(page).getByText('240 minit')).toBeVisible()

  await button(page, 'Guna Pakej Penuh').tap()
  await expect(jumlah).toHaveValue('150.00')
  await expect(form(page).getByText('180 minit').first()).toBeVisible()
  await expect(button(page, 'Guna Pakej Penuh')).toHaveCount(0)

  await jumlah.fill('120.5')
  await servis(page, 'Sauna').tap()
  await servis(page, 'Bekam').tap()
  await expect(jumlah).toHaveValue('120.5')
  await expect(button(page, 'Guna RM100.00')).toBeVisible()
  await button(page, 'Guna RM100.00').tap()
  await expect(jumlah).toHaveValue('100.00')
  await expect(button(page, 'Guna RM100.00')).toHaveCount(0)

  await servis(page, 'Sauna').tap()
  await servis(page, 'Bekam').tap()
  await expect(jumlah).toHaveValue('200.00')
  await button(page, 'Guna Pakej Penuh').tap()
  await fill(page, { time: '12:00', name })
  await button(page, 'Simpan').tap()
  await expect(entry(page, name)).toContainText('Pakej Penuh')
  await expect(entry(page, name)).toContainText('RM150.00')
  await expect(entry(page, name)).toContainText('12:00 tengah hari')
})

test('a form that is not complete says what to fix and saves nothing', async ({ page }) => {
  await openForm(page)
  await fill(page, { date: '' })
  await button(page, 'Simpan').tap()

  await expect(field(page, 'Tarikh')).toHaveAccessibleDescription('Pilih tarikh yang betul.')
  await expect(field(page, 'Tarikh')).toBeFocused()
  await expect(field(page, 'Masa')).toHaveAccessibleDescription('Pilih masa.')
  await expect(field(page, 'Nama')).toHaveAccessibleDescription(
    'Pilih Pelanggan daripada senarai, atau taip nama atau nombor telefon.',
  )
  await expect(form(page).getByRole('group', { name: 'Servis' })).toHaveAccessibleDescription(
    'Pilih sekurang-kurangnya satu Servis.',
  )

  await fill(page, { date: dateIn(0), time: '09:00', phone: '012' })
  await servis(page, 'Urutan Refleksologi').tap()
  await field(page, 'Jumlah (RM)').fill('-5')
  await button(page, 'Simpan').tap()
  await expect(field(page, 'Nombor telefon')).toHaveAccessibleDescription(/^Nombor telefon ini tidak boleh digunakan/)
  await expect(field(page, 'Jumlah (RM)')).toHaveAccessibleDescription('Taip Jumlah seperti 50 atau 50.50. RM0.00 dibenarkan.')
  await expect(form(page)).toBeVisible()
})

test('saving without internet says nothing was saved, keeps what was typed, and works once it is back', async ({ page, context }) => {
  const [name, phone] = [uniqueName('Aminah'), uniqueNumber()]
  await openForm(page)
  await fill(page, { time: '15:45', name, phone })
  await servis(page, 'Urutan Refleksologi').tap()
  await field(page, 'Jumlah (RM)').fill('45.50')

  await context.setOffline(true)
  await button(page, 'Simpan').tap()
  await expect(alert(page, nothingSaved)).toBeVisible({ timeout: 20_000 })
  await expect(field(page, 'Tarikh')).toHaveValue(dateIn(0))
  await expect(field(page, 'Masa')).toHaveValue('15:45')
  await expect(field(page, 'Nama')).toHaveValue(name)
  await expect(field(page, 'Nombor telefon')).toHaveValue(phone)
  await expect(field(page, 'Jumlah (RM)')).toHaveValue('45.50')
  await expect(servis(page, 'Urutan Refleksologi')).toHaveAttribute('aria-pressed', 'true')

  await context.setOffline(false)
  await button(page, 'Simpan').tap()
  await expect(entry(page, name)).toContainText('RM45.50', { timeout: 20_000 })
  await expect(entry(page, name)).toHaveCount(1)
})

test('a save whose answer is lost is not reported as unsaved, and trying again does not save twice', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openForm(page)
  await fill(page, { time: '16:00', name })
  await servis(page, 'Urutan Refleksologi').tap()
  // The change reaches the database, but the connection drops before the answer comes back.
  await page.route('**/documents:commit*', async (route) => {
    const response = await route.fetch()
    // Another test may have taken the same Bilangan first. Nothing is saved then, and the app tries again.
    if (response.ok()) await route.abort('connectionreset')
    else await route.fulfill({ response })
  })
  await button(page, 'Simpan').tap()

  await expect(alert(page, mayBeSaved)).toBeVisible()
  await expect(field(page, 'Nama')).toHaveValue(name)
  await page.unroute('**/documents:commit*')
  await button(page, 'Simpan').tap()
  await expect(alert(page, 'sudah disimpan pada percubaan sebelum ini')).toBeVisible()
  await tab(page, 'Hari Ini').tap()
  await expect(entry(page, name)).toHaveCount(1)
})

test('a second tap while saving does not save twice, and Undur takes away the Temu Janji and its new Pelanggan', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openForm(page)
  await fill(page, { time: '17:00', name })
  await servis(page, 'Urutan Refleksologi').tap()
  await button(page, 'Simpan').dblclick()
  await expect(entry(page, name)).toHaveCount(1)

  await button(page, 'Undur').tap()

  await expect(page.getByText('Perubahan telah diundurkan.')).toBeVisible()
  await expect(entry(page, name)).toHaveCount(0)
  await tab(page, 'Pelanggan').tap()
  await expect(page.getByText('Memuatkan…')).toHaveCount(0)
  await expect(entry(page, name)).toHaveCount(0)
})

test("today's Temu Janji are in time order, then the later ones with their date, which move up at midnight", async ({ page }) => {
  const [early, late, tomorrow, later] = ['Aminah', 'Budi', 'Citra', 'Dahlia'].map(uniqueName) as [string, string, string, string]
  await openSignedIn(page, PEMILIK)
  await book(page, { time: '20:00', name: late })
  await book(page, { time: '00:01', name: early })
  await book(page, { date: dateIn(3), time: '08:00', name: later })
  await book(page, { date: dateIn(1), time: '09:00', name: tomorrow })
  await expect(entry(page, tomorrow)).toBeVisible()
  const order = async (names: string[]) => {
    const lines = await page.getByRole('listitem').allTextContents()
    return lines.flatMap((line) => names.filter((name) => line.includes(name)))
  }

  expect(await order([late, later, tomorrow, early])).toEqual([early, late, tomorrow, later])
  await expect(day(page, 'Hari ini')).toContainText(early)
  await expect(day(page, 'Akan datang').getByRole('listitem').filter({ hasText: tomorrow })).toContainText(shown(dateIn(1)))

  // Just after midnight, with the app still open.
  await page.clock.setFixedTime(`${dateIn(0)}T16:00:30Z`)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(day(page, 'Hari ini')).toContainText(tomorrow)
  await expect(entry(page, late)).toHaveCount(0)
  await expect(day(page, 'Akan datang')).toContainText(later)
})

test('an empty day and a list that did not load each say so', async ({ page, context }) => {
  // Other tests fill this database, so ask it for something that no Temu Janji has.
  await page.route('**/Listen/channel*', (route) => {
    const body = route.request().postData()
    return route.continue(body ? { postData: body.replaceAll('tarikh', 'tiada') } : {})
  })
  await openSignedIn(page, PEMILIK)
  await expect(page.getByText(`Tiada Temu Janji pada ${shown(dateIn(0))}.`)).toBeVisible()

  await page.goto('/kewangan')
  await expect(title(page, 'Kewangan')).toBeVisible()
  await context.setOffline(true)
  await tab(page, 'Hari Ini').tap()
  await expect(alert(page, 'senarai terkini tidak dapat dimuatkan')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Tiada Temu Janji pada')).toHaveCount(0)
  await context.setOffline(false)
  await expect(page.getByText('Tiada Temu Janji pada')).toBeVisible({ timeout: 20_000 })
})

test('everything that can be tapped is at least 44px, and nothing runs off the side', async ({ page }) => {
  const name = uniqueName('Aminah')
  await addPelangganElsewhere(name)
  await openForm(page)
  await fill(page, { name })
  await expect(form(page).getByRole('group', { name: 'Pelanggan sepadan' }).getByRole('button', { name })).toBeVisible()
  await servis(page, 'Urutan Refleksologi').tap()
  await field(page, 'Jumlah (RM)').fill('45')
  await expectLargeTargets(page)

  await form(page).getByRole('group', { name: 'Pelanggan sepadan' }).getByRole('button', { name }).tap()
  await fill(page, { time: '18:00' })
  await expectLargeTargets(page)
  await button(page, 'Simpan').tap()
  await expect(button(page, 'Undur')).toBeVisible()
  await expectLargeTargets(page)
  const message = (await page.locator('.toast').boundingBox())!
  expect(message.y + message.height).toBeLessThanOrEqual((await create(page).boundingBox())!.y)
})
