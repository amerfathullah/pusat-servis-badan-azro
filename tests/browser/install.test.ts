import { expect, test } from '@playwright/test'
import { openAsPemilik, PEMILIK } from './azro.ts'

test('the app can be installed with the Azro icon and opens without browser bars', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  const devtools = await page.context().newCDPSession(page)

  const { installabilityErrors } = await devtools.send('Page.getInstallabilityErrors')
  // Test browsers always run in a private window, which is the one thing that blocks them.
  expect(installabilityErrors.filter((error) => error.errorId !== 'in-incognito')).toEqual([])

  const { data, url } = await devtools.send('Page.getAppManifest')
  const manifest = JSON.parse(data!)
  expect(manifest).toMatchObject({ name: 'Pusat Servis Badan Azro', short_name: 'Azro', display: 'standalone', lang: 'ms' })
  expect(manifest.icons.map((icon: { purpose?: string }) => icon.purpose)).toContain('maskable')
  for (const icon of manifest.icons) {
    const response = await page.request.get(new URL(icon.src, url).href)
    expect(response.headers()['content-type']).toBe('image/png')
  }
})

test('opening without internet explains the problem instead of a blank screen', async ({ page, context }) => {
  await openAsPemilik(page, PEMILIK)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Tiada sambungan internet' })).toBeVisible({ timeout: 20_000 })

  await context.setOffline(false)
  await expect(page.getByRole('heading', { level: 1, name: 'Hari Ini' })).toBeVisible({ timeout: 20_000 })
})
