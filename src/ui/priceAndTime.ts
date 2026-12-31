import type { Servis } from '../data/servis.ts'
import { showSen } from '../money.ts'

/** What a Servis, or several together, cost and how long they take. */
export const priceAndTime = ({ price, minutes }: Pick<Servis, 'price' | 'minutes'>) => `${showSen(price)} · ${minutes} minit`
