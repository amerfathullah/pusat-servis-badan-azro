import { beforeEach, expect, test, vi } from 'vitest'
import { openApp, openAsPemilik, PEMILIK, seed, STRANGER } from './harness.ts'

beforeEach(() => seed())

test('an allowed account reads the business name', async () => {
  const app = await openApp()
  await app.googleSignIn(PEMILIK)

  expect(await app.waitForAccess('allowed')).toEqual({
    status: 'allowed',
    settings: { businessName: 'Pusat Servis Contoh (Ujian)' },
  })
})

test('an account that is not on the allowed list is refused', async () => {
  const app = await openApp()
  await app.googleSignIn(STRANGER)

  expect(await app.waitForAccess('refused')).toEqual({ status: 'refused', email: STRANGER, lost: false })
})

test('an allowed email that is not verified is refused', async () => {
  const email = `${crypto.randomUUID()}@example.com`
  await seed([email])
  const app = await openApp()
  await app.unverifiedSignIn(email)

  await app.waitForAccess('refused')
})

test('the app asks for sign-in when nobody is signed in', async () => {
  const app = await openApp()

  expect(await app.waitForAccess('signed-out')).toEqual({ status: 'signed-out', ended: false })
})

test('an account removed from the allowed list loses access while the app is open', async () => {
  const app = await openAsPemilik()

  await seed([])
  await app.data.recheckAccess()

  expect(app.data.access()).toEqual({ status: 'refused', email: PEMILIK, lost: true })
})

test('checking again does not forget that access was lost', async () => {
  const app = await openAsPemilik()
  await seed([])

  await Promise.all([app.data.recheckAccess(), app.data.recheckAccess()])
  await app.data.recheckAccess()

  expect(app.data.access()).toEqual({ status: 'refused', email: PEMILIK, lost: true })
})

test('a check does not settle for the answer to an earlier one', async () => {
  const app = await openAsPemilik()
  const release = app.connection.holdAnswers()
  const earlier = app.data.recheckAccess()
  await app.connection.answerHeld()
  await seed([])

  const later = app.data.recheckAccess()
  release()
  await Promise.all([earlier, later])

  expect(app.data.access()).toEqual({ status: 'refused', email: PEMILIK, lost: true })
})

test('losing internet does not hide that access was lost', async () => {
  const app = await openAsPemilik()
  await seed([])
  await app.data.recheckAccess()

  await app.connection.cut()
  await app.data.recheckAccess()

  expect(app.data.access()).toEqual({ status: 'refused', email: PEMILIK, lost: true })
})

test('Log Keluar signs out', async () => {
  const app = await openAsPemilik()

  await app.data.signOut()

  expect(await app.waitForAccess('signed-out')).toEqual({ status: 'signed-out', ended: false })
})

test('a session that ends without Log Keluar is reported as ended', async () => {
  const app = await openAsPemilik()

  await app.auth.signOut()

  expect(await app.waitForAccess('signed-out')).toEqual({ status: 'signed-out', ended: true })
})

test('opening without internet is reported as offline, then recovers', async () => {
  const app = await openApp()
  await app.connection.cut()
  await app.googleSignIn(PEMILIK)
  await app.waitForAccess('offline')

  await app.connection.restore()
  await vi.waitFor(async () => {
    await app.data.recheckAccess()
    expect(app.data.access().status).toBe('allowed')
  }, 10_000)
})

test('losing internet does not take an allowed account out of the app', async () => {
  const app = await openAsPemilik()

  await app.connection.cut()
  await app.data.recheckAccess()

  expect(app.data.access().status).toBe('allowed')
})

test('screens hear about every change of access', async () => {
  const app = await openApp()
  const seen: string[] = []
  const stop = app.data.subscribeAccess(() => seen.push(app.data.access().status))
  await app.waitForAccess('signed-out')
  await app.googleSignIn(PEMILIK)
  await app.waitForAccess('allowed')
  stop()
  await app.data.signOut()
  await app.waitForAccess('signed-out')

  expect(seen).toEqual(['signed-out', 'checking', 'allowed'])
})
