import { expect, test } from 'vitest'
import { openApp, setDeviceZone } from './harness.ts'

test.each(['UTC', 'America/Los_Angeles', 'Pacific/Auckland'])(
  'the date and time are those in Malaysia, with the device set to %s',
  async (zone) => {
    setDeviceZone(zone)
    let now = new Date('2026-12-31T15:59:59Z')
    const { data } = await openApp({ clock: () => now })
    expect(data.now()).toEqual({ date: '2026-12-31', time: '23:59' })

    now = new Date('2026-12-31T16:00:00Z')
    expect(data.now()).toEqual({ date: '2027-01-01', time: '00:00' })
  },
)
