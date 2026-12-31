import { isOffline, isRefusal, SaveError } from './saving.ts'

/** Why a list or record could not be loaded. */
export type LoadProblem = 'offline' | 'failed'

/** What to tell the Pemilik after a load failed. A refusal can also mean that access is gone, so `onRefusal` hears of it. */
export async function loadProblemAfter(error: unknown, onRefusal: () => Promise<void>): Promise<LoadProblem> {
  if (isRefusal(error)) await onRefusal()
  // A load can also save something first, as when it creates a list.
  const offline = error instanceof SaveError ? error.problem !== 'failed' : isOffline(error)
  return offline ? 'offline' : 'failed'
}

/**
 * Makes every call ask the database anew. Firebase lets a read join one of the
 * same records that is still under way, and that answer may be older than the
 * change that prompted this read. So a call waits for the one under way, then
 * asks again. Calls that wait together share one answer.
 */
export function askingAnew<Answer>(read: () => Promise<Answer>): () => Promise<Answer> {
  let underWay: Promise<Answer> | null = null
  let waiting: Promise<Answer> | null = null

  function ask() {
    waiting = null
    const asked = read()
    const done = () => {
      if (underWay === asked) underWay = null
    }
    underWay = asked
    asked.then(done, done)
    return asked
  }

  return () => {
    if (!underWay) return ask()
    waiting ??= underWay.then(ask, ask)
    return waiting
  }
}
