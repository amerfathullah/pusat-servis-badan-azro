import { expect, test } from 'vitest'
import { choiceOf, NOTHING_CHOSEN, offeredIn, priceOf, takePakejPenuh, toggleServis, type Booked } from '../../src/data/pricing.ts'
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

// A Temu Janji that was booked at older names, prices and durations than those in the list.
const copy = (id: string, price: number) => ({ id, name: `${id} lama`, price, minutes: 45 })
const BOOKED: Booked = { servis: [copy('bekam', 4000), copy('bedak', 2000)], pakejPenuh: null }
const BOOKED_PAKEJ: Booked = { servis: FOUR.map((id) => copy(id, 4000)), pakejPenuh: copy('pakej-penuh', 12000) }

test('Servis already booked keep their name, price and duration, and an added one uses the list', () => {
  const kept = choiceOf(BOOKED)
  expect(priceOf(kept, LIST, BOOKED)).toMatchObject({
    servis: [{ name: 'bekam lama', price: 4000, minutes: 45 }, { name: 'bedak lama' }],
    price: 6000,
    minutes: 90,
  })

  expect(priceOf(toggleServis(kept, 'sauna'), LIST, BOOKED)).toMatchObject({
    servis: [{ name: 'bekam lama' }, { name: 'Sauna', price: 5000 }, { name: 'bedak lama' }],
    price: 11000,
    minutes: 150,
  })
})

test('a booked Servis that is removed and chosen again returns at its booked price', () => {
  const removed = toggleServis(choiceOf(BOOKED), 'bekam')
  expect(priceOf(removed, LIST, BOOKED)).toMatchObject({ price: 2000 })
  // It is offered at that price meanwhile.
  expect(offeredIn(LIST, BOOKED)).toContainEqual(copy('bekam', 4000))

  expect(priceOf(toggleServis(removed, 'bekam'), LIST, BOOKED)).toMatchObject({ price: 6000 })
})

test('a booked Servis stays chosen, and is offered, when it is hidden or no longer in the list', () => {
  const servis = LIST.servis.filter(({ id }) => id !== 'bedak').map((each) => ({ ...each, hidden: each.id !== 'sauna' }))
  const list = { ...LIST, servis }

  expect(offeredIn(list, BOOKED).map(({ id }) => id)).toEqual(['bekam', 'sauna', 'bedak'])
  expect(priceOf(choiceOf(BOOKED), list, BOOKED)).toMatchObject({ servis: BOOKED.servis, price: 6000 })
})

test('a booked Pakej Penuh keeps its price and duration, even when the package is unavailable now', () => {
  const unavailable: ServisList = { ...LIST, pakejPenuh: { available: false, hidden: ['Pakej Penuh'] } }

  for (const list of [LIST, unavailable]) {
    const kept = choiceOf(BOOKED_PAKEJ)
    expect(priceOf(kept, list, BOOKED_PAKEJ)).toMatchObject({ pakejPenuh: { price: 12000 }, offer: null, price: 12000, minutes: 45 })
    expect(priceOf(toggleServis(kept, 'bedak'), list, BOOKED_PAKEJ)).toMatchObject({ pakejPenuh: { price: 12000 }, price: 15050 })
  }
})

test('removing one of the original four ends a booked Pakej Penuh, and taking the package again uses the list', () => {
  const ended = toggleServis(choiceOf(BOOKED_PAKEJ), 'sauna')
  expect(priceOf(ended, LIST, BOOKED_PAKEJ)).toMatchObject({ pakejPenuh: null, offer: null, price: 12000 })

  const again = toggleServis(ended, 'sauna')
  expect(priceOf(again, LIST, BOOKED_PAKEJ)).toMatchObject({ pakejPenuh: null, offer: { price: 15000 }, price: 16000 })
  expect(priceOf(takePakejPenuh(again), LIST, BOOKED_PAKEJ)).toMatchObject({ pakejPenuh: { price: 15000, minutes: 180 }, price: 15000 })
})

test('completing the original four in an edit offers Pakej Penuh from the list', () => {
  const four = ['urutan-seluruh-badan', 'urutan-refleksologi', 'sauna'].reduce(toggleServis, choiceOf(BOOKED))

  expect(priceOf(four, LIST, BOOKED)).toMatchObject({ offer: { price: 15000 }, pakejPenuh: null, price: 21000 })
  expect(priceOf(takePakejPenuh(four), LIST, BOOKED)).toMatchObject({ pakejPenuh: { price: 15000 }, price: 17000 })
})
