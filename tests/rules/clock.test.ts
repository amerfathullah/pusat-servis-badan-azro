import { expect, test } from 'vitest'
import { openApp } from './harness.ts'

test('today changes at midnight in Malaysia, not in UTC', async () => {
  let now = new Date('2026-12-31T15:59:59Z')
  const { data } = await openApp({ clock: () => now })
  expect(data.today()).toBe('31/12/2026')

  now = new Date('2026-12-31T16:00:00Z')
  expect(data.today()).toBe('01/01/2027')
})
