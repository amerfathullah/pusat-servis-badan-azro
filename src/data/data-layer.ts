import { FirebaseError } from 'firebase/app'
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type Auth } from 'firebase/auth'
import { doc, getDocFromServer, runTransaction, type Firestore, type Transaction } from 'firebase/firestore'
import type { Clock } from '../clock.ts'

const malaysiaDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kuala_Lumpur',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

export interface Settings {
  /** Null until the record is created. */
  businessName: string | null
}

export type Access =
  | { status: 'checking' }
  /** `ended` when the session stopped without Log Keluar on this device. */
  | { status: 'signed-out'; ended: boolean }
  /** `lost` when the account was allowed earlier in this session. */
  | { status: 'refused'; email: string; lost: boolean }
  | { status: 'allowed'; settings: Settings }
  | { status: 'offline' }
  /** Something unexpected went wrong. */
  | { status: 'failed' }

export type SignInProblem = 'cancelled' | 'blocked' | 'offline' | 'failed'

export type DataLayer = ReturnType<typeof createDataLayer>

export function createDataLayer({ auth, db, clock }: { auth: Auth; db: Firestore; clock: Clock }) {
  const settingsRecord = doc(db, 'tetapan', 'utama')
  const listeners = new Set<() => void>()
  let access: Access = { status: 'checking' }
  let signingOut = false
  let latestCheck = 0

  function setAccess(next: Access) {
    access = next
    listeners.forEach((listener) => listener())
  }

  async function readSettings(): Promise<Settings> {
    const record = await getDocFromServer(settingsRecord)
    return { businessName: record.get('namaPerniagaan') ?? null }
  }

  /** Asks the database again, because only the access rules know who is allowed. */
  async function recheckAccess() {
    const user = auth.currentUser
    if (!user) return
    const check = ++latestCheck
    let next: Access
    try {
      next = { status: 'allowed', settings: await readSettings() }
    } catch (error) {
      next = accessAfter(error, user.email ?? '')
    }
    // Meanwhile the person may have signed out or changed account, or a newer check may have started.
    if (auth.currentUser === user && check === latestCheck) setAccess(next)
  }

  /**
   * Every change goes through here. A transaction saves completely or not at
   * all, and fails without internet instead of being queued.
   */
  async function change(update: (transaction: Transaction) => void | Promise<void>) {
    try {
      await runTransaction(db, async (transaction) => update(transaction))
    } catch (error) {
      // The record may be badly formed, or access may be gone. Only a read tells which.
      if (isRefusal(error)) await recheckAccess()
      throw error
    }
    await recheckAccess()
  }

  function accessAfter(error: unknown, email: string): Access {
    if (isRefusal(error)) {
      const wasLost = access.status === 'refused' && access.lost
      return { status: 'refused', email, lost: access.status === 'allowed' || wasLost }
    }
    // Without an answer from the database, the last answer still stands.
    if (access.status === 'allowed' || access.status === 'refused') return access
    return { status: isOffline(error) ? 'offline' : 'failed' }
  }

  onAuthStateChanged(auth, (user) => {
    if (user) {
      setAccess({ status: 'checking' })
      void recheckAccess()
    } else {
      const ended = access.status !== 'checking' && access.status !== 'signed-out' && !signingOut
      signingOut = false
      setAccess({ status: 'signed-out', ended })
    }
  })

  return {
    access: (): Access => access,

    subscribeAccess(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    recheckAccess,

    saveBusinessName(name: string) {
      return change((transaction) => {
        transaction.set(settingsRecord, { namaPerniagaan: name }, { merge: true })
      })
    },

    /** Today's date in Malaysia, as 31/12/2026. */
    today: () => malaysiaDate.format(clock()),

    /** Opens Google's window. Resolves to what went wrong, or null once signed in. */
    async signIn(): Promise<SignInProblem | null> {
      const google = new GoogleAuthProvider()
      // Without this, Google silently reuses an account that was just refused.
      google.setCustomParameters({ prompt: 'select_account' })
      try {
        await signInWithPopup(auth, google)
        return null
      } catch (error) {
        return signInProblem(error)
      }
    },

    async signOut() {
      signingOut = true
      await signOut(auth)
    },
  }
}

function isRefusal(error: unknown) {
  return error instanceof FirebaseError && (error.code === 'permission-denied' || error.code === 'unauthenticated')
}

function isOffline(error: unknown) {
  return error instanceof FirebaseError && error.code === 'unavailable'
}

function signInProblem(error: unknown): SignInProblem {
  switch (error instanceof FirebaseError ? error.code : '') {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return 'cancelled'
    case 'auth/popup-blocked':
      return 'blocked'
    case 'auth/network-request-failed':
      return 'offline'
    default:
      return 'failed'
  }
}
