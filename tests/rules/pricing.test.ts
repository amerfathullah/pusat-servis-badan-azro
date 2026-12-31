import { expect, test } from 'vitest'
import { NOTHING_CHOSEN, offeredIn, priceOf, takePakejPenuh, toggleServis } from '../../src/data/pricing.ts'
import type { Servis, ServisList } from '../../src/data/servis.ts'

const entry = (id: string, name: string, price: number, minutes: number): Servis => {
  return { id, name, price, minutes, hidden: false, canDelete: id === 'bedak' }
}
const LIST: ServisList = {
  problem: null,
  servis: [
    entry('urutan-seluruh-badan', 'Urutan Seluruh Badan', 5000, 60),
    entry('urutan-refleksologi', 'Urutan Refleksologi', 5000, 60),
    entry('bekam', 'Bekam', 5000, 60),
    entry('sauna', 'Sauna', 5000, 60),
    entry('pakej-penuh', 'Pakej Penuh', 15000, 180),
    entry('bedak', 'Bedak Sejuk', 3050, 30),
  ],
  pakejPenuh: { available: true, hidden: [] },
}
const FOUR = ['bekam', 'sauna', 'urutan-refleksologi', 'urutan-seluruh-badan']
const choose = (...ids: string[]) => ids.reduce(toggleServis, NOTHING_CHOSEN)

test('the price and duration are those of every chosen Servis together', () => {
  expect(priceOf(NOTHING_CHOSEN, LIST)).toMatchObject({ servis: [], price: 0, minutes: 0 })
  expect(priceOf(choose('bedak', 'bekam'), LIST)).toMatchObject({ price: 8050, minutes: 90 })
  expect(priceOf(choose('bedak', 'bekam', 'bedak'), LIST)).toMatchObject({ price: 5000, minutes: 60 })
})

test('chosen Servis are in the order of the list, however they were chosen', () => {
  const { servis } = priceOf(choose('bedak', 'sauna', 'bekam'), LIST)
  expect(servis.map(({ name }) => name)).toEqual(['Bekam', 'Sauna', 'Bedak Sejuk'])
})

test('choosing the original four offers Pakej Penuh but does not apply it', () => {
  expect(priceOf(choose(...FOUR.slice(1), 'bedak'), LIST).offer).toBeNull()

  expect(priceOf(choose(...FOUR), LIST)).toMatchObject({
    offer: { price: 15000, minutes: 180 },
    pakejPenuh: null,
    price: 20000,
    minutes: 240,
  })
})

test('taking Pakej Penuh applies its price and duration', () => {
  expect(priceOf(takePakejPenuh(choose(...FOUR)), LIST)).toMatchObject({
    offer: null,
    pakejPenuh: { id: 'pakej-penuh' },
    price: 15000,
    minutes: 180,
  })
})

test('removing one of the four ends the package, and choosing it again only offers it', () => {
  const removed = toggleServis(takePakejPenuh(choose(...FOUR)), 'sauna')
  expect(priceOf(removed, LIST)).toMatchObject({ offer: null, pakejPenuh: null, price: 15000, minutes: 180 })
  expect(priceOf(removed, LIST).servis).toHaveLength(3)

  expect(priceOf(toggleServis(removed, 'sauna'), LIST)).toMatchObject({ offer: { price: 15000 }, pakejPenuh: null, price: 20000 })
})

test('an added Servis comes on top of the package, and removing it leaves the package', () => {
  const taken = toggleServis(takePakejPenuh(choose(...FOUR)), 'bedak')
  expect(priceOf(taken, LIST)).toMatchObject({ pakejPenuh: { price: 15000 }, price: 18050, minutes: 210 })

  expect(priceOf(toggleServis(taken, 'bedak'), LIST)).toMatchObject({ pakejPenuh: { price: 15000 }, price: 15000, minutes: 180 })
})

test('Pakej Penuh is not offered or applied while the list says it is unavailable', () => {
  const unavailable: ServisList = { ...LIST, pakejPenuh: { available: false, hidden: ['Pakej Penuh'] } }

  expect(priceOf(choose(...FOUR), unavailable)).toMatchObject({ offer: null, pakejPenuh: null, price: 20000 })
  expect(priceOf(takePakejPenuh(choose(...FOUR)), unavailable)).toMatchObject({ offer: null, pakejPenuh: null, price: 20000 })
})

test('hidden Servis and the package itself are not among those offered', () => {
  const list = { ...LIST, servis: LIST.servis.map((servis) => ({ ...servis, hidden: servis.id === 'bekam' })) }

  expect(offeredIn(list).map(({ id }) => id)).toEqual(['urutan-seluruh-badan', 'urutan-refleksologi', 'sauna', 'bedak'])
  // Hidden or deleted on another device after it was chosen.
  expect(priceOf(choose('bekam', 'sauna', 'telah-dipadam'), list)).toMatchObject({ servis: [{ id: 'sauna' }], price: 5000 })
})
