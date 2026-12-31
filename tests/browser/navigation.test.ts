import { expect, test } from '@playwright/test'
import { openAsPemilik, PEMILIK, tab } from './azro.ts'

const AREAS = ['Hari Ini', 'Pelanggan', 'Kewangan', 'Lagi']

test('the Pemilik signs in, lands on Hari Ini and moves between all four areas', async ({ page }) => {
  await openAsPemilik(page, PEMILIK)

  for (const area of [...AREAS.slice(1), AREAS[0]!]) {
    await tab(page, area).tap()
    await expect(page.getByRole('heading', { level: 1, name: area })).toBeVisible()
    await expect(tab(page, area)).toHaveAttribute('aria-current', 'page')
  }
})

test('reloading and going back keep the Pemilik in the right area', async ({ page }) => {
  await openAsPemilik(page, PEMILIK)
  await tab(page, 'Pelanggan').tap()
  await tab(page, 'Kewangan').tap()

  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Kewangan' })).toBeVisible()

  await page.goBack()
  await expect(page.getByRole('heading', { level: 1, name: 'Pelanggan' })).toBeVisible()
})

test('the tabs sit at the bottom on a phone and at the top on a tablet', async ({ page, isMobile }) => {
  await openAsPemilik(page, PEMILIK)
  const heading = (await page.getByRole('heading', { level: 1 }).boundingBox())!
  await expect(page.getByRole('navigation')).toHaveCount(1)

  for (const area of AREAS) {
    const box = (await tab(page, area).boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
    if (isMobile) expect(box.y + box.height).toBeCloseTo(page.viewportSize()!.height, 0)
    else expect(box.y + box.height).toBeLessThanOrEqual(heading.y)
  }
})

test('on a phone only the active tab has a filled icon above its label', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'the tablet rail marks the active tab with an underline')
  await openAsPemilik(page, PEMILIK)
  await tab(page, 'Pelanggan').tap()
  await expect(tab(page, 'Pelanggan')).toHaveAttribute('aria-current', 'page')

  for (const area of AREAS) {
    const icon = tab(page, area).locator('svg')
    const label = tab(page, area).getByText(area)
    expect((await icon.boundingBox())!.y).toBeLessThan((await label.boundingBox())!.y)
    const fill = await icon.evaluate((svg) => getComputedStyle(svg).fill)
    if (area === 'Pelanggan') expect(fill).not.toBe('none')
    else expect(fill).toBe('none')
  }
})

test('Hari Ini shows the date in Malaysia', async ({ page }) => {
  await openAsPemilik(page, PEMILIK)
  await tab(page, 'Lagi').tap()

  await page.clock.setFixedTime('2026-12-31T16:00:00Z')
  await tab(page, 'Hari Ini').tap()

  await expect(page.getByText('01/01/2027')).toBeVisible()
})
