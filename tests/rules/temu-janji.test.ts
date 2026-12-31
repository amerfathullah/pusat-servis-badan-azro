import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch, type DocumentData } from 'firebase/firestore'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Servis } from '../../src/data/servis.ts'
import { byDay, MOST_SERVIS } from '../../src/data/temu-janji.ts'
import {
  addPelanggan,
  addServis,
  AMINAH,
  BEDAK,
  BEKAM,
  book,
  BUDI,
  DETAILS,
  edit,
  linesSeenBy,
  listSeenBy,
  NOBODY,
  onlyOne,
  open,
  pelangganSeenBy,
  saved,
  servisNames,
} from './temu-janji-helpers.ts'
import { adminDb, openApp, openAsPemilik, PEMILIK, seed, setDeviceZone, STRANGER } from './harness.ts'

beforeEach(() => seed())

test('a Temu Janji is seen on another device with everything that was entered', async () => {
  const phone = await open()
  const tablet = await open()
  const { id } = await addPelanggan(phone, AMINAH)

  await book(phone, { pelanggan: id, jumlah: 4500 })

  expect(await listSeenBy(tablet)).toEqual([
    {
      id: expect.any(String),
      date: '2026-12-15',
      time: '14:30',
      bilangan: 1,
      pelanggan: id,
      servis: [{ id: 'bekam', name: 'Bekam', price: 5000, minutes: 60 }],
      pakejPenuh: null,
      jumlah: 4500,
      outcome: null,
    },
  ])
  // Who it is for is known too, without opening the list of Pelanggan.
  expect(tablet.data.pelanggan.get(id)).toMatchObject({ name: 'Aminah Contoh' })
})

test('Bilangan follows the month of the date, not the day of entry, and starts at 1 each month', async () => {
  const app = await open()

  await book(app, { date: '2026-12-20' })
  await book(app, { date: '2027-01-02' })
  await book(app, { date: '2026-12-16' })
  await book(app, { date: '2027-01-01' })
  await book(app, { date: '2027-12-16' })

  expect(await linesSeenBy(app)).toEqual([
    '2026-12-16 14:30 #2',
    '2026-12-20 14:30 #1',
    '2027-01-01 14:30 #2',
    '2027-01-02 14:30 #1',
    '2027-12-16 14:30 #1',
  ])
})

test('two devices saving at the same moment get different Bilangan', async () => {
  const [phone, tablet] = await Promise.all([open(), open()])

  await Promise.all([book(phone), book(tablet)])

  expect((await listSeenBy(phone)).map(({ bilangan }) => bilangan)).toEqual([1, 2])
})

test('several copies of the app saving at the same moment all save', async () => {
  const copies = await Promise.all(Array.from({ length: 4 }, () => open()))
  await copies[0]!.data.servis.load()

  const results = await Promise.all(copies.map(({ data }) => data.temuJanji.add(DETAILS)))

  expect(results.map(({ problem }) => problem)).toEqual(Array(4).fill(null))
  expect((await listSeenBy(copies[0]!)).map(({ bilangan }) => bilangan)).toEqual([1, 2, 3, 4])
})

test('a device that was about to give out a number another device just took gives the next one', async () => {
  const phone = await open()
  const tablet = await open()
  const release = phone.connection.holdAnswers()
  const onPhone = book(phone, { time: '10:00' })
  await phone.connection.answerHeld()
  await book(tablet, { time: '11:00' })
  release()
  await onPhone

  expect(await linesSeenBy(phone)).toEqual(['2026-12-15 10:00 #2', '2026-12-15 11:00 #1'])
})

test('trying again after a save whose answer was lost does not save twice', async () => {
  const app = await open()
  const id = app.data.temuJanji.newId()
  await saved(app.data.temuJanji.add({ ...DETAILS, pelanggan: AMINAH }, id))

  // The number is in use by now too, but by the Pelanggan of this same Temu Janji.
  expect(await app.data.temuJanji.add({ ...DETAILS, pelanggan: AMINAH }, id)).toEqual({ problem: 'saved-before' })

  expect(await linesSeenBy(app)).toEqual(['2026-12-15 14:30 #1'])
  expect(await pelangganSeenBy(app)).toHaveLength(1)
})

test('Undur takes a Temu Janji away, and its Bilangan is not given again', async () => {
  const app = await open()
  await book(app)
  const undo = await book(app, { time: '16:00' })

  expect(await undo()).toBeNull()

  expect(await linesSeenBy(app)).toEqual(['2026-12-15 14:30 #1'])
  await book(app, { time: '17:00' })
  expect(await linesSeenBy(app)).toEqual(['2026-12-15 14:30 #1', '2026-12-15 17:00 #3'])
})

test('a later Temu Janji in the same month and for the same Pelanggan does not stop Undur', async () => {
  const phone = await open()
  const tablet = await open()
  const { id } = await addPelanggan(phone, AMINAH)
  const undo = await book(phone, { pelanggan: id })
  await book(tablet, { pelanggan: id, time: '16:00' })

  expect(await undo()).toBeNull()

  expect(await linesSeenBy(phone)).toEqual(['2026-12-15 16:00 #2'])
})

test('Undur refuses when the Temu Janji has changed since', async () => {
  const app = await open()
  const undo = await book(app)
  const { id } = await onlyOne(app)
  await saved(edit(await open(), id, { time: '15:00' }))

  expect(await undo()).toBe('changed')

  expect(await linesSeenBy(app)).toEqual(['2026-12-15 15:00 #1'])
})

test('today and Bilangan follow midnight in Malaysia at the end of a month, with the device in another time zone', async () => {
  setDeviceZone('America/Los_Angeles')
  let now = new Date('2026-12-31T15:59:00Z')
  const app = await openAsPemilik({ clock: () => now })
  await book(app, { ...app.data.now() })
  expect(await linesSeenBy(app)).toEqual(['2026-12-31 23:59 #1'])
  const shown = () => {
    const { today, upcoming } = byDay(app.data.temuJanji.list()!, app.data.now())
    return [today, upcoming].map((list) => list.map(({ date, time, bilangan }) => `${date} ${time} #${bilangan}`))
  }

  await book(app, { date: '2027-01-01', time: '00:00' })
  expect(shown()).toEqual([['2026-12-31 23:59 #1'], ['2027-01-01 00:00 #1']])

  // Without loading again, as when the app stays open.
  now = new Date('2026-12-31T16:00:00Z')
  expect(shown()).toEqual([['2027-01-01 00:00 #1'], []])
  await book(app, { ...app.data.now() })
  expect(await linesSeenBy(app)).toEqual(['2027-01-01 00:00 #1', '2027-01-01 00:00 #2'])
})

test.each([
  ['a name', BUDI],
  ['a phone number', { ...NOBODY, phone: '+60123456789' }],
])('someone new with only %s is saved together with the Temu Janji', async (_what, details) => {
  const app = await open()

  await book(app, { pelanggan: details })

  const [pelanggan] = await pelangganSeenBy(await open())
  expect(pelanggan).toMatchObject(details)
  expect(await listSeenBy(app)).toMatchObject([{ pelanggan: pelanggan!.id }])
})

test('a number that is already in use saves nothing and says who has it, who can then be used', async () => {
  const app = await open()
  const { id } = await addPelanggan(app, AMINAH)

  const result = await app.data.temuJanji.add({ ...DETAILS, pelanggan: { ...BUDI, phone: AMINAH.phone } })

  expect(result).toEqual({ problem: 'taken', holder: { id, ...AMINAH } })
  expect(await listSeenBy(app)).toEqual([])
  expect(await pelangganSeenBy(app)).toHaveLength(1)
  await book(app, { pelanggan: id })
  // The refused one did not use up a Bilangan.
  expect(await listSeenBy(app)).toMatchObject([{ pelanggan: id, bilangan: 1 }])
})

test('a refused save leaves neither the Temu Janji nor the new Pelanggan behind', async () => {
  const app = await open()

  expect(await app.data.temuJanji.add({ ...DETAILS, pelanggan: AMINAH, jumlah: -1 })).toEqual({ problem: 'failed' })

  expect(await listSeenBy(app)).toEqual([])
  expect(await pelangganSeenBy(app)).toEqual([])
  await saved(app.data.pelanggan.add(AMINAH))
})

test('without internet neither is saved, then or later, and trying again works', async () => {
  const app = await open()
  await app.data.servis.load()
  await app.connection.cut()
  const details = { ...DETAILS, pelanggan: AMINAH }

  expect(await app.data.temuJanji.add(details)).toEqual({ problem: 'offline' })
  expect(await app.data.temuJanji.load()).toBe('offline')
  expect(app.data.temuJanji.list()).toBeNull()

  await app.connection.restore()
  await vi.waitFor(async () => expect(await listSeenBy(app)).toEqual([]), 10_000)
  expect(await pelangganSeenBy(app)).toEqual([])
  await book(app, details)
  expect(await linesSeenBy(app)).toEqual(['2026-12-15 14:30 #1'])
})

test('Undur also takes away the Pelanggan who was added with the Temu Janji, and frees the number', async () => {
  const app = await open()
  const undo = await book(app, { pelanggan: AMINAH })

  expect(await undo()).toBeNull()

  expect(await listSeenBy(app)).toEqual([])
  expect(await pelangganSeenBy(app)).toEqual([])
  await saved(app.data.pelanggan.add({ ...BUDI, phone: AMINAH.phone }))
})

test('Undur keeps both when the Pelanggan added with the Temu Janji has changed since', async () => {
  const phone = await open()
  const tablet = await open()
  const undo = await book(phone, { pelanggan: AMINAH })
  const [aminah] = await pelangganSeenBy(tablet)
  await saved(tablet.data.pelanggan.edit(aminah!.id, { ...AMINAH, notes: 'Dari tablet' }))

  expect(await undo()).toBe('changed')

  expect(await listSeenBy(phone)).toHaveLength(1)
  expect(await pelangganSeenBy(phone)).toMatchObject([{ notes: 'Dari tablet' }])
})

test('Undur keeps both while another Temu Janji uses the Pelanggan who was added, but not after it is undone', async () => {
  const phone = await open()
  const tablet = await open()
  const undo = await book(phone, { pelanggan: AMINAH })
  const [aminah] = await pelangganSeenBy(tablet)
  const undoOther = await book(tablet, { pelanggan: aminah!.id, time: '16:00' })

  expect(await undo()).toBe('pelanggan-used')
  expect(await listSeenBy(phone)).toHaveLength(2)

  expect(await undoOther()).toBeNull()
  expect(await undo()).toBeNull()
  expect(await listSeenBy(phone)).toEqual([])
  expect(await pelangganSeenBy(phone)).toEqual([])
})

test('Undur of an added Pelanggan refuses once a Temu Janji uses them, but not after it is undone', async () => {
  const phone = await open()
  const tablet = await open()
  const { id, undo } = await addPelanggan(phone, AMINAH)
  const undoTemuJanji = await book(tablet, { pelanggan: id })

  expect(await undo()).toBe('pelanggan-used')
  expect(await pelangganSeenBy(phone)).toHaveLength(1)

  expect(await undoTemuJanji()).toBeNull()
  expect(await undo()).toBeNull()
  expect(await pelangganSeenBy(phone)).toEqual([])
})

test('a Temu Janji for a Pelanggan who is taken away at the same moment saves nothing and says so', async () => {
  const phone = await open()
  const tablet = await open()
  await phone.data.servis.load()
  const { id, undo } = await addPelanggan(tablet, AMINAH)
  const release = phone.connection.holdAnswers()
  const onPhone = phone.data.temuJanji.add({ ...DETAILS, pelanggan: id })
  await phone.connection.answerHeld()
  expect(await undo()).toBeNull()
  release()

  expect(await onPhone).toEqual({ problem: 'pelanggan-gone' })
  expect(await listSeenBy(phone)).toEqual([])
})

test('a used Servis cannot be deleted, by Padam or by Undur, even once the Temu Janji is undone', async () => {
  const app = await open()
  const { servis, undo } = await addServis(app)
  const undoTemuJanji = await book(app, { servis: [BEKAM, servis] })

  expect(await app.data.servis.remove(servis.id)).toEqual({ problem: 'servis-used' })
  expect(await undo()).toBe('servis-used')
  expect(await undoTemuJanji()).toBeNull()
  expect(await app.data.servis.remove(servis.id)).toEqual({ problem: 'servis-used' })

  expect(await servisNames(app)).toContain('Bedak Sejuk')
  // Hiding it is what the message suggests, and it can still be used again.
  await saved(app.data.servis.hide(servis.id))
  await book(app, { servis: [servis] })
})

test('a Servis booked on one device while another deletes it is kept', async () => {
  const phone = await open()
  const tablet = await open()
  const { servis } = await addServis(phone)
  const release = phone.connection.holdAnswers()
  const removal = phone.data.servis.remove(servis.id)
  await phone.connection.answerHeld()
  await book(tablet, { servis: [servis] })
  release()

  expect(await removal).toEqual({ problem: 'servis-used' })
  expect(await servisNames(phone)).toContain('Bedak Sejuk')
})

test('a Temu Janji for a Servis that another device deletes at the same moment saves nothing and says so', async () => {
  const phone = await open()
  const tablet = await open()
  const { servis } = await addServis(tablet)
  const release = phone.connection.holdAnswers()
  const onPhone = phone.data.temuJanji.add({ ...DETAILS, servis: [BEKAM, servis] })
  await phone.connection.answerHeld()
  await saved(tablet.data.servis.remove(servis.id))
  release()

  expect(await onPhone).toEqual({ problem: 'servis-gone' })
  expect(await listSeenBy(phone)).toEqual([])
  expect(await pelangganSeenBy(phone)).toEqual([])
})

test('a saved Temu Janji keeps its Jumlah and its Servis as they were when the list changes', async () => {
  const app = await open()
  const { servis } = await addServis(app)
  const pakejPenuh: Servis = { id: 'pakej-penuh', name: 'Pakej Penuh', price: 15000, minutes: 180, hidden: false, canDelete: false }
  await book(app, { servis: [BEKAM, servis], pakejPenuh, jumlah: 18050 })
  const [before] = await listSeenBy(app)
  expect(before).toMatchObject({
    servis: [{ name: 'Bekam', price: 5000, minutes: 60 }, { name: 'Bedak Sejuk', price: 3050, minutes: 30 }],
    pakejPenuh: { name: 'Pakej Penuh', price: 15000, minutes: 180 },
    jumlah: 18050,
  })

  for (const id of ['bekam', servis.id, 'pakej-penuh']) {
    await saved(app.data.servis.edit(id, { name: 'Nama Baharu', price: 9900, minutes: 15 }))
    await saved(app.data.servis.hide(id))
  }

  expect(await listSeenBy(await open())).toEqual([before])
})

test('earlier days with an outcome are not read from the database, and an earlier Temu Janji can still be added', async () => {
  const app = await open()
  await adminDb.doc('temuJanji/semalam').set({ ...RECORD, tarikh: '2026-12-14', hasil: 'selesai', servis: [{ ...COPY, nama: 'Servis Semalam' }] })
  await adminDb.doc('temuJanji/hari-ini').set({ ...RECORD, bilangan: 2, servis: [{ ...COPY, nama: 'Servis Hari Ini' }] })
  const answers = app.connection.recordAnswers()

  expect(await linesSeenBy(app)).toEqual(['2026-12-15 14:30 #2'])
  expect(answers()).toContain('Servis Hari Ini')
  expect(answers()).not.toContain('Servis Semalam')

  await book(app, { date: '2026-11-30' })
  expect(byDay(app.data.temuJanji.list()!, app.data.now())).toMatchObject({ today: [{ bilangan: 2 }], upcoming: [] })
  expect(app.data.temuJanji.list()).toMatchObject([{ date: '2026-11-30', bilangan: 1 }, { bilangan: 2 }])
})

test('a new Temu Janji and its Undur show straight away, with who it is for', async () => {
  const phone = await open()
  const tablet = await open()
  const { id } = await addPelanggan(tablet, AMINAH)
  await listSeenBy(phone)

  const undo = await book(phone, { pelanggan: id })
  expect(phone.data.temuJanji.list()).toMatchObject([{ bilangan: 1, pelanggan: id }])
  expect(phone.data.pelanggan.get(id)).toMatchObject({ name: 'Aminah Contoh' })

  await undo()
  expect(phone.data.temuJanji.list()).toEqual([])
})

test('nothing about any Temu Janji stays in the app after Log Keluar', async () => {
  const app = await open()
  await book(app)
  expect(await listSeenBy(app)).toHaveLength(1)

  await app.data.signOut()
  await app.waitForAccess('signed-out')

  expect(app.data.temuJanji.list()).toBeNull()
})

test('the most that can be booked at once, for someone new, is accepted and can be undone', async () => {
  const app = await open()
  await app.data.servis.load()
  for (let n = 0; n < 6; n++) await saved(app.data.servis.add({ ...BEDAK, name: `Servis Contoh ${n}` }))
  const list = await app.data.servis.load()
  if (list.problem) throw new Error('the list did not load')
  const pakejPenuh = list.servis.find(({ id }) => id === 'pakej-penuh')!
  const servis = list.servis.filter((entry) => entry !== pakejPenuh)
  expect(servis).toHaveLength(MOST_SERVIS)

  const undo = await book(app, { servis, pakejPenuh, pelanggan: AMINAH })

  expect((await listSeenBy(app))[0]!.servis).toHaveLength(MOST_SERVIS)
  expect(await undo()).toBeNull()
})

const REFUSED = { code: 'permission-denied' }
const COPY = { id: 'bekam', nama: 'Bekam', harga: 5000, tempoh: 60 }
const RECORD = {
  tarikh: '2026-12-15',
  masa: '14:30',
  bilangan: 1,
  pelanggan: 'aminah',
  servis: [COPY],
  pakejPenuh: null as DocumentData | null,
  jumlah: 5000,
  hasil: null as string | null,
  versi: 1,
}
const PERSON = { nama: 'Aminah', telefon: null, alamat: null, catatan: null, tinjauan: null, kaliSebelum: 0, versi: 1 }

/** Saves a Temu Janji and what goes with it the way the app does, without its checks. Null leaves one out. */
function saveAll(
  app: Awaited<ReturnType<typeof openApp>>,
  record: DocumentData,
  { counter = { terakhir: 1, versi: 1 }, count = { temuJanji: 1, versi: 1 }, month = /^\d{4}-\d\d/.exec(record.tarikh)?.[0] ?? '2026-12' }: {
    counter?: DocumentData | null
    count?: DocumentData | null
    month?: string
  } = {},
) {
  const batch = writeBatch(app.db).set(doc(app.db, 'temuJanji/baharu'), record)
  if (counter) batch.set(doc(app.db, 'bilanganBulan', month), counter)
  if (count) batch.set(doc(app.db, 'kiraanPelanggan/aminah'), count)
  return batch.commit()
}

async function expectClosed(app: Awaited<ReturnType<typeof openApp>>) {
  const { db } = app
  await expect(getDocs(collection(db, 'temuJanji'))).rejects.toMatchObject(REFUSED)
  for (const path of ['temuJanji/ada', 'bilanganBulan/2026-11', 'kiraanPelanggan/budi', 'servisDigunakan/ada']) {
    await expect(getDoc(doc(db, path))).rejects.toMatchObject(REFUSED)
    await expect(deleteDoc(doc(db, path))).rejects.toMatchObject(REFUSED)
  }
  await expect(saveAll(app, RECORD)).rejects.toMatchObject(REFUSED)
  await expect(setDoc(doc(db, 'bilanganBulan/2026-11'), { terakhir: 2, versi: 2 })).rejects.toMatchObject(REFUSED)
  await expect(setDoc(doc(db, 'bilanganBulan/2026-12'), { terakhir: 1, versi: 1 })).rejects.toMatchObject(REFUSED)
  await expect(setDoc(doc(db, 'kiraanPelanggan/budi'), { temuJanji: 2, versi: 2 })).rejects.toMatchObject(REFUSED)
  await expect(setDoc(doc(db, 'kiraanPelanggan/aminah'), { temuJanji: 1, versi: 1 })).rejects.toMatchObject(REFUSED)
  await expect(setDoc(doc(db, 'servisDigunakan/baharu'), { versi: 1 })).rejects.toMatchObject(REFUSED)
  const removal = writeBatch(db).delete(doc(db, 'temuJanji/ada')).delete(doc(db, 'kiraanPelanggan/budi'))
  await expect(removal.commit()).rejects.toMatchObject(REFUSED)
  await expect(updateDoc(doc(db, 'temuJanji/ada'), { masa: '16:00', versi: 2 })).rejects.toMatchObject(REFUSED)
  await expect(updateDoc(doc(db, 'temuJanji/ada'), { hasil: 'selesai', versi: 2 })).rejects.toMatchObject(REFUSED)
  const { load, loadMonth, loadServedTo, open, add, edit, mark, remove } = app.data.temuJanji
  expect(await load()).toBe('failed')
  expect(await loadMonth('2026-12')).toBe('failed')
  expect(await loadServedTo('budi')).toBe('failed')
  expect(await open('ada')).toBe('failed')
  expect(await add(DETAILS)).toEqual({ problem: 'failed' })
  expect(await edit('ada', DETAILS)).toEqual({ problem: 'failed' })
  const shown = { ...DETAILS, id: 'ada', bilangan: 1, pelanggan: 'budi', outcome: null }
  expect(await mark(shown, 'batal')).toEqual({ problem: 'failed' })
  expect(await remove('ada')).toEqual({ problem: 'failed' })
}

test('every Temu Janji is closed when signed out and to an account that is not allowed', async () => {
  const pemilik = await open()
  await adminDb.doc('pelanggan/aminah').set(PERSON)
  await adminDb.doc('pelanggan/budi').set({ ...PERSON, nama: 'Budi' })
  await adminDb.doc('temuJanji/ada').set({ ...RECORD, pelanggan: 'budi' })
  await adminDb.doc('bilanganBulan/2026-11').set({ terakhir: 1, versi: 1 })
  await adminDb.doc('kiraanPelanggan/budi').set({ temuJanji: 1, versi: 1 })
  await adminDb.doc('servisDigunakan/ada').set({ versi: 1 })

  const signedOut = await openApp()
  await signedOut.waitForAccess('signed-out')
  await expectClosed(signedOut)

  const stranger = await openApp()
  await stranger.googleSignIn(STRANGER)
  await stranger.waitForAccess('refused')
  await expectClosed(stranger)

  // The same changes by the Pemilik are accepted, so they were only refused for who asked.
  await saveAll(pemilik, RECORD)
  await updateDoc(doc(pemilik.db, 'temuJanji/ada'), { masa: '16:00', versi: 2 })
  await updateDoc(doc(pemilik.db, 'temuJanji/ada'), { hasil: 'selesai', versi: 3 })
  await saved(pemilik.data.temuJanji.remove('ada'))
})

test('a refused save tells the open app that access was lost', async () => {
  const app = await open()
  await seed([])

  expect(await app.data.temuJanji.add(DETAILS)).toEqual({ problem: 'failed' })

  expect(app.data.access()).toEqual({ status: 'refused', email: PEMILIK, lost: true })
})

const without = (field: keyof typeof RECORD) => Object.fromEntries(Object.entries(RECORD).filter(([key]) => key !== field))

test.each([
  ...(Object.keys(RECORD) as (keyof typeof RECORD)[]).map((field) => [`no ${field}`, without(field)] as const),
  ['a date written another way', { ...RECORD, tarikh: '15/12/2026' }],
  ['a date that does not exist', { ...RECORD, tarikh: '2026-12-32' }],
  ['31 February', { ...RECORD, tarikh: '2026-02-31' }],
  ['31 April', { ...RECORD, tarikh: '2026-04-31' }],
  ['a time written another way', { ...RECORD, masa: '2:30 petang' }],
  ['a time that does not exist', { ...RECORD, masa: '24:00' }],
  ['a Pelanggan who does not exist', { ...RECORD, pelanggan: 'tiada' }],
  ['no Servis chosen', { ...RECORD, servis: [] }],
  ['a Servis that is only a name', { ...RECORD, servis: ['Bekam'] }],
  ['a badly formed second Servis', { ...RECORD, servis: [COPY, { ...COPY, harga: 0 }] }],
  ['a badly formed tenth Servis', { ...RECORD, servis: [...Array(9).fill(COPY), { ...COPY, tempoh: 0 }] }],
  ['eleven Servis', { ...RECORD, servis: Array(11).fill(COPY) }],
  ['a badly formed Pakej Penuh', { ...RECORD, pakejPenuh: { ...COPY, harga: '150' } }],
  ['a negative Jumlah', { ...RECORD, jumlah: -1 }],
  ['a Jumlah with a fraction of a sen', { ...RECORD, jumlah: 50.5 }],
  ['a Jumlah saved as text', { ...RECORD, jumlah: '5000' }],
  ['an unknown field', { ...RECORD, catatan: 'Contoh' }],
  ['an unknown outcome', { ...RECORD, hasil: 'siap' }],
  ['an outcome from the start', { ...RECORD, hasil: 'selesai' }],
] as const)('a Temu Janji with %s is refused', async (_name, record) => {
  const app = await open()
  await adminDb.doc('pelanggan/aminah').set(PERSON)

  await expect(saveAll(app, record)).rejects.toMatchObject(REFUSED)
  await saveAll(app, { ...RECORD, servis: Array(10).fill(COPY), pakejPenuh: COPY, jumlah: 0 })
})

test('a Temu Janji is only accepted with its own number from the counter and its Pelanggan counted', async () => {
  const app = await open()
  await adminDb.doc('pelanggan/aminah').set(PERSON)

  await expect(saveAll(app, RECORD, { counter: null })).rejects.toMatchObject(REFUSED)
  await expect(saveAll(app, RECORD, { month: '2026-11' })).rejects.toMatchObject(REFUSED)
  await expect(saveAll(app, { ...RECORD, bilangan: 2 })).rejects.toMatchObject(REFUSED)
  await expect(saveAll(app, RECORD, { count: null })).rejects.toMatchObject(REFUSED)
  await saveAll(app, RECORD)

  // A second one cannot share the first one's number.
  await adminDb.doc('temuJanji/baharu').delete()
  await expect(saveAll(app, RECORD, { counter: null, count: { temuJanji: 2, versi: 2 } })).rejects.toMatchObject(REFUSED)
})

test('a counter only goes up by one, and is never deleted', async () => {
  const app = await open()
  const counter = doc(app.db, 'bilanganBulan/2026-12')
  await expect(setDoc(counter, { terakhir: 2, versi: 1 })).rejects.toMatchObject(REFUSED)
  await expect(setDoc(counter, { terakhir: 1, versi: 1, nama: 'Contoh' })).rejects.toMatchObject(REFUSED)
  await expect(setDoc(doc(app.db, 'bilanganBulan/disember'), { terakhir: 1, versi: 1 })).rejects.toMatchObject(REFUSED)
  await setDoc(counter, { terakhir: 1, versi: 1 })
  await setDoc(counter, { terakhir: 2, versi: 2 })

  for (const terakhir of [0, 1, 2, 4, 3.5, '3']) {
    await expect(setDoc(counter, { terakhir, versi: 3 })).rejects.toMatchObject(REFUSED)
  }
  await expect(deleteDoc(counter)).rejects.toMatchObject(REFUSED)
})

/** Changes the Temu Janji that `saveAll` saved, the way the app does, without its checks. */
function changeAll(app: Awaited<ReturnType<typeof openApp>>, record: DocumentData, others: Record<string, DocumentData | null> = {}) {
  const batch = writeBatch(app.db).set(doc(app.db, 'temuJanji/baharu'), record)
  for (const [path, data] of Object.entries(others)) {
    if (data) batch.set(doc(app.db, path), data)
    else batch.delete(doc(app.db, path))
  }
  return batch.commit()
}

const CHANGED = { ...RECORD, masa: '16:00', versi: 2 }

test.each([
  // One saved before there were outcomes has no `hasil`, so Undur may leave it out.
  ...(Object.keys(RECORD) as (keyof typeof RECORD)[]).filter((field) => field !== 'hasil').map((field) => {
    return [`no ${field}`, Object.fromEntries(Object.entries(CHANGED).filter(([key]) => key !== field))] as const
  }),
  ['the version it already had', { ...CHANGED, versi: 1 }],
  ['a version that skips one', { ...CHANGED, versi: 3 }],
  ['a date that does not exist', { ...CHANGED, tarikh: '2026-12-32' }],
  ['a time that does not exist', { ...CHANGED, masa: '24:00' }],
  ['no Servis chosen', { ...CHANGED, servis: [] }],
  ['eleven Servis', { ...CHANGED, servis: Array(11).fill(COPY) }],
  ['a badly formed tenth Servis', { ...CHANGED, servis: [...Array(9).fill(COPY), { ...COPY, harga: 0 }] }],
  ['a badly formed Pakej Penuh', { ...CHANGED, pakejPenuh: { ...COPY, harga: '150' } }],
  ['a negative Jumlah', { ...CHANGED, jumlah: -1 }],
  ['an unknown field', { ...CHANGED, catatan: 'Contoh' }],
  ['an unknown outcome', { ...CHANGED, hasil: 'siap' }],
  ['an empty outcome', { ...CHANGED, hasil: '' }],
  ['an outcome in other letters', { ...CHANGED, hasil: 'Selesai' }],
  ['an outcome that is not a word', { ...CHANGED, hasil: true }],
  ['another Bilangan in the same month', { ...CHANGED, bilangan: 2 }],
] as const)('an edit that leaves a Temu Janji with %s is refused', async (_name, record) => {
  const app = await open()
  await adminDb.doc('pelanggan/aminah').set(PERSON)
  await saveAll(app, RECORD)
  await adminDb.doc('bilanganBulan/2026-12').set({ terakhir: 2, versi: 2 })

  await expect(changeAll(app, record)).rejects.toMatchObject(REFUSED)
  await changeAll(app, CHANGED)
})

test('a move is only accepted with a number that the counter of its new month has reached', async () => {
  const app = await open()
  await adminDb.doc('pelanggan/aminah').set(PERSON)
  await saveAll(app, RECORD)
  const moved = { ...RECORD, tarikh: '2027-01-01', versi: 2 }

  await expect(changeAll(app, moved)).rejects.toMatchObject(REFUSED)
  const counter = { 'bilanganBulan/2027-01': { terakhir: 1, versi: 1 } }
  for (const bilangan of [0, 2, '1', 1.5]) {
    await expect(changeAll(app, { ...moved, bilangan }, counter)).rejects.toMatchObject(REFUSED)
  }
  await changeAll(app, moved, counter)
})

test('changing the Pelanggan is only accepted for someone who exists, and with both counts', async () => {
  const app = await open()
  await adminDb.doc('pelanggan/aminah').set(PERSON)
  await adminDb.doc('pelanggan/budi').set({ ...PERSON, nama: 'Budi' })
  await saveAll(app, RECORD)
  const given = { ...RECORD, pelanggan: 'budi', versi: 2 }
  const [less, more] = [{ 'kiraanPelanggan/aminah': null }, { 'kiraanPelanggan/budi': { temuJanji: 1, versi: 1 } }]

  await expect(changeAll(app, given)).rejects.toMatchObject(REFUSED)
  await expect(changeAll(app, given, less)).rejects.toMatchObject(REFUSED)
  await expect(changeAll(app, given, more)).rejects.toMatchObject(REFUSED)
  await expect(changeAll(app, { ...given, pelanggan: 'tiada' }, less)).rejects.toMatchObject(REFUSED)
  // Neither count may change when the Pelanggan does not.
  await expect(changeAll(app, CHANGED, less)).rejects.toMatchObject(REFUSED)
  await expect(changeAll(app, CHANGED, { 'kiraanPelanggan/aminah': { temuJanji: 2, versi: 2 } })).rejects.toMatchObject(REFUSED)
  await changeAll(app, given, { ...less, ...more })
})

test('a Temu Janji is only deleted together with its count, and only comes back with a number already given', async () => {
  const app = await open()
  await adminDb.doc('pelanggan/aminah').set(PERSON)
  await saveAll(app, RECORD)
  await changeAll(app, CHANGED)
  const [record, count] = [doc(app.db, 'temuJanji/baharu'), doc(app.db, 'kiraanPelanggan/aminah')]
  await expect(deleteDoc(record)).rejects.toMatchObject(REFUSED)
  await writeBatch(app.db).delete(record).delete(count).commit()

  const back = { ...CHANGED, versi: 3 }
  const counted = { 'kiraanPelanggan/aminah': { temuJanji: 1, versi: 2 } }
  await expect(changeAll(app, back)).rejects.toMatchObject(REFUSED)
  await expect(changeAll(app, { ...back, bilangan: 2 }, counted)).rejects.toMatchObject(REFUSED)
  await expect(changeAll(app, { ...back, tarikh: '2027-01-01' }, counted)).rejects.toMatchObject(REFUSED)
  await expect(changeAll(app, { ...back, jumlah: -1 }, counted)).rejects.toMatchObject(REFUSED)
  // As a new one it would have to take the next number.
  await expect(changeAll(app, { ...back, versi: 1 }, counted)).rejects.toMatchObject(REFUSED)
  await changeAll(app, back, counted)
})

test('a Pelanggan with a Temu Janji and a Servis that was booked cannot be deleted', async () => {
  const app = await open()
  await adminDb.doc('pelanggan/aminah').set(PERSON)
  await saveAll(app, RECORD)
  await expect(deleteDoc(doc(app.db, 'pelanggan/aminah'))).rejects.toMatchObject(REFUSED)

  const mark = doc(app.db, 'servisDigunakan/tambahan')
  await setDoc(doc(app.db, 'servis/tambahan'), { nama: 'Bedak Sejuk', harga: 3050, tempoh: 30, tersembunyi: false, versi: 1 })
  await expect(setDoc(mark, { versi: 1, nama: 'Contoh' })).rejects.toMatchObject(REFUSED)
  await setDoc(mark, { versi: 1 })
  await expect(deleteDoc(mark)).rejects.toMatchObject(REFUSED)
  await expect(deleteDoc(doc(app.db, 'servis/tambahan'))).rejects.toMatchObject(REFUSED)
})

test('a count of Temu Janji only moves by one, for a Pelanggan who exists', async () => {
  const app = await open()
  await adminDb.doc('pelanggan/aminah').set(PERSON)
  const count = doc(app.db, 'kiraanPelanggan/aminah')
  await expect(setDoc(doc(app.db, 'kiraanPelanggan/tiada'), { temuJanji: 1, versi: 1 })).rejects.toMatchObject(REFUSED)
  await expect(setDoc(count, { temuJanji: 2, versi: 1 })).rejects.toMatchObject(REFUSED)
  await setDoc(count, { temuJanji: 1, versi: 1 })
  await expect(setDoc(count, { temuJanji: 0, versi: 2 })).rejects.toMatchObject(REFUSED)
  await expect(setDoc(count, { temuJanji: 3, versi: 2 })).rejects.toMatchObject(REFUSED)
  await expect(setDoc(count, { temuJanji: 2, versi: 2, nama: 'Contoh' })).rejects.toMatchObject(REFUSED)
  await setDoc(count, { temuJanji: 2, versi: 2 })
  await expect(deleteDoc(count)).rejects.toMatchObject(REFUSED)
})
