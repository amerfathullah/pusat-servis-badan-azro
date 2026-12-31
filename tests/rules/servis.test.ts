import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore'
import { beforeEach, expect, test, vi } from 'vitest'
import { openApp, openAsPemilik, PEMILIK, seed, STRANGER } from './harness.ts'

type App = Awaited<ReturnType<typeof openAsPemilik>>

beforeEach(() => seed())

async function listSeenBy(app: App) {
  const list = await app.data.servis.load()
  if (list.problem) throw new Error(`the list did not load: ${list.problem}`)
  return list
}

/** The list as short lines, so a test reads like the screen. */
async function linesSeenBy(app: App) {
  const { servis } = await listSeenBy(app)
  return servis.map(({ name, price, minutes, hidden }) => `${name} ${price} ${minutes}${hidden ? ' hidden' : ''}`)
}

const STARTING_LIST = [
  'Urutan Seluruh Badan 5000 60',
  'Urutan Refleksologi 5000 60',
  'Bekam 5000 60',
  'Sauna 5000 60',
  'Pakej Penuh 15000 180',
]

test('an empty database starts with the four Servis and Pakej Penuh', async () => {
  expect(await linesSeenBy(await openAsPemilik())).toEqual(STARTING_LIST)
})

test('two devices opening an empty list at the same moment create it once', async () => {
  const [phone, tablet] = await Promise.all([openAsPemilik(), openAsPemilik()])

  const [onPhone, onTablet] = await Promise.all([linesSeenBy(phone), linesSeenBy(tablet)])

  expect(onPhone).toEqual(STARTING_LIST)
  expect(onTablet).toEqual(STARTING_LIST)
  expect(await linesSeenBy(phone)).toEqual(STARTING_LIST)
})

const BEKAM = 'bekam'

/** Makes a change that must succeed, and gives back its Undur. */
async function saved(change: ReturnType<App['data']['servis']['edit']>) {
  const result = await change
  if (result.problem) throw new Error(`not saved: ${result.problem}`)
  return result.undo
}

test('an edited name, price and duration are seen on another device and kept on reopening', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()
  await listSeenBy(phone)

  await saved(phone.data.servis.edit(BEKAM, { name: 'Bekam Angin', price: 5550, minutes: 45 }))

  const expected = STARTING_LIST.with(2, 'Bekam Angin 5550 45')
  expect(await linesSeenBy(tablet)).toEqual(expected)
  expect(await linesSeenBy(await openAsPemilik())).toEqual(expected)
})

test('Undur restores what was there before an edit', async () => {
  const app = await openAsPemilik()
  await listSeenBy(app)
  const undo = await saved(app.data.servis.edit(BEKAM, { name: 'Bekam Angin', price: 5550, minutes: 45 }))

  expect(await undo()).toBeNull()

  expect(await linesSeenBy(app)).toEqual(STARTING_LIST)
})

test('Undur refuses when another device has changed the record since, and keeps the newer change', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()
  await listSeenBy(phone)
  const undo = await saved(phone.data.servis.edit(BEKAM, { name: 'Bekam', price: 6000, minutes: 60 }))
  await saved(tablet.data.servis.edit(BEKAM, { name: 'Bekam', price: 7000, minutes: 60 }))

  expect(await undo()).toBe('changed')

  expect(await linesSeenBy(phone)).toEqual(STARTING_LIST.with(2, 'Bekam 7000 60'))
})

test('Undur also refuses when the newer changes ended on the same values', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()
  await listSeenBy(phone)
  const undo = await saved(phone.data.servis.edit(BEKAM, { name: 'Bekam', price: 6000, minutes: 60 }))
  await saved(tablet.data.servis.edit(BEKAM, { name: 'Bekam', price: 7000, minutes: 60 }))
  await saved(tablet.data.servis.edit(BEKAM, { name: 'Bekam', price: 6000, minutes: 60 }))

  expect(await undo()).toBe('changed')

  expect(await linesSeenBy(phone)).toEqual(STARTING_LIST.with(2, 'Bekam 6000 60'))
})

const BEDAK = { name: 'Bedak Sejuk', price: 3050, minutes: 30 }

async function idOf(app: App, name: string) {
  const { servis } = await listSeenBy(app)
  return servis.find((entry) => entry.name === name)!.id
}

test('an added Servis joins the end of the list, and Undur takes it away', async () => {
  const app = await openAsPemilik()
  await listSeenBy(app)

  const undo = await saved(app.data.servis.add(BEDAK))
  expect(await linesSeenBy(app)).toEqual([...STARTING_LIST, 'Bedak Sejuk 3050 30'])

  expect(await undo()).toBeNull()
  expect(await linesSeenBy(app)).toEqual(STARTING_LIST)
})

test('a hidden Servis stays in the list, can be shown again, and Undur reverses both', async () => {
  const app = await openAsPemilik()
  await listSeenBy(app)
  const hidden = STARTING_LIST.with(2, 'Bekam 5000 60 hidden')

  const undoHide = await saved(app.data.servis.hide(BEKAM))
  expect(await linesSeenBy(app)).toEqual(hidden)
  expect(await undoHide()).toBeNull()
  expect(await linesSeenBy(app)).toEqual(STARTING_LIST)

  await saved(app.data.servis.hide(BEKAM))
  const undoShow = await saved(app.data.servis.show(BEKAM))
  expect(await linesSeenBy(app)).toEqual(STARTING_LIST)
  expect(await undoShow()).toBeNull()
  expect(await linesSeenBy(app)).toEqual(hidden)
})

test('editing a hidden Servis does not show it again', async () => {
  const app = await openAsPemilik()
  await listSeenBy(app)
  await saved(app.data.servis.hide(BEKAM))

  await saved(app.data.servis.edit(BEKAM, { name: 'Bekam', price: 6000, minutes: 60 }))

  expect(await linesSeenBy(app)).toEqual(STARTING_LIST.with(2, 'Bekam 6000 60 hidden'))
})

test('a deleted Servis stays deleted, and Undur brings back the same entry', async () => {
  const app = await openAsPemilik()
  await listSeenBy(app)
  await saved(app.data.servis.add(BEDAK))
  const id = await idOf(app, BEDAK.name)

  const undo = await saved(app.data.servis.remove(id))
  expect(await linesSeenBy(await openAsPemilik())).toEqual(STARTING_LIST)

  expect(await undo()).toBeNull()
  expect(await idOf(app, BEDAK.name)).toBe(id)
  expect(await linesSeenBy(app)).toEqual([...STARTING_LIST, 'Bedak Sejuk 3050 30'])
})

test('Undur of an addition refuses once another device has changed the new Servis', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()
  await listSeenBy(phone)
  const undo = await saved(phone.data.servis.add(BEDAK))
  await saved(tablet.data.servis.edit(await idOf(tablet, BEDAK.name), { ...BEDAK, price: 4000 }))

  expect(await undo()).toBe('changed')

  expect(await linesSeenBy(phone)).toEqual([...STARTING_LIST, 'Bedak Sejuk 4000 30'])
})

test('changing a Servis that another device deleted says so and does not bring it back', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()
  await listSeenBy(phone)
  await saved(phone.data.servis.add(BEDAK))
  const id = await idOf(phone, BEDAK.name)
  await saved(tablet.data.servis.remove(id))

  expect(await phone.data.servis.edit(id, BEDAK)).toEqual({ problem: 'missing' })
  expect(await phone.data.servis.hide(id)).toEqual({ problem: 'missing' })
  expect(await phone.data.servis.remove(id)).toEqual({ problem: 'missing' })

  expect(await linesSeenBy(phone)).toEqual(STARTING_LIST)
})

test('the original four and Pakej Penuh cannot be deleted', async () => {
  const app = await openAsPemilik()
  const { servis } = await listSeenBy(app)
  expect(servis.map(({ canDelete }) => canDelete)).toEqual([false, false, false, false, false])

  for (const { id } of servis) expect(await app.data.servis.remove(id)).toEqual({ problem: 'failed' })

  expect(await linesSeenBy(app)).toEqual(STARTING_LIST)
  await saved(app.data.servis.add(BEDAK))
  expect((await listSeenBy(app)).servis.at(-1)).toMatchObject({ name: BEDAK.name, canDelete: true })
})

test('Pakej Penuh is unavailable while any of the original four is hidden', async () => {
  const app = await openAsPemilik()
  const pakejPenuh = async () => (await listSeenBy(app)).pakejPenuh
  expect(await pakejPenuh()).toEqual({ available: true, hidden: [] })

  for (const { id, name } of (await listSeenBy(app)).servis.slice(0, 4)) {
    await saved(app.data.servis.hide(id))
    expect(await pakejPenuh()).toEqual({ available: false, hidden: [name] })
    await saved(app.data.servis.show(id))
    expect(await pakejPenuh()).toEqual({ available: true, hidden: [] })
  }
})

test('Pakej Penuh is unavailable while it is hidden itself', async () => {
  const app = await openAsPemilik()
  await listSeenBy(app)
  await saved(app.data.servis.hide('pakej-penuh'))
  await saved(app.data.servis.hide(BEKAM))
  expect((await listSeenBy(app)).pakejPenuh).toEqual({ available: false, hidden: ['Bekam', 'Pakej Penuh'] })
  await saved(app.data.servis.show(BEKAM))

  expect((await listSeenBy(app)).pakejPenuh).toEqual({ available: false, hidden: ['Pakej Penuh'] })
})

test('Pakej Penuh ignores an added Servis, and knows a renamed one', async () => {
  const app = await openAsPemilik()
  await listSeenBy(app)
  await saved(app.data.servis.add(BEDAK))
  await saved(app.data.servis.hide(await idOf(app, BEDAK.name)))
  expect((await listSeenBy(app)).pakejPenuh).toEqual({ available: true, hidden: [] })

  await saved(app.data.servis.edit('sauna', { name: 'Sauna Herba', price: 5000, minutes: 60 }))
  await saved(app.data.servis.hide('sauna'))
  expect((await listSeenBy(app)).pakejPenuh).toEqual({ available: false, hidden: ['Sauna Herba'] })
})

test('reopening never resets a hidden entry or brings back a deleted one', async () => {
  const app = await openAsPemilik()
  await listSeenBy(app)
  await saved(app.data.servis.add(BEDAK))
  await saved(app.data.servis.remove(await idOf(app, BEDAK.name)))
  for (const { id } of (await listSeenBy(app)).servis) await saved(app.data.servis.hide(id))

  expect(await linesSeenBy(await openAsPemilik())).toEqual(STARTING_LIST.map((line) => `${line} hidden`))
})

test('loading again does not settle for the answer to an earlier load', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()
  await listSeenBy(phone)
  const release = phone.connection.holdAnswers()
  const earlier = phone.data.servis.load()
  await phone.connection.answerHeld()
  await saved(tablet.data.servis.hide(BEKAM))

  const later = linesSeenBy(phone)
  release()
  await earlier

  expect(await later).toEqual(STARTING_LIST.with(2, 'Bekam 5000 60 hidden'))
})

test('without internet nothing is saved, then or later, and trying again works', async () => {
  const app = await openAsPemilik()
  await listSeenBy(app)
  const undo = await saved(app.data.servis.hide(BEKAM))
  const hidden = STARTING_LIST.with(2, 'Bekam 5000 60 hidden')
  await app.connection.cut()

  expect(await app.data.servis.add(BEDAK)).toEqual({ problem: 'offline' })
  expect(await app.data.servis.edit(BEKAM, BEDAK)).toEqual({ problem: 'offline' })
  expect(await undo()).toBe('offline')
  expect(await app.data.servis.load()).toEqual({ problem: 'offline' })

  await app.connection.restore()
  await vi.waitFor(async () => expect(await linesSeenBy(app)).toEqual(hidden), 10_000)
  expect(await undo()).toBeNull()
  expect(await linesSeenBy(app)).toEqual(STARTING_LIST)
})

const RECORD = { nama: 'Bedak Sejuk', harga: 3050, tempoh: 30, tersembunyi: false, versi: 1 }
const REFUSED = { code: 'permission-denied' }

async function expectClosed(app: Awaited<ReturnType<typeof openApp>>) {
  const bekam = doc(app.db, 'servis/bekam')
  await expect(getDoc(bekam)).rejects.toMatchObject(REFUSED)
  await expect(getDocs(collection(app.db, 'servis'))).rejects.toMatchObject(REFUSED)
  await expect(setDoc(doc(app.db, 'servis/baharu'), RECORD)).rejects.toMatchObject(REFUSED)
  await expect(updateDoc(bekam, { harga: 1, versi: 2 })).rejects.toMatchObject(REFUSED)
  await expect(deleteDoc(doc(app.db, 'servis/tambahan'))).rejects.toMatchObject(REFUSED)
  expect(await app.data.servis.load()).toEqual({ problem: 'failed' })
  expect(await app.data.servis.add(BEDAK)).toEqual({ problem: 'failed' })
}

test('the list is closed when signed out and to an account that is not allowed', async () => {
  const pemilik = await openAsPemilik()
  await listSeenBy(pemilik)
  await setDoc(doc(pemilik.db, 'servis/tambahan'), RECORD)

  const signedOut = await openApp()
  await signedOut.waitForAccess('signed-out')
  await expectClosed(signedOut)

  const stranger = await openApp()
  await stranger.googleSignIn(STRANGER)
  await stranger.waitForAccess('refused')
  await expectClosed(stranger)

  expect(await linesSeenBy(pemilik)).toEqual([...STARTING_LIST, 'Bedak Sejuk 3050 30'])
})

test('a refused save tells the open app that access was lost', async () => {
  const app = await openAsPemilik()
  await listSeenBy(app)
  await seed([])

  expect(await app.data.servis.hide(BEKAM)).toEqual({ problem: 'failed' })

  expect(app.data.access()).toEqual({ status: 'refused', email: PEMILIK, lost: true })
})

const WITHOUT_DURATION = { nama: 'Bedak Sejuk', harga: 3050, tersembunyi: false, versi: 1 }

test.each([
  ['a price with a fraction of a sen', { ...RECORD, harga: 3050.5 }],
  ['a price of zero', { ...RECORD, harga: 0 }],
  ['a negative price', { ...RECORD, harga: -100 }],
  ['a price saved as text', { ...RECORD, harga: '3050' }],
  ['no name', { ...RECORD, nama: '' }],
  ['a name of only spaces', { ...RECORD, nama: '   ' }],
  ['a name over 100 characters', { ...RECORD, nama: 'x'.repeat(101) }],
  ['no minutes', { ...RECORD, tempoh: 0 }],
  ['over 720 minutes', { ...RECORD, tempoh: 721 }],
  ['a fraction of a minute', { ...RECORD, tempoh: 30.5 }],
  ['a hidden mark that is not yes or no', { ...RECORD, tersembunyi: 'ya' }],
  ['a missing field', WITHOUT_DURATION],
  ['an unknown field', { ...RECORD, catatan: 'Contoh' }],
])('a record with %s is refused, new or changed', async (_name, record) => {
  const app = await openAsPemilik()
  await setDoc(doc(app.db, 'servis/tambahan'), RECORD)

  await expect(setDoc(doc(app.db, 'servis/baharu'), record)).rejects.toMatchObject(REFUSED)
  await expect(setDoc(doc(app.db, 'servis/tambahan'), { ...record, versi: 2 })).rejects.toMatchObject(REFUSED)
})

test('a change that does not move the version on is refused, because Undur would miss it', async () => {
  const app = await openAsPemilik()
  const record = doc(app.db, 'servis/tambahan')
  await setDoc(record, RECORD)

  await expect(setDoc(record, { ...RECORD, harga: 4000 })).rejects.toMatchObject(REFUSED)
  await setDoc(record, { ...RECORD, harga: 4000, versi: 2 })
})
