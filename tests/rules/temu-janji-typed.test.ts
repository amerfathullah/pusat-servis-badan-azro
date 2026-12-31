import { expect, test } from 'vitest'
import type { Pelanggan } from '../../src/data/pelanggan.ts'
import type { Priced } from '../../src/data/pricing.ts'
import type { Servis } from '../../src/data/servis.ts'
import { MOST_SERVIS, parseTemuJanji, type TypedTemuJanji } from '../../src/data/temu-janji.ts'

const BEKAM: Servis = { id: 'bekam', name: 'Bekam', price: 5000, minutes: 60, hidden: false, canDelete: false }
const CHOSEN: Priced = { servis: [BEKAM], pakejPenuh: null, offer: null, price: 5000, minutes: 60 }
const AMINAH: Pelanggan = {
  id: 'aminah',
  name: 'Aminah Contoh',
  phone: null,
  address: null,
  notes: null,
  tinjauan: null,
  earlierVisits: 0,
}
const TYPED: TypedTemuJanji = {
  date: '2026-12-15',
  time: '14:30',
  pelanggan: null,
  name: ' Budi  Contoh ',
  phone: '',
  chosen: CHOSEN,
  jumlah: null,
}

const wrongIn = (typed: Partial<TypedTemuJanji>) => parseTemuJanji({ ...TYPED, ...typed })

test('someone new is made from what was typed, and Jumlah is the list price until it is changed', () => {
  expect(parseTemuJanji(TYPED)).toEqual({
    wrong: {},
    details: {
      date: '2026-12-15',
      time: '14:30',
      pelanggan: { name: 'Budi Contoh', phone: null, address: null, notes: null, tinjauan: null, earlierVisits: 0 },
      servis: [BEKAM],
      pakejPenuh: null,
      jumlah: 5000,
    },
  })
  expect(wrongIn({ jumlah: '45.50' }).details).toMatchObject({ jumlah: 4550 })
  expect(wrongIn({ jumlah: '0' }).details).toMatchObject({ jumlah: 0 })
  expect(wrongIn({ name: '', phone: '012-345 6789' }).details).toMatchObject({ pelanggan: { name: null, phone: '+60123456789' } })
})

test('someone chosen from the list wins over what was typed to find them', () => {
  expect(wrongIn({ pelanggan: AMINAH, name: 'ami', phone: '012' })).toMatchObject({ wrong: {}, details: { pelanggan: 'aminah' } })
})

test('a past date is accepted', () => {
  expect(wrongIn({ date: '2020-02-29' }).details).toMatchObject({ date: '2020-02-29' })
})

test.each<[string, Partial<TypedTemuJanji>, object]>([
  ['no date', { date: '' }, { date: 'unusable' }],
  ['a year typed halfway', { date: '0002-12-15' }, { date: 'unusable' }],
  ['no time', { time: '' }, { time: 'unusable' }],
  ['nobody', { name: ' ' }, { name: 'missing' }],
  ['a number that cannot be used', { phone: '012' }, { phone: 'unusable' }],
  ['a name that is too long', { name: 'x'.repeat(101) }, { name: 'unusable' }],
  ['no Servis', { chosen: { ...CHOSEN, servis: [] } }, { servis: 'missing' }],
  ['too many Servis', { chosen: { ...CHOSEN, servis: Array(MOST_SERVIS + 1).fill(BEKAM) } }, { servis: 'unusable' }],
  ['a negative Jumlah', { jumlah: '-5' }, { jumlah: 'unusable' }],
  ['an emptied Jumlah', { jumlah: '' }, { jumlah: 'unusable' }],
])('with %s nothing can be saved, and it says which field is wrong', (_what, typed, wrong) => {
  expect(wrongIn(typed)).toEqual({ wrong, details: null })
})
