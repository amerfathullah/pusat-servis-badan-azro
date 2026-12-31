import { ORIGINAL_FOUR, PAKEJ_PENUH, type Servis, type ServisList } from './servis.ts'

/** A Servis as it was when it was booked. Later changes to the Servis list never reach it. */
export type BookedServis = Pick<Servis, 'id' | 'name' | 'price' | 'minutes'>

/** What a Temu Janji that is being edited was booked with. */
export interface Booked {
  servis: BookedServis[]
  pakejPenuh: BookedServis | null
}

const NOTHING_BOOKED: Booked = { servis: [], pakejPenuh: null }

/** What the Pemilik has tapped so far. Names and prices come from what was booked, then from the newest list. */
export interface Choice {
  /** Ids of Servis. */
  servis: string[]
  /** Pakej Penuh when it applies: as it was booked, or taken when it was offered at the list's price. */
  pakejPenuh: 'booked' | 'taken' | null
}

export const NOTHING_CHOSEN: Choice = { servis: [], pakejPenuh: null }

/** What is chosen when the edit form opens. */
export const choiceOf = ({ servis, pakejPenuh }: Booked): Choice => ({
  servis: servis.map(({ id }) => id),
  pakejPenuh: pakejPenuh && 'booked',
})

/** Adds a Servis, or removes one already chosen. Removing one of the original four ends the package. */
export function toggleServis({ servis, pakejPenuh }: Choice, id: string): Choice {
  if (!servis.includes(id)) return { servis: [...servis, id], pakejPenuh }
  return { servis: servis.filter((chosen) => chosen !== id), pakejPenuh: ORIGINAL_FOUR.includes(id) ? null : pakejPenuh }
}

export const takePakejPenuh = (choice: Choice): Choice => ({ ...choice, pakejPenuh: 'taken' })

/**
 * The Servis that can be chosen now, in the order of the list. Those already booked are among them as they were
 * booked, even when hidden since. The package is never one of them: it is offered through `priceOf`.
 */
export function offeredIn({ servis }: ServisList, booked = NOTHING_BOOKED): BookedServis[] {
  const copyOf = (id: string) => booked.servis.find((copy) => copy.id === id)
  const listed = servis
    .filter(({ id, hidden }) => id !== PAKEJ_PENUH && (!hidden || copyOf(id)))
    .map((entry) => copyOf(entry.id) ?? entry)
  return [...listed, ...booked.servis.filter(({ id }) => !servis.some((entry) => entry.id === id))]
}

export interface Priced {
  /** In the order of the list. */
  servis: BookedServis[]
  /** The package, when it applies. */
  pakejPenuh: BookedServis | null
  /** The package, when it could apply but was not taken. It never applies by itself. */
  offer: BookedServis | null
  /** The list price in sen, with those already booked at their booked price. */
  price: number
  minutes: number
}

/** What a choice comes to at today's list prices, or at the booked ones for what was already booked. */
export function priceOf(choice: Choice, list: ServisList, booked = NOTHING_BOOKED): Priced {
  const servis = offeredIn(list, booked).filter(({ id }) => choice.servis.includes(id))
  const hasFour = ORIGINAL_FOUR.every((id) => servis.some((chosen) => chosen.id === id))
  const available = (hasFour && list.pakejPenuh.available && list.servis.find(({ id }) => id === PAKEJ_PENUH)) || null
  const pakejPenuh = choice.pakejPenuh === 'booked' ? booked.pakejPenuh : choice.pakejPenuh && available
  return {
    servis,
    pakejPenuh,
    offer: choice.pakejPenuh ? null : available,
    price: totalOf({ servis, pakejPenuh }),
    minutes: minutesOf({ servis, pakejPenuh }),
  }
}

/** The price in sen of everything that is charged for. */
export const totalOf = (booked: Booked) => chargedFor(booked).reduce((sum, { price }) => sum + price, 0)

/** How long everything takes together. */
export const minutesOf = (booked: Booked) => chargedFor(booked).reduce((sum, { minutes }) => sum + minutes, 0)

/** What is actually charged for: the package stands in for the original four, and added Servis come on top. */
export function chargedFor({ servis, pakejPenuh }: Booked): BookedServis[] {
  return pakejPenuh ? [pakejPenuh, ...servis.filter(({ id }) => !ORIGINAL_FOUR.includes(id))] : servis
}
