import { expect, test, type Page } from '@playwright/test'
import { openSignedIn, PEMILIK, tab } from './azro.ts'

// Every test here shares one database with the others and runs at two sizes at
// once. Each works on a Servis of its own, so that none disturbs another.

const nothingSaved = 'Tiada sambungan internet. Tiada apa-apa disimpan.'
const mayBeSaved = 'aplikasi tidak pasti sama ada perubahan ini telah disimpan'

const row = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
/** Found by its words, because a lost connection can also stop the list from loading and say so. */
const alert = (page: Page, text: string) => page.getByRole('alert').filter({ hasText: text })
const uniqueName = (name: string) => `${name} ${crypto.randomUUID().slice(0, 8)}`

async function openServis(page: Page) {
  await openSignedIn(page, PEMILIK)
  await tab(page, 'Lagi').tap()
  await page.getByRole('link', { name: 'Servis' }).tap()
  await expect(page.getByRole('heading', { level: 1, name: 'Servis' })).toBeVisible()
  await expect(row(page, 'Urutan Refleksologi')).toBeVisible()
}

async function fill(page: Page, values: { name?: string; price?: string; minutes?: string }) {
  if (values.name !== undefined) await page.getByLabel('Nama').fill(values.name)
  if (values.price !== undefined) await page.getByLabel('Harga (RM)').fill(values.price)
  if (values.minutes !== undefined) await page.getByLabel('Tempoh (minit)').fill(values.minutes)
}

async function add(page: Page, name: string) {
  await button(page, 'Tambah Servis').tap()
  await fill(page, { name, price: '30.5', minutes: '30' })
  await button(page, 'Simpan').tap()
  await expect(row(page, name)).toBeVisible()
}

test('the list under Lagi starts with the four Servis and Pakej Penuh', async ({ page }) => {
  await openServis(page)

  await expect(tab(page, 'Lagi')).toHaveAttribute('aria-current', 'page')
  for (const [name, details] of [
    ['Urutan Seluruh Badan', 'RM50.00 · 60 minit'],
    ['Urutan Refleksologi', 'RM50.00 · 60 minit'],
    ['Bekam', 'RM50.00 · 60 minit'],
    ['Sauna', 'RM50.00 · 60 minit'],
    ['Pakej Penuh', 'RM150.00 · 180 minit'],
  ] as const) {
    await expect(row(page, name)).toContainText(details)
    await expect(row(page, name).getByRole('button', { name: 'Padam' })).toHaveCount(0)
  }
})

test('the Pemilik adds, edits, hides and shows a Servis, and Undur reverses a change', async ({ page }) => {
  const name = uniqueName('Bedak Sejuk')
  const renamed = uniqueName('Bedak Herba')
  await openServis(page)

  await add(page, name)
  await expect(row(page, name)).toContainText('RM30.50 · 30 minit')

  await button(page, `Ubah ${name}`).tap()
  await expect(page.getByLabel('Harga (RM)')).toHaveValue('30.50')
  await fill(page, { name: renamed, price: '35', minutes: '45' })
  await button(page, 'Simpan').tap()
  await expect(row(page, renamed)).toContainText('RM35.00 · 45 minit')
  await button(page, 'Undur').tap()
  await expect(row(page, name)).toContainText('RM30.50 · 30 minit')
  await expect(row(page, renamed)).toHaveCount(0)

  await button(page, `Sembunyikan ${name}`).tap()
  await expect(row(page, name).getByText('Tersembunyi')).toBeVisible()
  await page.reload()
  await expect(row(page, name).getByText('Tersembunyi')).toBeVisible()
  await button(page, `Tunjukkan ${name}`).tap()
  await expect(row(page, name).getByText('Tersembunyi')).toHaveCount(0)
})

test('Undur goes away by itself after a few seconds', async ({ page }) => {
  await openServis(page)
  await add(page, uniqueName('Bedak Sejuk'))

  await expect(button(page, 'Undur')).toBeVisible()
  await page.waitForTimeout(4000)
  await expect(button(page, 'Undur')).toBeVisible()
  await expect(button(page, 'Undur')).toHaveCount(0, { timeout: 8000 })
})

test('deleting asks first, does nothing when refused, and can be undone', async ({ page }) => {
  const name = uniqueName('Bedak Sejuk')
  await openServis(page)
  await add(page, name)

  await button(page, `Padam ${name}`).tap()
  await expect(page.getByRole('dialog')).toContainText(name)
  await button(page, 'Kembali').tap()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await expect(row(page, name)).toBeVisible()

  await button(page, `Padam ${name}`).tap()
  await page.getByRole('dialog').getByRole('button', { name: 'Padam' }).tap()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(row(page, name)).toHaveCount(0)
  await button(page, 'Undur').tap()
  await expect(row(page, name)).toBeVisible()
})

test('a badly typed form says what to fix and saves nothing', async ({ page }) => {
  await openServis(page)
  await button(page, 'Tambah Servis').tap()
  await fill(page, { name: ' ', price: '50.555', minutes: '721' })
  await button(page, 'Simpan').tap()

  await expect(page.getByLabel('Nama')).toHaveAccessibleDescription('Taip nama Servis.')
  await expect(page.getByLabel('Harga (RM)')).toHaveAccessibleDescription('Taip harga lebih daripada RM0.00, seperti 50 atau 50.50.')
  await expect(page.getByLabel('Tempoh (minit)')).toHaveAccessibleDescription('Taip tempoh antara 1 hingga 720 minit.')
  await expect(page.getByLabel('Harga (RM)')).toHaveValue('50.555')
  await expect(page.getByLabel('Nama')).toBeFocused()
})

test('saving without internet says nothing was saved, keeps what was typed, and works once it is back', async ({ page, context }) => {
  const name = uniqueName('Bedak Sejuk')
  await openServis(page)
  await button(page, 'Tambah Servis').tap()
  await fill(page, { name, price: '30.55', minutes: '30' })

  await context.setOffline(true)
  await button(page, 'Simpan').tap()
  await expect(alert(page, nothingSaved)).toBeVisible({ timeout: 20_000 })
  await expect(page.getByLabel('Nama')).toHaveValue(name)
  await expect(page.getByLabel('Harga (RM)')).toHaveValue('30.55')
  await expect(page.getByLabel('Tempoh (minit)')).toHaveValue('30')

  await context.setOffline(false)
  await expect(row(page, name)).toHaveCount(0)
  await button(page, 'Simpan').tap()
  await expect(row(page, name)).toContainText('RM30.55 · 30 minit', { timeout: 20_000 })
  await expect(page.getByLabel('Nama')).toHaveCount(0)
})

test('Undur without internet says nothing was saved and can be tried again', async ({ page, context }) => {
  const name = uniqueName('Bedak Sejuk')
  await openServis(page)
  await add(page, name)

  await context.setOffline(true)
  await button(page, 'Undur').tap()
  await expect(alert(page, nothingSaved)).toBeVisible({ timeout: 20_000 })

  await context.setOffline(false)
  await button(page, 'Undur').tap()
  await expect(row(page, name)).toHaveCount(0, { timeout: 20_000 })
})

test('a save whose answer is lost is not reported as unsaved, and happens once', async ({ page }) => {
  const name = uniqueName('Bedak Sejuk')
  await openServis(page)
  await button(page, 'Tambah Servis').tap()
  await fill(page, { name, price: '30', minutes: '30' })

  // The change reaches the database, but the connection drops before the answer comes back.
  await page.route('**/documents:commit*', async (route) => {
    await route.fetch()
    await route.abort('connectionreset')
  })
  await button(page, 'Simpan').tap()

  await expect(alert(page, mayBeSaved)).toBeVisible()
  await expect(alert(page, 'Tiada apa-apa disimpan')).toHaveCount(0)
  await expect(page.getByLabel('Nama')).toHaveValue(name)
  await expect(row(page, name)).toHaveCount(1)
})

test('a second tap while saving does not save twice', async ({ page }) => {
  const name = uniqueName('Bedak Sejuk')
  await openServis(page)
  await button(page, 'Tambah Servis').tap()
  await fill(page, { name, price: '30', minutes: '30' })

  await button(page, 'Simpan').dblclick()

  await expect(row(page, name)).toBeVisible()
  await page.reload()
  await expect(row(page, name)).toHaveCount(1)
})

test('Pakej Penuh says which hidden Servis makes it unavailable', async ({ page }, { project }) => {
  // One each, because both sizes change the same list at the same time.
  const name = project.name === 'phone' ? 'Bekam' : 'Sauna'
  await openServis(page)

  await button(page, `Sembunyikan ${name}`).tap()
  const reason = row(page, 'Pakej Penuh').getByText('Tidak tersedia')
  await expect(reason).toContainText(name)

  await button(page, `Tunjukkan ${name}`).tap()
  await expect(reason.filter({ hasText: name })).toHaveCount(0)
})

test('everything that can be tapped is at least 44px, and nothing runs off the side', async ({ page }) => {
  const name = uniqueName('Bedak Sejuk')
  await openSignedIn(page, PEMILIK)
  await tab(page, 'Lagi').tap()
  const targets = page.locator('main, .toast, dialog').locator('a, button, input')
  const expectLargeTargets = async () => {
    // Measured all at once, because the Undur message can go away and the list can change in between.
    const sizes = await targets.evaluateAll((elements) =>
      elements.map((element) => {
        const { width, height } = element.getBoundingClientRect()
        return { target: element.textContent, width, height }
      }),
    )
    expect(sizes.filter(({ width, height }) => width < 44 || height < 44)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  }
  await expect(targets.first()).toBeVisible()
  await expectLargeTargets()

  await page.getByRole('link', { name: 'Servis' }).tap()
  await add(page, name)
  await expect(button(page, 'Undur')).toBeVisible()
  await button(page, 'Tambah Servis').tap()
  await expectLargeTargets()
  await button(page, 'Kembali').tap()

  await button(page, `Padam ${name}`).tap()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expectLargeTargets()
})

test('the Undur message does not keep the last entry out of reach', async ({ page }) => {
  await openServis(page)
  await add(page, uniqueName('Zaitun'))
  const last = page.getByRole('listitem').last().getByRole('button').first()

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))

  const message = (await page.locator('.toast').boundingBox())!
  const reachable = (await last.boundingBox())!
  expect(reachable.y + reachable.height).toBeLessThanOrEqual(message.y)
})

test('a failed delete is not blamed on the next Servis', async ({ page, context }) => {
  const [first, second] = [uniqueName('Bedak Sejuk'), uniqueName('Bedak Herba')]
  await openServis(page)
  await add(page, first)
  await add(page, second)
  const dialog = page.getByRole('dialog')
  await button(page, `Padam ${first}`).tap()
  await context.setOffline(true)
  await dialog.getByRole('button', { name: 'Padam' }).tap()
  await expect(dialog.getByRole('alert')).toContainText(nothingSaved, { timeout: 20_000 })
  await context.setOffline(false)
  await button(page, 'Kembali').tap()

  await button(page, `Padam ${second}`).tap()

  await expect(dialog).toContainText(second)
  await expect(dialog.getByRole('alert')).toHaveCount(0)
})

test('a message that nothing was saved goes away once a later change is saved', async ({ page, context }) => {
  const name = uniqueName('Bedak Sejuk')
  await openServis(page)
  await add(page, name)
  await context.setOffline(true)
  await button(page, `Sembunyikan ${name}`).tap()
  await expect(row(page, name).getByRole('alert')).toContainText(nothingSaved, { timeout: 20_000 })
  await context.setOffline(false)

  await button(page, `Ubah ${name}`).tap()
  await fill(page, { price: '45' })
  await button(page, 'Simpan').tap()

  await expect(row(page, name)).toContainText('RM45.00', { timeout: 20_000 })
  await expect(row(page, name).getByRole('alert')).toHaveCount(0)
})

test('Undur updates the list even after leaving the screen and coming back', async ({ page }) => {
  const name = uniqueName('Bedak Sejuk')
  await openServis(page)
  await add(page, name)
  await button(page, `Sembunyikan ${name}`).tap()
  await expect(row(page, name).getByText('Tersembunyi')).toBeVisible()
  await page.getByRole('link', { name: 'Kembali ke Lagi' }).tap()
  await page.getByRole('link', { name: 'Servis' }).tap()
  await expect(row(page, name).getByText('Tersembunyi')).toBeVisible()

  await button(page, 'Undur').tap()

  await expect(row(page, name).getByText('Tersembunyi')).toHaveCount(0)
})

test('Undur can be tapped as soon as a delete is saved, even when the list is slow to load', async ({ page }) => {
  const name = uniqueName('Bedak Sejuk')
  await openServis(page)
  await add(page, name)
  await button(page, `Padam ${name}`).tap()
  await page.route('**/Listen/channel*', () => {}) // Never answered.

  await page.getByRole('dialog').getByRole('button', { name: 'Padam' }).tap()

  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 3000 })
  await expect(page.getByText(`${name} dipadam.`)).toBeVisible()
})

test('one change is saved at a time, and a failure is still told after leaving the screen', async ({ page }) => {
  const name = uniqueName('Bedak Sejuk')
  await openServis(page)
  await add(page, name)
  let loseConnection = () => {}
  const lost = new Promise<void>((resolve) => (loseConnection = resolve))
  await page.route('**/documents:batchGet*', async (route) => {
    await lost
    await route.abort('internetdisconnected')
  })

  await button(page, `Sembunyikan ${name}`).tap()
  await expect(button(page, 'Sembunyikan Urutan Refleksologi')).toBeDisabled()
  await expect(button(page, 'Undur')).toBeDisabled()
  await tab(page, 'Hari Ini').tap()
  await expect(page.getByRole('heading', { level: 1, name: 'Hari Ini' })).toBeVisible()
  loseConnection()

  await expect(alert(page, nothingSaved)).toBeVisible()
})
