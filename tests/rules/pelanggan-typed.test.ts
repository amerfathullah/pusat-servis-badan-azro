import { expect, test } from 'vitest'
import { parsePelanggan, searchPelanggan, suggestPelanggan, type Pelanggan, type TypedPelanggan } from '../../src/data/pelanggan.ts'

const EMPTY: TypedPelanggan = { name: '', phone: '', address: '', notes: '', tinjauan: null, earlierVisits: '0' }

test('everything typed is tidied, and what was left empty is not given', () => {
  const typed: TypedPelanggan = {
    name: '  Aminah   Contoh ',
    phone: '012-345 6789',
    address: ' 1 Jalan Contoh\n50000 Kuala Lumpur ',
    notes: '  ',
    tinjauan: 'tiktok',
    earlierVisits: ' 12 ',
  }

  expect(parsePelanggan(typed)).toEqual({
    wrong: {},
    details: {
      name: 'Aminah Contoh',
      phone: '+60123456789',
      address: '1 Jalan Contoh\n50000 Kuala Lumpur',
      notes: null,
      tinjauan: 'tiktok',
      earlierVisits: 12,
    },
  })
})

test('a name or a phone number is enough, and neither is refused', () => {
  expect(parsePelanggan({ ...EMPTY, name: 'Aminah' }).details).toMatchObject({ name: 'Aminah', phone: null })
  expect(parsePelanggan({ ...EMPTY, phone: '0123456789' }).details).toMatchObject({ name: null, phone: '+60123456789' })
  expect(parsePelanggan({ ...EMPTY, name: '  ', notes: 'Contoh' })).toEqual({ wrong: { name: 'missing' }, details: null })
})

test('a phone number that cannot be used is refused, with or without a name', () => {
  expect(parsePelanggan({ ...EMPTY, phone: '12345' })).toEqual({ wrong: { phone: 'unusable' }, details: null })
  expect(parsePelanggan({ ...EMPTY, name: 'Aminah', phone: '12345' }).wrong).toEqual({ phone: 'unusable' })
})

test.each([['0', 0], ['', 0], ['12', 12], ['9999', 9999]])('%j earlier visits is %i', (typed, visits) => {
  expect(parsePelanggan({ ...EMPTY, name: 'Aminah', earlierVisits: typed }).details?.earlierVisits).toBe(visits)
})

test.each(['-1', '1.5', '1,5', 'dua', '10000', '1e2'])('%j earlier visits is refused', (typed) => {
  expect(parsePelanggan({ ...EMPTY, name: 'Aminah', earlierVisits: typed }).wrong).toEqual({ earlierVisits: 'unusable' })
})

test('text that is too long is refused, not cut', () => {
  const longest = { ...EMPTY, name: 'x'.repeat(100), address: 'x'.repeat(300), notes: 'x'.repeat(1000) }
  expect(parsePelanggan(longest).wrong).toEqual({})
  const { name, address, notes } = longest
  expect(parsePelanggan({ ...EMPTY, name: `${name}x`, address: `${address}x`, notes: `${notes}x` })).toEqual({
    wrong: { name: 'unusable', address: 'unusable', notes: 'unusable' },
    details: null,
  })
})

const person = (name: string | null, phone: string | null): Pelanggan => ({
  id: `${name} ${phone}`,
  name,
  phone,
  address: '5 Jalan Rahsia',
  notes: 'Rahsia',
  tinjauan: null,
  earlierVisits: 0,
})
const LIST = [
  person('Aminah Contoh', '+60123456789'),
  person('Budi Contoh', '+60312345678'),
  person('Citra 2', null),
  person('Devi', '+6581234567'),
  person(null, '+60198005600'),
]
const found = (typed: string) => searchPelanggan(LIST, typed).map(({ name }) => name)

test.each(['', '  '])('%j narrows nothing', (typed) => {
  expect(found(typed)).toHaveLength(LIST.length)
})

test.each([
  ['aminah', ['Aminah Contoh']],
  ['CONTOH', ['Aminah Contoh', 'Budi Contoh']],
  [' mina ', ['Aminah Contoh']],
  ['aminah  c', ['Aminah Contoh']],
  ['rahsia', []],
  ['tiada', []],
  ['-', []],
])('%j finds part of a name: %j', (typed, names) => {
  expect(found(typed)).toEqual(names)
})

test.each(['012-345', '012345', '+6012345', '+60 12-345', '0060 12 345', '6012345', '(012) 345', '345 67', '6789', '+60 (0)12', '+60 012'])(
  '%j finds 012-345 6789',
  (typed) => {
    expect(found(typed)).toContain('Aminah Contoh')
  },
)

test.each([
  ['012-345 6789', ['Aminah Contoh']],
  ['03-1234', ['Budi Contoh']],
  ['8123', ['Devi']],
  ['+', ['Aminah Contoh', 'Budi Contoh', 'Devi', null]],
  ['+65', ['Devi']],
  // Part of the number itself, not of the 0060 that nobody typed.
  ['5600', [null]],
  ['00', [null]],
  ['9999', []],
  // A name can hold digits too, and so can the start of a number.
  ['2', ['Aminah Contoh', 'Budi Contoh', 'Citra 2', 'Devi']],
])('%j finds only %j', (typed, names) => {
  expect(found(typed)).toEqual(names)
})

const DETAILS = { address: null, notes: null, tinjauan: null, earlierVisits: 0 }

test('suggestions match either what was typed as the name or as the number, each Pelanggan once', () => {
  const list = [
    { ...DETAILS, id: 'a', name: 'Aminah Contoh', phone: '+60123456789' },
    { ...DETAILS, id: 'b', name: 'Budi Contoh', phone: '+60198765432' },
    { ...DETAILS, id: 'c', name: 'Citra Contoh', phone: null },
  ]
  const suggested = (name: string, phone: string) => suggestPelanggan(list, name, phone).map(({ id }) => id)

  expect(suggested('', ' ')).toEqual([])
  expect(suggested('ami', '')).toEqual(['a'])
  expect(suggested('citra', '019-876')).toEqual(['b', 'c'])
  expect(suggested('aminah', '012')).toEqual(['a'])
  expect(suggested('tiada', '')).toEqual([])
})
