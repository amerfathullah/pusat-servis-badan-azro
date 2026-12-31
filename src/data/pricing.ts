import { ORIGINAL_FOUR, PAKEJ_PENUH, type Servis, type ServisList } from './servis.ts'

/** What the Pemilik has tapped so far. Names and prices come from the list, so they are always its newest. */
export interface Choice {
  /** Ids of Servis. */
  servis: string[]
  /** Whether Pakej Penuh was taken when it was offered. */
  pakejPenuh: boolean
}

export const NOTHING_CHOSEN: Choice = { servis: [], pakejPenuh: false }

/** Adds a Servis, or removes one already chosen. Removing one of the original four ends the package. */
export function toggleServis({ servis, pakejPenuh }: Choice, id: string): Choice {
  if (!servis.includes(id)) return { servis: [...servis, id], pakejPenuh }
  return { servis: servis.filter((chosen) => chosen !== id), pakejPenuh: pakejPenuh && !ORIGINAL_FOUR.includes(id) }
}

export const takePakejPenuh = (choice: Choice): Choice => ({ ...choice, pakejPenuh: true })

/** The Servis that can be chosen now. The package is never one of them: it is offered through `priceOf`. */
export const offeredIn = ({ servis }: ServisList) => servis.filter(({ id, hidden }) => !hidden && id !== PAKEJ_PENUH)

export interface Priced {
  /** In the order of the list. */
  servis: Servis[]
  /** The package, when it applies. */
  pakejPenuh: Servis | null
  /** The package, when it could apply but was not taken. It never applies by itself. */
  offer: Servis | null
  /** The list price in sen. */
  price: number
  minutes: number
}

/** What a choice comes to at today's list prices. */
export function priceOf(choice: Choice, list: ServisList): Priced {
  const servis = offeredIn(list).filter(({ id }) => choice.servis.includes(id))
  const hasFour = ORIGINAL_FOUR.every((id) => servis.some((chosen) => chosen.id === id))
  const available = (hasFour && list.pakejPenuh.available && list.servis.find(({ id }) => id === PAKEJ_PENUH)) || null
  const pakejPenuh = choice.pakejPenuh ? available : null
  const charged = chargedFor({ servis, pakejPenuh })
  return {
    servis,
    pakejPenuh,
    offer: choice.pakejPenuh ? null : available,
    price: charged.reduce((sum, { price }) => sum + price, 0),
    minutes: charged.reduce((sum, { minutes }) => sum + minutes, 0),
  }
}

/** What is actually charged for: the package stands in for the original four, and added Servis come on top. */
export function chargedFor<Entry extends { id: string }>({ servis, pakejPenuh }: { servis: Entry[]; pakejPenuh: Entry | null }) {
  return pakejPenuh ? [pakejPenuh, ...servis.filter(({ id }) => !ORIGINAL_FOUR.includes(id))] : servis
}
