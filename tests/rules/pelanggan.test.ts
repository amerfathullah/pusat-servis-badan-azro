import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, writeBatch } from 'firebase/firestore'
import { beforeEach, expect, test, vi } from 'vitest'
import { TINJAUAN, type Pelanggan, type PelangganDetails, type Tinjauan } from '../../src/data/pelanggan.ts'
import type { SaveProblem, Undo } from '../../src/data/saving.ts'
import { adminDb, openApp, openAsPemilik, PEMILIK, seed, STRANGER } from './harness.ts'

type App = Awaited<ReturnType<typeof openAsPemilik>>

beforeEach(() => seed())

const NOTHING: PelangganDetails = { name: null, phone: null, address: null, notes: null, tinjauan: null, earlierVisits: 0 }
const AMINAH = { ...NOTHING, name: 'Aminah Contoh', phone: '+60123456789' }
const BUDI = { ...NOTHING, name: 'Budi Contoh', phone: '+60312345678' }

/** Makes a change that must succeed, and gives back its Undur. */
async function saved(change: Promise<{ problem: SaveProblem } | { problem: null; undo: Undo }>) {
  const result = await change
  if (result.problem !== null) throw new Error(`not saved: ${result.problem}`)
  return result.undo
}

/** Every Pelanggan in the database now, in the order of the list. */
async function listSeenBy(app: App): Promise<Pelanggan[]> {
  const problem = await app.data.pelanggan.reload()
  if (problem) throw new Error(`the list did not load: ${problem}`)
  return app.data.pelanggan.list()!
}

/** The list as short lines, so a test reads like the screen. */
async function linesSeenBy(app: App) {
  return (await listSeenBy(app)).map(({ name, phone }) => [name, phone].filter(Boolean).join(' '))
}

async function idOf(app: App, { name, phone }: PelangganDetails) {
  return (await listSeenBy(app)).find((entry) => entry.name === name && entry.phone === phone)!.id
}

test('a Pelanggan is seen on another device with everything that was entered', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()
  const details: PelangganDetails = {
    name: 'Aminah Contoh',
    phone: '+60123456789',
    address: '1 Jalan Contoh\n50000 Kuala Lumpur',
    notes: 'Suka datang waktu pagi',
    tinjauan: 'kawan-keluarga',
    earlierVisits: 12,
  }

  await saved(phone.data.pelanggan.add(details))

  expect(await listSeenBy(tablet)).toEqual([{ id: expect.any(String), ...details }])
})

test('a name alone or a phone number alone is enough, and two Pelanggan may share a name', async () => {
  const app = await openAsPemilik()
  expect(await linesSeenBy(app)).toEqual([])

  await saved(app.data.pelanggan.add({ ...NOTHING, phone: '+60123456789' }))
  await saved(app.data.pelanggan.add({ ...NOTHING, name: 'Zaiton Contoh' }))
  await saved(app.data.pelanggan.add({ ...NOTHING, name: 'aminah contoh' }))
  await saved(app.data.pelanggan.add({ ...NOTHING, name: 'Zaiton Contoh' }))

  // By name, whatever the letter case, then those known only by number.
  expect(await linesSeenBy(app)).toEqual(['aminah contoh', 'Zaiton Contoh', 'Zaiton Contoh', '+60123456789'])
})

test('either the name or the number can be removed later, but not both', async () => {
  const app = await openAsPemilik()
  expect(await app.data.pelanggan.add(NOTHING)).toEqual({ problem: 'failed' })
  await saved(app.data.pelanggan.add(AMINAH))
  const id = await idOf(app, AMINAH)

  await saved(app.data.pelanggan.edit(id, { ...AMINAH, name: null }))
  expect(await linesSeenBy(app)).toEqual(['+60123456789'])
  await saved(app.data.pelanggan.edit(id, { ...AMINAH, phone: null }))
  expect(await linesSeenBy(app)).toEqual(['Aminah Contoh'])

  expect(await app.data.pelanggan.edit(id, NOTHING)).toEqual({ problem: 'failed' })
  expect(await linesSeenBy(app)).toEqual(['Aminah Contoh'])
})

test('Tinjauan can be skipped, changed to each of the six choices, and cleared', async () => {
  const app = await openAsPemilik()
  await saved(app.data.pelanggan.add(AMINAH))
  const id = await idOf(app, AMINAH)

  const choices = Object.keys(TINJAUAN) as Tinjauan[]
  expect(choices).toHaveLength(6)
  for (const tinjauan of [...choices, null]) {
    await saved(app.data.pelanggan.edit(id, { ...AMINAH, tinjauan }))
    expect(await listSeenBy(app)).toMatchObject([{ tinjauan }])
  }
})

test('a number that another Pelanggan has is refused, and the answer says who has it', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()
  expect(await listSeenBy(tablet)).toEqual([])
  await saved(phone.data.pelanggan.add(AMINAH))
  await saved(phone.data.pelanggan.add(BUDI))
  const [aminah, budi] = await listSeenBy(phone)

  // The tablet's list is still empty, so only the database can know.
  expect(await tablet.data.pelanggan.add({ ...NOTHING, name: 'Citra Contoh', phone: AMINAH.phone })).toEqual({
    problem: 'taken',
    holder: aminah,
  })
  expect(await tablet.data.pelanggan.edit(budi!.id, { ...BUDI, name: 'Budi Baharu', phone: AMINAH.phone })).toEqual({
    problem: 'taken',
    holder: aminah,
  })

  expect(await listSeenBy(tablet)).toEqual([aminah, budi])
})

test('of two devices saving the same number at the same moment, one saves and the other is told', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()
  // The phone has asked whether the number is free, and the answer is yes, when the tablet takes it.
  const release = phone.connection.holdAnswers()
  const onPhone = phone.data.pelanggan.add({ ...AMINAH, name: 'Dari Telefon' })
  await phone.connection.answerHeld()
  await saved(tablet.data.pelanggan.add({ ...AMINAH, name: 'Dari Tablet' }))
  release()

  expect(await onPhone).toMatchObject({ problem: 'taken', holder: { name: 'Dari Tablet' } })
  expect(await linesSeenBy(phone)).toEqual(['Dari Tablet +60123456789'])
})

test('two devices racing without any help still save only one', async () => {
  const [phone, tablet] = await Promise.all([openAsPemilik(), openAsPemilik()])

  const results = await Promise.all([phone, tablet].map((app) => app.data.pelanggan.add(AMINAH)))

  expect(results.map(({ problem }) => problem).sort()).toEqual([null, 'taken'])
  expect(await linesSeenBy(phone)).toEqual(['Aminah Contoh +60123456789'])
})

test('changing or removing a number lets another Pelanggan use it', async () => {
  const app = await openAsPemilik()
  await saved(app.data.pelanggan.add(AMINAH))
  await saved(app.data.pelanggan.add({ ...BUDI, phone: null }))
  const budi = await idOf(app, { ...BUDI, phone: null })
  const aminah = await idOf(app, AMINAH)

  await saved(app.data.pelanggan.edit(aminah, { ...AMINAH, phone: '+60198765432' }))
  await saved(app.data.pelanggan.edit(budi, { ...BUDI, phone: AMINAH.phone }))
  expect(await linesSeenBy(app)).toEqual(['Aminah Contoh +60198765432', 'Budi Contoh +60123456789'])

  await saved(app.data.pelanggan.edit(budi, { ...BUDI, phone: null }))
  await saved(app.data.pelanggan.edit(aminah, AMINAH))
  expect(await linesSeenBy(app)).toEqual(['Aminah Contoh +60123456789', 'Budi Contoh'])
})

test('Undur takes away an added Pelanggan and frees the number', async () => {
  const app = await openAsPemilik()
  const undo = await saved(app.data.pelanggan.add(AMINAH))

  expect(await undo()).toBeNull()

  expect(await linesSeenBy(app)).toEqual([])
  await saved(app.data.pelanggan.add({ ...BUDI, phone: AMINAH.phone }))
})

test('Undur of an edit gives back the old number and frees the new one', async () => {
  const app = await openAsPemilik()
  await saved(app.data.pelanggan.add(AMINAH))
  const id = await idOf(app, AMINAH)
  const undo = await saved(app.data.pelanggan.edit(id, { ...AMINAH, name: 'Aminah Baharu', phone: '+60198765432' }))

  expect(await undo()).toBeNull()

  expect(await linesSeenBy(app)).toEqual(['Aminah Contoh +60123456789'])
  expect(await app.data.pelanggan.add({ ...BUDI, phone: AMINAH.phone })).toMatchObject({ problem: 'taken', holder: { id } })
  await saved(app.data.pelanggan.add({ ...BUDI, phone: '+60198765432' }))
})

test('Undur refuses when another device has changed the Pelanggan since', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()
  const undoAdd = await saved(phone.data.pelanggan.add(AMINAH))
  const id = await idOf(phone, AMINAH)
  await saved(tablet.data.pelanggan.edit(id, { ...AMINAH, notes: 'Dari tablet' }))
  expect(await undoAdd()).toBe('changed')

  const undoEdit = await saved(phone.data.pelanggan.edit(id, { ...AMINAH, phone: '+60198765432' }))
  await saved(tablet.data.pelanggan.edit(id, { ...AMINAH, phone: null }))
  expect(await undoEdit()).toBe('changed')

  expect(await linesSeenBy(phone)).toEqual(['Aminah Contoh'])
})

test('Undur refuses when the old number now belongs to someone else', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()
  await saved(phone.data.pelanggan.add(AMINAH))
  const undo = await saved(phone.data.pelanggan.edit(await idOf(phone, AMINAH), { ...AMINAH, phone: null }))
  await saved(tablet.data.pelanggan.add({ ...BUDI, phone: AMINAH.phone }))

  expect(await undo()).toBe('taken')

  expect(await linesSeenBy(phone)).toEqual(['Aminah Contoh', 'Budi Contoh +60123456789'])
})

test('an edit of a Pelanggan that Undur on another device took away says so', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()
  const undo = await saved(phone.data.pelanggan.add(AMINAH))
  const id = await idOf(tablet, AMINAH)
  await undo()

  expect(await tablet.data.pelanggan.edit(id, AMINAH)).toEqual({ problem: 'missing' })
  expect(await linesSeenBy(tablet)).toEqual([])
})

/** The names on this device's list, without asking the database. */
const namesKnownBy = (app: App) => app.data.pelanggan.list()?.map(({ name }) => name)

test('opening the list again does not read it again, but asking for changes does', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()
  await saved(phone.data.pelanggan.add(AMINAH))
  expect(namesKnownBy(tablet)).toBeUndefined()
  // Two screens can ask at once.
  expect(await Promise.all([tablet.data.pelanggan.load(), tablet.data.pelanggan.load()])).toEqual([null, null])
  await saved(phone.data.pelanggan.add(BUDI))

  // Without a connection, only a list that is not read again can load.
  await tablet.connection.cut()
  expect(await tablet.data.pelanggan.load()).toBeNull()
  expect(namesKnownBy(tablet)).toEqual(['Aminah Contoh'])
  expect(await tablet.data.pelanggan.reload()).toBe('offline')
  expect(namesKnownBy(tablet)).toEqual(['Aminah Contoh'])

  await tablet.connection.restore()
  await vi.waitFor(async () => expect(await tablet.data.pelanggan.reload()).toBeNull(), 10_000)
  expect(namesKnownBy(tablet)).toEqual(['Aminah Contoh', 'Budi Contoh'])
})

test('a list that failed to load again is read once when several things ask for it', async () => {
  const app = await openAsPemilik()
  await saved(app.data.pelanggan.add(AMINAH))
  const id = await idOf(app, AMINAH)
  await app.connection.cut()
  expect(await app.data.pelanggan.reload()).toBe('offline')
  await app.connection.restore()
  await vi.waitFor(async () => expect(await app.data.pelanggan.open(id)).toBeNull(), 10_000)
  await saved((await openAsPemilik()).data.pelanggan.add(BUDI))
  let told = 0
  app.data.pelanggan.subscribe(() => told++)

  // The app is opened again at the same moment as the internet comes back.
  expect(await Promise.all([app.data.pelanggan.load(), app.data.pelanggan.load()])).toEqual([null, null])

  expect(namesKnownBy(app)).toEqual(['Aminah Contoh', 'Budi Contoh'])
  expect(told).toBe(1)
})

test('changes made on this device show straight away, and so does their Undur', async () => {
  const app = await openAsPemilik()
  await app.data.pelanggan.load()
  let told = 0
  app.data.pelanggan.subscribe(() => told++)

  const undoAdd = await saved(app.data.pelanggan.add(AMINAH))
  expect(namesKnownBy(app)).toEqual(['Aminah Contoh'])
  await undoAdd()
  expect(namesKnownBy(app)).toEqual([])

  await saved(app.data.pelanggan.add(AMINAH))
  const [{ id }] = app.data.pelanggan.list() as [Pelanggan]
  const undoEdit = await saved(app.data.pelanggan.edit(id, BUDI))
  expect(namesKnownBy(app)).toEqual(['Budi Contoh'])
  await undoEdit()
  expect(namesKnownBy(app)).toEqual(['Aminah Contoh'])
  expect(told).toBe(5)
})

test('opening one Pelanggan reads the newest details, without needing the list', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()
  const undo = await saved(phone.data.pelanggan.add(AMINAH))
  const id = await idOf(phone, AMINAH)

  expect(tablet.data.pelanggan.get(id)).toBeUndefined()
  expect(await tablet.data.pelanggan.open(id)).toBeNull()
  expect(tablet.data.pelanggan.get(id)).toEqual({ id, ...AMINAH })
  expect(namesKnownBy(tablet)).toBeUndefined()

  await undo()
  expect(await tablet.data.pelanggan.open(id)).toBeNull()
  expect(tablet.data.pelanggan.get(id)).toBeNull()
  await tablet.connection.cut()
  expect(await tablet.data.pelanggan.open(id)).toBe('offline')
})

test('a change refused because the record is different on another device shows that record', async () => {
  const phone = await openAsPemilik()
  const tablet = await openAsPemilik()
  const undo = await saved(phone.data.pelanggan.add(AMINAH))
  const id = await idOf(phone, AMINAH)
  await saved(tablet.data.pelanggan.edit(id, { ...AMINAH, name: 'Aminah Baharu' }))

  expect(await undo()).toBe('changed')

  await vi.waitFor(() => expect(namesKnownBy(phone)).toEqual(['Aminah Baharu']))
})

test('nothing about any Pelanggan stays in the app after Log Keluar', async () => {
  const app = await openAsPemilik()
  await saved(app.data.pelanggan.add(AMINAH))
  const id = await idOf(app, AMINAH)

  await app.data.signOut()
  await app.waitForAccess('signed-out')

  expect(app.data.pelanggan.list()).toBeNull()
  expect(app.data.pelanggan.get(id)).toBeUndefined()
})

test('without internet nothing is saved, then or later, and trying again works', async () => {
  const app = await openAsPemilik()
  const undo = await saved(app.data.pelanggan.add(AMINAH))
  const id = await idOf(app, AMINAH)
  await app.connection.cut()

  expect(await app.data.pelanggan.add(BUDI)).toEqual({ problem: 'offline' })
  expect(await app.data.pelanggan.edit(id, BUDI)).toEqual({ problem: 'offline' })
  expect(await undo()).toBe('offline')
  expect(namesKnownBy(app)).toEqual(['Aminah Contoh'])

  await app.connection.restore()
  await vi.waitFor(async () => expect(await linesSeenBy(app)).toEqual(['Aminah Contoh +60123456789']), 10_000)
  expect(await undo()).toBeNull()
  await saved(app.data.pelanggan.add(BUDI))
  expect(await linesSeenBy(app)).toEqual(['Budi Contoh +60312345678'])
})

const REFUSED = { code: 'permission-denied' }
const NUMBER = '+60123456789'
/** A number record that nobody uses any more, so only the allowed list keeps it from being deleted. */
const FREED = '+60111111111'
const RECORD = { nama: 'Aminah', telefon: null, alamat: null, catatan: null, tinjauan: null, kaliSebelum: 0, versi: 1 }

async function expectClosed(app: Awaited<ReturnType<typeof openApp>>, id: string) {
  const { db } = app
  await expect(getDoc(doc(db, 'pelanggan', id))).rejects.toMatchObject(REFUSED)
  await expect(getDocs(collection(db, 'pelanggan'))).rejects.toMatchObject(REFUSED)
  await expect(getDoc(doc(db, 'nomborTelefon', NUMBER))).rejects.toMatchObject(REFUSED)
  await expect(getDocs(collection(db, 'nomborTelefon'))).rejects.toMatchObject(REFUSED)
  await expect(setDoc(doc(db, 'pelanggan/baharu'), RECORD)).rejects.toMatchObject(REFUSED)
  await expect(setDoc(doc(db, 'pelanggan', id), { ...RECORD, telefon: NUMBER, versi: 2 })).rejects.toMatchObject(REFUSED)
  await expect(setDoc(doc(db, 'nomborTelefon/+60198765432'), { pelanggan: id, versi: 1 })).rejects.toMatchObject(REFUSED)
  await expect(deleteDoc(doc(db, 'nomborTelefon', FREED))).rejects.toMatchObject(REFUSED)
  const removal = writeBatch(db).delete(doc(db, 'pelanggan', id)).delete(doc(db, 'nomborTelefon', NUMBER))
  await expect(removal.commit()).rejects.toMatchObject(REFUSED)
  expect(await app.data.pelanggan.load()).toBe('failed')
  expect(await app.data.pelanggan.open(id)).toBe('failed')
  expect(await app.data.pelanggan.add(BUDI)).toEqual({ problem: 'failed' })
}

test('every Pelanggan is closed when signed out and to an account that is not allowed', async () => {
  const pemilik = await openAsPemilik()
  await saved(pemilik.data.pelanggan.add(AMINAH))
  const id = await idOf(pemilik, AMINAH)
  await adminDb.doc(`nomborTelefon/${FREED}`).set({ pelanggan: 'tiada', versi: 1 })

  const signedOut = await openApp()
  await signedOut.waitForAccess('signed-out')
  await expectClosed(signedOut, id)

  const stranger = await openApp()
  await stranger.googleSignIn(STRANGER)
  await stranger.waitForAccess('refused')
  await expectClosed(stranger, id)

  expect(await linesSeenBy(pemilik)).toEqual(['Aminah Contoh +60123456789'])
  await deleteDoc(doc(pemilik.db, 'nomborTelefon', FREED))
})

test('a refused load tells the open app that access was lost', async () => {
  const app = await openAsPemilik()
  await seed([])

  expect(await app.data.pelanggan.load()).toBe('failed')

  expect(app.data.access()).toEqual({ status: 'refused', email: PEMILIK, lost: true })
})

const WITHOUT_EARLIER_VISITS = { nama: 'Aminah', telefon: null, alamat: null, catatan: null, tinjauan: null, versi: 1 }

test.each([
  ['neither name nor number', { ...RECORD, nama: null }],
  ['an empty name', { ...RECORD, nama: '' }],
  ['a name of only spaces', { ...RECORD, nama: '  ' }],
  ['a name over 100 characters', { ...RECORD, nama: 'x'.repeat(101) }],
  ['a name that is not text', { ...RECORD, nama: 5 }],
  ['an address over 300 characters', { ...RECORD, alamat: 'x'.repeat(301) }],
  ['a Catatan over 1,000 characters', { ...RECORD, catatan: 'x'.repeat(1001) }],
  ['an unknown Tinjauan', { ...RECORD, tinjauan: 'Radio' }],
  ['negative earlier visits', { ...RECORD, kaliSebelum: -1 }],
  ['a fraction of an earlier visit', { ...RECORD, kaliSebelum: 1.5 }],
  ['earlier visits over 9,999', { ...RECORD, kaliSebelum: 10_000 }],
  ['earlier visits saved as text', { ...RECORD, kaliSebelum: '3' }],
  ['a missing field', WITHOUT_EARLIER_VISITS],
  ['an unknown field', { ...RECORD, jantina: 'Contoh' }],
])('a record with %s is refused, new or changed', async (_name, record) => {
  const app = await openAsPemilik()
  await setDoc(doc(app.db, 'pelanggan/sedia-ada'), RECORD)

  await expect(setDoc(doc(app.db, 'pelanggan/baharu'), record)).rejects.toMatchObject(REFUSED)
  await expect(setDoc(doc(app.db, 'pelanggan/sedia-ada'), { ...record, versi: 2 })).rejects.toMatchObject(REFUSED)
  await setDoc(doc(app.db, 'pelanggan/sedia-ada'), { ...RECORD, versi: 2 })
})

test('a change that does not move the version on is refused, because Undur would miss it', async () => {
  const app = await openAsPemilik()
  const record = doc(app.db, 'pelanggan/sedia-ada')
  await setDoc(record, RECORD)

  await expect(setDoc(record, { ...RECORD, nama: 'Budi' })).rejects.toMatchObject(REFUSED)
})

/** Saves a Pelanggan and a number record together, the way the app does, without its checks. */
function saveBoth(app: App, id: string, number: string, holder: string = id) {
  return writeBatch(app.db)
    .set(doc(app.db, 'pelanggan', id), { ...RECORD, telefon: number })
    .set(doc(app.db, 'nomborTelefon', number), { pelanggan: holder, versi: 1 })
    .commit()
}

test('a number and its Pelanggan are only accepted together and in agreement', async () => {
  const app = await openAsPemilik()
  const pelanggan = doc(app.db, 'pelanggan/a')
  const number = doc(app.db, 'nomborTelefon', NUMBER)
  await expect(setDoc(pelanggan, { ...RECORD, telefon: NUMBER })).rejects.toMatchObject(REFUSED)
  await expect(setDoc(number, { pelanggan: 'a', versi: 1 })).rejects.toMatchObject(REFUSED)
  await expect(saveBoth(app, 'a', NUMBER, 'b')).rejects.toMatchObject(REFUSED)
  await expect(saveBoth(app, 'a', '0123456789')).rejects.toMatchObject(REFUSED)
  await saveBoth(app, 'a', NUMBER)

  // Taking the number, or leaving either record behind.
  await expect(saveBoth(app, 'b', NUMBER)).rejects.toMatchObject(REFUSED)
  await expect(deleteDoc(number)).rejects.toMatchObject(REFUSED)
  await expect(setDoc(pelanggan, { ...RECORD, versi: 2 })).rejects.toMatchObject(REFUSED)
  await expect(deleteDoc(pelanggan)).rejects.toMatchObject(REFUSED)

  await writeBatch(app.db).delete(pelanggan).delete(number).commit()
  await saveBoth(app, 'b', NUMBER)
})

test.each([
  ['an unknown field', { pelanggan: 'a', versi: 1, nama: 'Aminah' }],
  ['no version', { pelanggan: 'a' }],
  ['a version of zero', { pelanggan: 'a', versi: 0 }],
  ['no Pelanggan', { versi: 1 }],
])('a number record with %s is refused', async (_name, record) => {
  const app = await openAsPemilik()
  const save = (number: object) =>
    writeBatch(app.db)
      .set(doc(app.db, 'pelanggan/a'), { ...RECORD, telefon: NUMBER })
      .set(doc(app.db, 'nomborTelefon', NUMBER), number)
      .commit()

  await expect(save(record)).rejects.toMatchObject(REFUSED)
  await save({ pelanggan: 'a', versi: 1 })
})

test('a Pelanggan who has been changed since they were added cannot be deleted', async () => {
  const app = await openAsPemilik()
  const record = doc(app.db, 'pelanggan/sedia-ada')
  await setDoc(record, RECORD)
  await setDoc(record, { ...RECORD, nama: 'Budi', versi: 2 })

  await expect(deleteDoc(record)).rejects.toMatchObject(REFUSED)
})
