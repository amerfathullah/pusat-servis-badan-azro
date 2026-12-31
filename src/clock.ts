/** The one source of the current time, so tests can set it. */
export type Clock = () => Date

export const systemClock: Clock = () => new Date()
