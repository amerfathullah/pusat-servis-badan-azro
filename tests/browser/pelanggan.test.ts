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
} from './azro.ts'

// Every test here shares one database with the others and runs at two sizes at
// once. Each works on Pelanggan of its own, so that none disturbs another.

const entry = (page: Page, text: string) => page.getByRole('listitem').filter({ hasText: text })
const search = (page: Page) => page.getByLabel('Cari nama atau nombor telefon')
const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true })

/** An invented mobile number, as 012-345 6789. */
function uniqueNumber() {
  const digits = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 10_000_000).padStart(7, '0')
  return `012-${digits.slice(0, 3)} ${digits.slice(3)}`
}

async function openPelanggan(page: Page) {
  await openSignedIn(page, PEMILIK)
  await tab(page, 'Pelanggan').tap()
  await expect(title(page, 'Pelanggan')).toBeVisible()
  await expect(page.getByText('Memuatkan…')).toHaveCount(0)
}

async function fill(page: Page, values: { name?: string; phone?: string }) {
  if (values.name !== undefined) await page.getByLabel('Nama', { exact: true }).fill(values.name)
  if (values.phone !== undefined) await page.getByLabel('Nombor telefon', { exact: true }).fill(values.phone)
}

async function add(page: Page, values: { name?: string; phone?: string }) {
  await button(page, 'Tambah Pelanggan').tap()
  await fill(page, values)
  await button(page, 'Simpan').tap()
  await expect(entry(page, (values.name ?? values.phone)!)).toBeVisible()
}

test('the Pemilik adds a Pelanggan, finds them by name or number, and edits them', async ({ page }) => {
  const name = uniqueName('Aminah')
  const renamed = uniqueName('Aminah Baharu')
  const phone = uniqueNumber()
  const digits = phone.replace(/\D/g, '')
  await openPelanggan(page)

  await button(page, 'Tambah Pelanggan').tap()
  await fill(page, { name, phone: `+6${digits}` })
  await page.getByLabel('Alamat').fill('1 Jalan Contoh\n50000 Kuala Lumpur')
  await page.getByLabel('Catatan').fill('Suka datang waktu pagi')
  await button(page, 'TikTok').tap()
  await expect(button(page, 'TikTok')).toHaveAttribute('aria-pressed', 'true')
  await page.getByLabel('Kali Servis sebelum aplikasi ini').fill('12')
  await button(page, 'Simpan').tap()
  await expect(entry(page, name)).toContainText(phone)

  for (const typed of [name.slice(3).toUpperCase(), phone.slice(0, 11), digits, `+6${digits}`, `006${digits}`]) {
    await search(page).fill(typed)
    await expect(entry(page, name)).toBeVisible()
  }
  await entry(page, name).getByRole('link').tap()
  await expect(title(page, name)).toBeVisible()
  await expect(tab(page, 'Pelanggan')).toHaveAttribute('aria-current', 'page')
  for (const shown of [phone, '50000 Kuala Lumpur', 'Suka datang waktu pagi', 'TikTok', '12']) {
    await expect(page.getByRole('definition').filter({ hasText: shown }).first()).toBeVisible()
  }

  await button(page, 'Ubah').tap()
  await expect(page.getByLabel('Nombor telefon', { exact: true })).toHaveValue(phone)
  await fill(page, { name: renamed })
  await button(page, 'Facebook').tap()
  await expect(button(page, 'TikTok')).toHaveAttribute('aria-pressed', 'false')
  await button(page, 'Facebook').tap()
  await expect(button(page, 'Facebook')).toHaveAttribute('aria-pressed', 'false')
  await button(page, 'Simpan').tap()
  await expect(title(page, renamed)).toBeVisible()

  await page.reload()
  await expect(title(page, renamed)).toBeVisible()
  await expect(page.getByText('Suka datang waktu pagi')).toBeVisible()
  await expect(page.getByText('TikTok')).toHaveCount(0)
  await page.getByRole('link', { name: 'Kembali ke Pelanggan' }).tap()
  await expect(entry(page, renamed)).toContainText(phone)
})

test('a Pelanggan known only by number is listed by it, and gets a name later', async ({ page }) => {
  const phone = uniqueNumber()
  const name = uniqueName('Budi')
  await openPelanggan(page)
  await add(page, { phone })

  await entry(page, phone).getByRole('link').tap()
  await expect(title(page, phone)).toBeVisible()
  await button(page, 'Ubah').tap()
  await fill(page, { name })
  await button(page, 'Simpan').tap()

  await expect(title(page, name)).toBeVisible()
})

test('the form asks only for the agreed details', async ({ page }) => {
  await openPelanggan(page)
  await button(page, 'Tambah Pelanggan').tap()
  const form = page.getByRole('form', { name: 'Tambah Pelanggan' })

  expect(await form.locator('label').allTextContents()).toEqual([
    'Nama',
    'Nombor telefon',
    'Alamat',
    'Catatan',
    'Kali Servis sebelum aplikasi ini',
  ])
  const choices = form.getByRole('group', { name: 'Tinjauan' }).getByRole('button')
  await expect(choices).toHaveText(['TikTok', 'Facebook', 'WhatsApp', 'Kawan/Keluarga', 'Lalu di kedai', 'Lain-lain'])
  await expect(page.getByLabel('Kali Servis sebelum aplikasi ini')).toHaveValue('0')
})

test('a badly typed form says what to fix, keeps what was typed and saves nothing', async ({ page }) => {
  await openPelanggan(page)
  await button(page, 'Tambah Pelanggan').tap()
  await button(page, 'Simpan').tap()
  await expect(page.getByLabel('Nama', { exact: true })).toHaveAccessibleDescription('Taip nama atau nombor telefon.')
  await expect(page.getByLabel('Nama', { exact: true })).toBeFocused()

  await fill(page, { phone: '012-345' })
  await page.getByLabel('Kali Servis sebelum aplikasi ini').fill('1.5')
  await button(page, 'Simpan').tap()

  const phone = page.getByLabel('Nombor telefon', { exact: true })
  await expect(phone).toHaveAccessibleDescription(/^Nombor telefon ini tidak boleh digunakan/)
  await expect(phone).toBeFocused()
  await expect(phone).toHaveValue('012-345')
  await expect(page.getByLabel('Kali Servis sebelum aplikasi ini')).toHaveAccessibleDescription(
    'Taip nombor bulat antara 0 hingga 9999.',
  )
})

test('a number already in use names the Pelanggan who has it, and opens them', async ({ page }) => {
  const [name, other, phone] = [uniqueName('Aminah'), uniqueName('Budi'), uniqueNumber()]
  await openPelanggan(page)
  await add(page, { name, phone })

  await button(page, 'Tambah Pelanggan').tap()
  await fill(page, { name: other, phone: phone.replace('0', '+60 ') })
  await button(page, 'Simpan').tap()

  await expect(alert(page, name)).toContainText('Tiada apa-apa disimpan.')
  await expect(page.getByLabel('Nama', { exact: true })).toHaveValue(other)
  await expect(page.getByLabel('Nombor telefon', { exact: true })).toHaveValue(phone.replace('0', '+60 '))
  await expect(entry(page, other)).toHaveCount(0)
  await button(page, `Buka ${name}`).tap()
  await expect(title(page, name)).toBeVisible()
})

test('from one Pelanggan, the number of another who has no name leads to that other', async ({ page }) => {
  const [name, phone] = [uniqueName('Aminah'), uniqueNumber()]
  await openPelanggan(page)
  await add(page, { phone })
  await add(page, { name })
  await entry(page, name).getByRole('link').tap()
  await button(page, 'Ubah').tap()
  await fill(page, { phone })
  await button(page, 'Simpan').tap()

  await expect(alert(page, phone)).toContainText('Tiada apa-apa disimpan.')
  await button(page, `Buka ${phone}`).tap()

  await expect(title(page, phone)).toBeVisible()
  await expect(page.getByLabel('Nama', { exact: true })).toHaveCount(0)
})

test('Undur takes away an addition and reverses an edit', async ({ page }) => {
  const [name, renamed, phone] = [uniqueName('Aminah'), uniqueName('Budi'), uniqueNumber()]
  await openPelanggan(page)
  await add(page, { name, phone })
  await button(page, 'Undur').tap()
  await expect(entry(page, name)).toHaveCount(0)

  await add(page, { name, phone })
  await entry(page, name).getByRole('link').tap()
  await button(page, 'Ubah').tap()
  await fill(page, { name: renamed, phone: '' })
  await button(page, 'Simpan').tap()
  await expect(title(page, renamed)).toBeVisible()
  await expect(page.getByText(phone)).toHaveCount(0)
  await button(page, 'Undur').tap()

  await expect(title(page, name)).toBeVisible()
  await expect(page.getByText(phone)).toBeVisible()
})

test('undoing an addition while looking at the Pelanggan says they are gone', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openPelanggan(page)
  await add(page, { name })
  await entry(page, name).getByRole('link').tap()
  await expect(title(page, name)).toBeVisible()

  await button(page, 'Undur').tap()

  await expect(page.getByText('Pelanggan ini tiada dalam senarai lagi.')).toBeVisible()
  await expect(button(page, 'Ubah')).toHaveCount(0)
})

test('saving without internet says nothing was saved, keeps what was typed, and works once it is back', async ({ page, context }) => {
  const [name, phone] = [uniqueName('Aminah'), uniqueNumber()]
  await openPelanggan(page)
  await button(page, 'Tambah Pelanggan').tap()
  await fill(page, { name, phone })
  await page.getByLabel('Catatan').fill('Contoh')
  await button(page, 'WhatsApp').tap()

  await context.setOffline(true)
  await button(page, 'Simpan').tap()
  await expect(alert(page, nothingSaved)).toBeVisible({ timeout: 20_000 })
  await expect(page.getByLabel('Nama', { exact: true })).toHaveValue(name)
  await expect(page.getByLabel('Nombor telefon', { exact: true })).toHaveValue(phone)
  await expect(page.getByLabel('Catatan')).toHaveValue('Contoh')
  await expect(button(page, 'WhatsApp')).toHaveAttribute('aria-pressed', 'true')

  await context.setOffline(false)
  await expect(entry(page, name)).toHaveCount(0)
  await button(page, 'Simpan').tap()
  await expect(entry(page, name)).toContainText(phone, { timeout: 20_000 })
  await expect(page.getByLabel('Catatan')).toHaveCount(0)
})

test('a save whose answer is lost is not reported as unsaved, and the list shows it', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openPelanggan(page)
  await button(page, 'Tambah Pelanggan').tap()
  await fill(page, { name })
  // The change reaches the database, but the connection drops before the answer comes back.
  await page.route('**/documents:commit*', async (route) => {
    await route.fetch()
    await route.abort('connectionreset')
  })
  await button(page, 'Simpan').tap()

  await expect(alert(page, mayBeSaved)).toBeVisible()
  await expect(page.getByLabel('Nama', { exact: true })).toHaveValue(name)
  await expect(entry(page, name)).toHaveCount(1)
})

test('when the list cannot be checked after a lost answer, it says so and can be tried again', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openPelanggan(page)
  await button(page, 'Tambah Pelanggan').tap()
  await fill(page, { name })
  await page.route('**/documents:commit*', async (route) => {
    await route.fetch()
    await page.route('**/Listen/channel*', (listen) => listen.abort('internetdisconnected'))
    await route.abort('connectionreset')
  })
  await button(page, 'Simpan').tap()

  await expect(alert(page, mayBeSaved)).toBeVisible()
  await expect(alert(page, 'senarai terkini tidak dapat dimuatkan')).toBeVisible({ timeout: 20_000 })
  await expect(entry(page, name)).toHaveCount(0)
  await page.unroute('**/Listen/channel*')
  await button(page, 'Cuba Lagi').tap()

  await expect(entry(page, name)).toHaveCount(1, { timeout: 20_000 })
  await expect(alert(page, 'senarai terkini tidak dapat dimuatkan')).toHaveCount(0)
  await expect(page.getByLabel('Nama', { exact: true })).toHaveValue(name)
})

test('a second tap while saving does not save twice', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openPelanggan(page)
  await button(page, 'Tambah Pelanggan').tap()
  await fill(page, { name })
  await button(page, 'Simpan').dblclick()
  await expect(entry(page, name)).toBeVisible()

  await page.reload()

  await expect(entry(page, name)).toHaveCount(1)
})

test('changing tabs or returning to the app does not read the whole list again, and Muat Semula does', async ({ page }) => {
  let reads = 0
  page.on('request', (request) => {
    if (decodeURIComponent(request.postData() ?? '').includes('"collectionId":"pelanggan"')) reads++
  })
  const [before, after] = [uniqueName('Aminah'), uniqueName('Budi')]
  await addPelangganElsewhere(before)
  await openPelanggan(page)
  await expect(entry(page, before)).toBeVisible()
  expect(reads).toBe(1)
  await addPelangganElsewhere(after)

  await tab(page, 'Hari Ini').tap()
  await expect(title(page, 'Hari Ini')).toBeVisible()
  await tab(page, 'Pelanggan').tap()
  await expect(entry(page, before)).toBeVisible()
  await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('online'))
  })
  await entry(page, before).getByRole('link').tap()
  await expect(button(page, 'Ubah')).toBeEnabled()
  await page.getByRole('link', { name: 'Kembali ke Pelanggan' }).tap()
  await expect(entry(page, before)).toBeVisible()
  expect(reads).toBe(1)
  await expect(entry(page, after)).toHaveCount(0)

  await button(page, 'Muat Semula').tap()
  await expect(entry(page, after)).toBeVisible()
  expect(reads).toBe(2)
})

test('a search without matches, an empty list and a list that did not load each say so', async ({ page, context }) => {
  await addPelangganElsewhere(uniqueName('Aminah'))
  await openPelanggan(page)
  await search(page).fill('tiada nama seperti ini')
  await expect(page.getByText('Tiada Pelanggan yang sepadan dengan carian ini.')).toBeVisible()

  // Other tests fill this database, so ask it for something that no Pelanggan has.
  await page.route('**/Listen/channel*', (route) => {
    const body = route.request().postData()
    return route.continue(body ? { postData: body.replace('__name__', 'tiada') } : {})
  })
  await page.reload()
  await expect(page.getByText('Belum ada Pelanggan.')).toBeVisible()

  await page.goto('/')
  await expect(title(page, 'Hari Ini')).toBeVisible()
  await page.unroute('**/Listen/channel*')
  await context.setOffline(true)
  await tab(page, 'Pelanggan').tap()
  await expect(alert(page, 'senarai terkini tidak dapat dimuatkan')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Belum ada Pelanggan.')).toHaveCount(0)
  await context.setOffline(false)
  await expect(page.getByRole('listitem').first()).toBeVisible({ timeout: 20_000 })
  await expect(alert(page, 'senarai terkini tidak dapat dimuatkan')).toHaveCount(0)
})

test('everything that can be tapped is at least 44px, and nothing runs off the side', async ({ page }) => {
  const name = uniqueName('Aminah')
  await openPelanggan(page)
  await add(page, { name })
  await expectLargeTargets(page)
  await button(page, 'Tambah Pelanggan').tap()
  await button(page, 'Lain-lain').tap()
  await button(page, 'Simpan').tap()
  await expectLargeTargets(page)
  await button(page, 'Kembali').tap()

  await entry(page, name).getByRole('link').tap()
  await expect(button(page, 'Ubah')).toBeVisible()
  await expectLargeTargets(page)
})

test('a Pelanggan far down the list opens at the top of their details', async ({ page }) => {
  const name = uniqueName('Zaiton')
  // Both the list and these details are longer than the screen.
  await Promise.all(Array.from({ length: 20 }, () => addPelangganElsewhere(uniqueName('Yusof'))))
  await addPelangganElsewhere(name, 'Contoh\n'.repeat(60))
  await openPelanggan(page)
  const last = entry(page, name).getByRole('link')
  await last.scrollIntoViewIfNeeded()

  await last.tap()

  await expect(button(page, 'Ubah')).toBeEnabled()
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('link', { name: 'Kembali ke Pelanggan' })).toBeInViewport({ ratio: 1 })
})
