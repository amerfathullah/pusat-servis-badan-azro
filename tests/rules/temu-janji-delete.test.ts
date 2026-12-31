import { beforeEach, expect, test } from 'vitest'
import { MOST_SERVIS } from '../../src/data/temu-janji.ts'
import {
  addPelanggan,
  AMINAH,
  BEKAM,
  book,
  countsByName,
  edit,
  linesIn,
  linesSeenBy,
  listSeenBy,
  onlyOne,
  open,
  pelangganSeenBy,
  saved,
} from './temu-janji-helpers.ts'
import { seed } from './harness.ts'

beforeEach(() => seed())

test('deleting keeps the Pelanggan, also one who was added with it, and does not give the Bilangan again', async () => {
  const app = await open()
  await book(app, { pelanggan: AMINAH })
  const { id } = await onlyOne(app)

  await saved(app.data.temuJanji.remove(id))

  expect(await listSeenBy(app)).toEqual([])
  expect(await pelangganSeenBy(app)).toMatchObject([AMINAH])
  expect(await countsByName()).toEqual({ 'Aminah Contoh': 0 })
  await book(app)
  expect(await linesSeenBy(app)).toEqual(['2026-12-15 14:30 #2'])
})

test('Undur of a deletion brings back the same Temu Janji with its Bilangan, also after another was added', async () => {
  const app = await open()
  await book(app, { pelanggan: AMINAH, jumlah: 4500 })
  const before = await onlyOne(app)
  const undo = await saved(app.data.temuJanji.remove(before.id))
  await book(app, { time: '16:00' })

  expect(await undo()).toBeNull()

  expect(await linesSeenBy(app)).toEqual(['2026-12-15 14:30 #1', '2026-12-15 16:00 #2'])
  expect(app.data.temuJanji.get(before.id)).toEqual(before)
  expect(await countsByName()).toEqual({ 'Aminah Contoh': 1, 'Budi Contoh': 1 })
  await book(app, { time: '17:00' })
  expect(await linesSeenBy(app)).toContain('2026-12-15 17:00 #3')
})

test('one that was moved, deleted and brought back can still be edited, moved and deleted', async () => {
  const app = await open()
  await book(app)
  const { id } = await onlyOne(app)
  await saved(edit(app, id, { date: '2027-01-01' }))
  const undo = await saved(app.data.temuJanji.remove(id))
  expect(await undo()).toBeNull()
  expect(await linesSeenBy(app)).toEqual(['2027-01-01 14:30 #1'])

  await saved(edit(app, id, { time: '08:00' }))
  await saved(edit(app, id, { date: '2026-12-31' }))
  expect(await linesSeenBy(app)).toEqual(['2026-12-31 08:00 #2'])
  await saved(app.data.temuJanji.remove(id))
  expect(await countsByName()).toEqual({ 'Budi Contoh': 0 })
})

test('Undur of a deletion refuses, and says why, when its Pelanggan no longer exists', async () => {
  const [phone, tablet] = [await open(), await open()]
  const { id: aminah, undo: undoAminah } = await addPelanggan(tablet, AMINAH)
  await book(phone, { pelanggan: aminah })
  const undo = await saved(phone.data.temuJanji.remove((await onlyOne(phone)).id))
  expect(await undoAminah()).toBeNull()

  expect(await undo()).toBe('undo-pelanggan-gone')

  expect(await listSeenBy(phone)).toEqual([])
  expect(await countsByName()).toEqual({})
})

test('Undur of a deletion happens once', async () => {
  const app = await open()
  await book(app)
  const undo = await saved(app.data.temuJanji.remove((await onlyOne(app)).id))
  expect(await undo()).toBeNull()

  expect(await undo()).toBe('changed')

  expect(await countsByName()).toEqual({ 'Budi Contoh': 1 })
})

test('Undur of an addition or an edit refuses once the Temu Janji was deleted and brought back', async () => {
  const [phone, tablet] = [await open(), await open()]
  const undoAddition = await book(phone)
  const { id } = await onlyOne(phone)
  const undoDeletion = await saved(tablet.data.temuJanji.remove(id))
  expect(await undoDeletion()).toBeNull()
  expect(await undoAddition()).toBe('changed')

  const undoEdit = await saved(edit(phone, id, { date: '2027-01-01' }))
  await saved(tablet.data.temuJanji.remove(id))
  expect(await undoEdit()).toBe('changed')
  expect(await listSeenBy(phone)).toEqual([])
})

test('a deletion and its Undur show straight away, on Hari Ini and in the month', async () => {
  const app = await open()
  await book(app)
  const { id } = await onlyOne(app)
  await linesIn(app, '2026-12')

  const undo = await saved(app.data.temuJanji.remove(id))
  expect(app.data.temuJanji.get(id)).toBeNull()
  expect(app.data.temuJanji.list()).toEqual([])
  expect(app.data.temuJanji.inMonth('2026-12')).toEqual([])

  await undo()
  expect(app.data.temuJanji.list()).toHaveLength(1)
  expect(app.data.temuJanji.inMonth('2026-12')).toHaveLength(1)
})

test('one that another device deleted cannot be edited or deleted, and opening it says it is gone', async () => {
  const [phone, tablet] = [await open(), await open()]
  await book(phone)
  const { id, pelanggan, ...rest } = await onlyOne(phone)
  await saved(tablet.data.temuJanji.remove(id))

  expect(await phone.data.temuJanji.edit(id, { ...rest, pelanggan })).toEqual({ problem: 'missing' })
  expect(await phone.data.temuJanji.remove(id)).toEqual({ problem: 'missing' })

  expect(await phone.data.temuJanji.open(id)).toBeNull()
  expect(phone.data.temuJanji.get(id)).toBeNull()
  expect(await countsByName()).toEqual({ 'Budi Contoh': 0 })
})

test('without internet a deletion deletes nothing', async () => {
  const app = await open()
  await book(app)
  const { id } = await onlyOne(app)
  await app.connection.cut()

  expect(await app.data.temuJanji.remove(id)).toEqual({ problem: 'offline' })

  expect(app.data.temuJanji.list()).toHaveLength(1)
  expect(await linesSeenBy(await open())).toEqual(['2026-12-15 14:30 #1'])
})

test('one with the most Servis can be deleted and brought back', async () => {
  const app = await open()
  const servis = Array.from({ length: MOST_SERVIS }, () => BEKAM)
  await book(app, { servis, pakejPenuh: { ...BEKAM, id: 'pakej-penuh' }, pelanggan: AMINAH })
  const before = await onlyOne(app)

  const undo = await saved(app.data.temuJanji.remove(before.id))
  expect(await undo()).toBeNull()

  expect(await onlyOne(app)).toEqual(before)
})
