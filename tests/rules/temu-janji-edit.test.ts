import { beforeEach, expect, test } from 'vitest'
import { MOST_SERVIS } from '../../src/data/temu-janji.ts'
import {
  addPelanggan,
  addServis,
  AMINAH,
  BEDAK,
  BEKAM,
  book,
  BUDI,
  countsByName,
  edit,
  edited,
  linesIn,
  linesSeenBy,
  listSeenBy,
  mark,
  NOBODY,
  onlyOne,
  open,
  pelangganSeenBy,
  saved,
  showLine,
} from './temu-janji-helpers.ts'
import { seed } from './harness.ts'

beforeEach(() => seed())

test('every detail can be edited, and the change is seen on another device', async () => {
  const [phone, tablet] = [await open(), await open()]
  await book(phone)
  const { id: aminah } = await addPelanggan(phone, AMINAH)
  const before = await onlyOne(phone)

  await saved(
    edit(phone, before.id, {
      date: '2026-12-20',
      time: '09:15',
      pelanggan: aminah,
      servis: [BEKAM, { ...BEKAM, id: 'sauna', name: 'Sauna' }],
      pakejPenuh: { id: 'pakej-penuh', name: 'Pakej Penuh', price: 15000, minutes: 180 },
      jumlah: 12000,
    }),
  )

  expect(await onlyOne(tablet)).toEqual({
    id: before.id,
    date: '2026-12-20',
    time: '09:15',
    bilangan: 1,
    pelanggan: aminah,
    servis: [
      { id: 'bekam', name: 'Bekam', price: 5000, minutes: 60 },
      { id: 'sauna', name: 'Sauna', price: 5000, minutes: 60 },
    ],
    pakejPenuh: { id: 'pakej-penuh', name: 'Pakej Penuh', price: 15000, minutes: 180 },
    jumlah: 12000,
    outcome: null,
  })
})

test('moving within a month keeps the Bilangan', async () => {
  const app = await open()
  await book(app)
  const { id } = await onlyOne(app)
  await book(app, { time: '16:00' })

  await saved(edit(app, id, { date: '2026-12-31' }))

  expect(await linesSeenBy(app)).toEqual(['2026-12-15 16:00 #2', '2026-12-31 14:30 #1'])
  // It used up no number.
  await book(app, { time: '17:00' })
  expect(await linesIn(app, '2026-12')).toContain('2026-12-15 17:00 #3')
})

test("moving to another month takes that month's next Bilangan, also across a year end, and leaves its own unused", async () => {
  const app = await open()
  await book(app, { date: '2027-01-02' })
  await book(app)
  const { id } = (await listSeenBy(app))[0]!

  await saved(edit(app, id, { date: '2027-01-01' }))

  expect(await linesSeenBy(app)).toEqual(['2027-01-01 14:30 #2', '2027-01-02 14:30 #1'])
  await book(app)
  await book(app, { date: '2027-01-03' })
  expect(await linesSeenBy(app)).toEqual([
    '2026-12-15 14:30 #2',
    '2027-01-01 14:30 #2',
    '2027-01-02 14:30 #1',
    '2027-01-03 14:30 #3',
  ])
})

test('moving back as a new edit takes a new Bilangan', async () => {
  const app = await open()
  await book(app)
  const { id } = await onlyOne(app)

  await saved(edit(app, id, { date: '2027-01-01' }))
  await saved(edit(app, id, { date: '2026-12-16' }))
  expect(await linesSeenBy(app)).toEqual(['2026-12-16 14:30 #2'])

  await saved(edit(app, id, { date: '2027-01-02' }))
  expect(await linesSeenBy(app)).toEqual(['2027-01-02 14:30 #2'])
})

test('Undur of a move gives back the old Bilangan, also after another was added there, and leaves a gap in the other month', async () => {
  const app = await open()
  await book(app)
  const { id } = await onlyOne(app)
  const undo = await saved(edit(app, id, { date: '2027-01-01', time: '09:00' }))
  await book(app, { time: '16:00' })

  expect(await undo()).toBeNull()

  expect(await linesSeenBy(app)).toEqual(['2026-12-15 14:30 #1', '2026-12-15 16:00 #2'])
  await book(app, { date: '2027-01-05' })
  await book(app, { time: '17:00' })
  expect(await linesSeenBy(app)).toEqual([
    '2026-12-15 14:30 #1',
    '2026-12-15 16:00 #2',
    '2026-12-15 17:00 #3',
    '2027-01-05 14:30 #2',
  ])
})

test('Undur of a move back gives back the Bilangan it had in the other month, and neither month gives one again', async () => {
  const app = await open()
  await book(app)
  const { id } = await onlyOne(app)
  await saved(edit(app, id, { date: '2027-01-01' }))
  const undo = await saved(edit(app, id, { date: '2026-12-16' }))
  expect(await linesSeenBy(app)).toEqual(['2026-12-16 14:30 #2'])

  expect(await undo()).toBeNull()

  expect(await linesSeenBy(app)).toEqual(['2027-01-01 14:30 #1'])
  await book(app)
  await book(app, { date: '2027-01-05' })
  expect(await linesSeenBy(app)).toEqual(['2026-12-15 14:30 #3', '2027-01-01 14:30 #1', '2027-01-05 14:30 #2'])
})

test('two devices, one moving into a month and one adding to it at the same moment, get different Bilangan', async () => {
  const [phone, tablet] = [await open(), await open()]
  await book(phone)
  const { id } = await onlyOne(phone)

  await Promise.all([saved(edit(phone, id, { date: '2027-01-10' })), book(tablet, { date: '2027-01-20' })])

  const numbers = (await listSeenBy(phone)).map(({ bilangan }) => bilangan)
  expect(numbers.toSorted()).toEqual([1, 2])
})

test('a move that was about to take a number another device just took gives the next one', async () => {
  const [phone, tablet] = [await open(), await open()]
  await book(phone)
  const moving = edited(await onlyOne(phone), { date: '2027-01-10' })
  const { id } = await onlyOne(phone)
  const release = phone.connection.holdAnswers()
  const move = saved(phone.data.temuJanji.edit(id, moving))
  await phone.connection.answerHeld()
  await book(tablet, { date: '2027-01-20' })
  release()
  await move

  expect(await linesSeenBy(phone)).toEqual(['2027-01-10 14:30 #2', '2027-01-20 14:30 #1'])
})

test('Undur of an edit refuses, and changes nothing, once the Temu Janji has changed again', async () => {
  const [phone, tablet] = [await open(), await open()]
  await book(phone)
  const { id } = await onlyOne(phone)
  const undo = await saved(edit(phone, id, { date: '2027-01-10' }))
  await saved(edit(tablet, id, { time: '08:00' }))

  expect(await undo()).toBe('changed')

  expect(await linesSeenBy(phone)).toEqual(['2027-01-10 08:00 #1'])
})

test('a move and its Undur show straight away, only on the new day', async () => {
  const app = await open()
  await book(app)
  const { id } = await onlyOne(app)
  await linesIn(app, '2026-12')
  await linesIn(app, '2027-01')
  const shown = () => ['2026-12', '2027-01'].map((month) => app.data.temuJanji.inMonth(month)!.map(showLine))

  const undo = await saved(edit(app, id, { date: '2027-01-01' }))
  expect(shown()).toEqual([[], ['2027-01-01 14:30 #1']])
  expect(app.data.temuJanji.list()!.map(showLine)).toEqual(['2027-01-01 14:30 #1'])

  await undo()
  expect(shown()).toEqual([['2026-12-15 14:30 #1'], []])
})

test('a move made on another device is shown only on its new day, whichever month is loaded', async () => {
  const [phone, tablet] = [await open(), await open()]
  await book(phone)
  const { id } = await onlyOne(phone)
  await linesIn(tablet, '2026-12')
  await linesIn(tablet, '2027-01')
  await saved(edit(phone, id, { date: '2027-01-01' }))

  expect(await linesIn(tablet, '2026-12')).toEqual([])
  expect(await linesIn(tablet, '2027-01')).toEqual(['2027-01-01 14:30 #1'])
  expect(await linesIn(tablet, '2026-12')).toEqual([])
  expect(tablet.data.temuJanji.inMonth('2027-01')!.map(showLine)).toEqual(['2027-01-01 14:30 #1'])
})

test('opening one reads its newest details, and who it is for', async () => {
  const [phone, tablet] = [await open(), await open()]
  await book(phone, { pelanggan: AMINAH })
  const { id } = await onlyOne(phone)
  await listSeenBy(tablet)
  await saved(edit(phone, id, { time: '08:00' }))
  expect(tablet.data.temuJanji.get(id)).toMatchObject({ time: '14:30' })

  expect(await tablet.data.temuJanji.open(id)).toBeNull()
  expect(tablet.data.temuJanji.get(id)).toMatchObject({ time: '08:00' })

  const reopened = await open()
  expect(reopened.data.temuJanji.get(id)).toBeUndefined()
  expect(await reopened.data.temuJanji.open(id)).toBeNull()
  const { pelanggan } = reopened.data.temuJanji.get(id)!
  expect(reopened.data.pelanggan.get(pelanggan)).toMatchObject({ name: 'Aminah Contoh' })
  // Hari Ini and the month were not loaded by that.
  expect(reopened.data.temuJanji.list()).toBeNull()
  expect(reopened.data.temuJanji.inMonth('2026-12')).toBeNull()
})

test('without internet an edit saves nothing, then or later, and trying again works', async () => {
  const app = await open()
  await book(app)
  const before = await onlyOne(app)
  const details = edited(before, { date: '2027-01-10' })
  await app.connection.cut()

  expect(await app.data.temuJanji.edit(before.id, details)).toEqual({ problem: 'offline' })
  expect(app.data.temuJanji.get(before.id)).toEqual(before)

  await app.connection.restore()
  const tablet = await open()
  expect(await linesSeenBy(tablet)).toEqual(['2026-12-15 14:30 #1'])
  await expect.poll(() => app.data.temuJanji.load(), { timeout: 10_000 }).toBeNull()
  await saved(app.data.temuJanji.edit(before.id, details))
  expect(await linesSeenBy(tablet)).toEqual(['2027-01-10 14:30 #1'])
})

test('changing the Pelanggan to someone in the list keeps both counts right, also after Undur', async () => {
  const app = await open()
  const { id: aminah } = await addPelanggan(app, AMINAH)
  await book(app)
  const { id, pelanggan: budi } = await onlyOne(app)
  await book(app, { pelanggan: budi, date: '2027-01-01' })
  expect(await countsByName()).toEqual({ 'Aminah Contoh': 0, 'Budi Contoh': 2 })

  const undo = await saved(edit(app, id, { pelanggan: aminah }))
  expect(await countsByName()).toEqual({ 'Aminah Contoh': 1, 'Budi Contoh': 1 })
  await saved(edit(app, id, { time: '08:00', pelanggan: aminah }))
  expect(await countsByName()).toEqual({ 'Aminah Contoh': 1, 'Budi Contoh': 1 })
  expect(await undo()).toBe('changed')

  const undoBack = await saved(edit(app, id, { pelanggan: budi }))
  expect(await countsByName()).toEqual({ 'Aminah Contoh': 0, 'Budi Contoh': 2 })
  expect(await undoBack()).toBeNull()
  expect(await countsByName()).toEqual({ 'Aminah Contoh': 1, 'Budi Contoh': 1 })
  expect(app.data.temuJanji.get(id)).toMatchObject({ pelanggan: aminah, time: '08:00' })
})

test('changing the Pelanggan to someone new adds them, and Undur takes them away and puts the first one back', async () => {
  const app = await open()
  await book(app)
  const { id, pelanggan: budi } = await onlyOne(app)

  const undo = await saved(edit(app, id, { pelanggan: AMINAH }))
  expect(await countsByName()).toEqual({ 'Aminah Contoh': 1, 'Budi Contoh': 0 })
  const { pelanggan: aminah } = app.data.temuJanji.get(id)!
  expect(app.data.pelanggan.get(aminah)).toMatchObject(AMINAH)

  expect(await undo()).toBeNull()
  expect(await countsByName()).toEqual({ 'Budi Contoh': 1 })
  expect(app.data.temuJanji.get(id)).toMatchObject({ pelanggan: budi })
  expect(app.data.pelanggan.get(aminah)).toBeNull()
  // The number is free again.
  await saved(app.data.pelanggan.add({ ...NOBODY, phone: AMINAH.phone }))
})

test('Undur keeps someone new who was added by the edit while another Temu Janji uses them', async () => {
  const [phone, tablet] = [await open(), await open()]
  await book(phone)
  const { id } = await onlyOne(phone)
  const undo = await saved(edit(phone, id, { pelanggan: AMINAH }))
  const { pelanggan: aminah } = phone.data.temuJanji.get(id)!
  await book(tablet, { pelanggan: aminah, time: '16:00' })

  expect(await undo()).toBe('pelanggan-used')

  expect(await countsByName()).toEqual({ 'Aminah Contoh': 2, 'Budi Contoh': 0 })
  expect(phone.data.temuJanji.get(id)).toMatchObject({ pelanggan: aminah })
})

test('Undur refuses, and says why, when the Pelanggan who had it before no longer exists', async () => {
  const [phone, tablet] = [await open(), await open()]
  const { id: aminah, undo: undoAminah } = await addPelanggan(tablet, AMINAH)
  await book(phone, { pelanggan: aminah })
  const { id } = await onlyOne(phone)
  const undo = await saved(edit(phone, id, { pelanggan: BUDI }))
  expect(await undoAminah()).toBeNull()

  expect(await undo()).toBe('undo-pelanggan-gone')

  expect(await countsByName()).toEqual({ 'Budi Contoh': 1 })
})

test('a number that is already in use saves nothing and says who has it', async () => {
  const app = await open()
  const { id: aminah } = await addPelanggan(app, AMINAH)
  await book(app)
  const before = await onlyOne(app)

  const result = await edit(app, before.id, { pelanggan: { ...NOBODY, name: 'Citra', phone: AMINAH.phone }, date: '2027-01-01' })

  expect(result).toEqual({ problem: 'taken', holder: { id: aminah, ...AMINAH } })
  expect(await onlyOne(app)).toEqual(before)
  expect(await countsByName()).toEqual({ 'Aminah Contoh': 0, 'Budi Contoh': 1 })
})

test('trying again after an edit whose answer was lost adds nobody twice and takes no second Bilangan', async () => {
  const app = await open()
  await book(app)
  const before = await onlyOne(app)
  const newId = app.data.temuJanji.newId()
  const withSomeoneNew = edited(before, { pelanggan: { ...NOBODY, name: 'Citra' }, date: '2027-01-01' })
  await saved(app.data.temuJanji.edit(before.id, withSomeoneNew, newId))

  expect(await app.data.temuJanji.edit(before.id, withSomeoneNew, newId)).toEqual({ problem: 'saved-before' })
  expect(await pelangganSeenBy(app)).toHaveLength(2)

  await saved(app.data.temuJanji.edit(before.id, edited(before, { date: '2027-01-01' })))
  expect(await linesSeenBy(app)).toEqual(['2027-01-01 14:30 #1'])
})

test('booked names, prices and durations survive an edit after the Servis were changed and hidden', async () => {
  const app = await open()
  const { servis } = await addServis(app)
  const pakejPenuh = { id: 'pakej-penuh', name: 'Pakej Penuh', price: 15000, minutes: 180 }
  await book(app, { servis: [BEKAM, servis], pakejPenuh, jumlah: 18050 })
  const before = await onlyOne(app)
  for (const id of ['bekam', servis.id, 'pakej-penuh']) {
    await saved(app.data.servis.edit(id, { name: 'Nama Baharu', price: 9900, minutes: 15 }))
    await saved(app.data.servis.hide(id))
  }

  await saved(edit(app, before.id, { date: '2027-01-01' }))

  expect(await onlyOne(await open())).toEqual({ ...before, date: '2027-01-01' })
})

test('a Servis added by an edit can no longer be deleted, and one that is gone saves nothing', async () => {
  const app = await open()
  const { servis } = await addServis(app)
  await book(app)
  const { id } = await onlyOne(app)

  const undo = await saved(edit(app, id, { servis: [BEKAM, servis] }))
  expect(await app.data.servis.remove(servis.id)).toEqual({ problem: 'servis-used' })
  expect(await undo()).toBeNull()

  expect(await edit(app, id, { servis: [{ ...BEDAK, id: 'telah-dipadam' }] })).toEqual({ problem: 'servis-gone' })
  expect(await onlyOne(app)).toMatchObject({ servis: [{ id: 'bekam' }] })
})

test('the most Servis allowed can be edited, moved and given to someone new in one save, and undone', async () => {
  const app = await open()
  await app.data.servis.load()
  for (let n = 0; n < 6; n++) await saved(app.data.servis.add({ ...BEDAK, name: `Servis Contoh ${n}` }))
  const list = await app.data.servis.load()
  if (list.problem) throw new Error('the list did not load')
  const pakejPenuh = list.servis.find(({ id }) => id === 'pakej-penuh')!
  const servis = list.servis.filter((entry) => entry !== pakejPenuh)
  expect(servis).toHaveLength(MOST_SERVIS)
  await book(app, { pelanggan: { ...BUDI, phone: '+60198765432' } })
  const before = await onlyOne(app)

  const undo = await saved(edit(app, before.id, { servis, pakejPenuh, pelanggan: AMINAH, date: '2027-01-01' }))

  expect((await onlyOne(app)).servis).toHaveLength(MOST_SERVIS)
  expect(await countsByName()).toEqual({ 'Aminah Contoh': 1, 'Budi Contoh': 0 })
  expect(await undo()).toBeNull()
  expect(await onlyOne(app)).toEqual(before)

  // With as many before the edit as after it, there is the most to compare. Tidak Hadir is the
  // last outcome that the access rules look for, and it can only move to an earlier month.
  // The counts and the counter are changed rather than created or deleted, which takes more checks.
  await saved(edit(app, before.id, { servis, pakejPenuh, time: '08:00' }))
  await book(app, { pelanggan: before.pelanggan, date: '2026-11-29' })
  await saved(mark(app, before.id, 'tidak-hadir'))
  const undoFull = await saved(edit(app, before.id, { servis, pakejPenuh, pelanggan: AMINAH, date: '2026-11-30' }))
  expect(app.data.temuJanji.get(before.id)).toMatchObject({ outcome: 'tidak-hadir', bilangan: 2 })
  expect(await undoFull()).toBeNull()
})
