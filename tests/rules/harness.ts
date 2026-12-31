import { readFile } from 'node:fs/promises'
import { initializeApp as initializeAdmin } from 'firebase-admin/app'
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore'
import { deleteApp, initializeApp } from 'firebase/app'
import { connectAuthEmulator, createUserWithEmailAndPassword, GoogleAuthProvider, inMemoryPersistence, initializeAuth, signInWithCredential } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { afterEach, vi } from 'vitest'
import type { Clock } from '../../src/clock.ts'
import { createDataLayer } from '../../src/data/data-layer.ts'
import { resetTestData } from '../../scripts/test-data.ts'
import { openConnection } from './connection.ts'

const PROJECT = 'demo-azro-rules'
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'

// The emulator only gives the rules on disk to the project it was started with.
const rules = await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}:securityRules`, {
  method: 'PUT',
  body: JSON.stringify({
    rules: { files: [{ name: 'firestore.rules', content: await readFile('firestore.rules', 'utf8') }] },
  }),
})
if (!rules.ok) throw new Error(`firestore.rules was refused: ${await rules.text()}`)

/** Bypasses the access rules, the way the Firebase console does. */
export const adminDb = getAdminFirestore(initializeAdmin({ projectId: PROJECT }))

export const PEMILIK = 'pemilik@example.com'
export const STRANGER = 'orang.lain@example.com'

export async function seed(allowed: string[] = [PEMILIK]) {
  await adminDb.doc('akses/dibenarkan').set({ emel: allowed })
  await resetTestData(adminDb)
}

const cleanUps: (() => Promise<unknown>)[] = []
afterEach(async () => {
  for (const cleanUp of cleanUps.splice(0).reverse()) await cleanUp()
})

/** Sets the device's time zone, until the end of the test. */
export function setDeviceZone(zone: string) {
  const before = process.env.TZ
  process.env.TZ = zone
  cleanUps.push(async () => {
    if (before === undefined) delete process.env.TZ
    else process.env.TZ = before
  })
}

/** An installed copy with the Pemilik signed in. */
export async function openAsPemilik(options: { clock?: Clock } = {}) {
  const app = await openApp(options)
  await app.googleSignIn(PEMILIK)
  await app.waitForAccess('allowed')
  return app
}

/** One installed copy of the app on one device. */
export async function openApp({ clock = () => new Date() }: { clock?: Clock } = {}) {
  const connection = await openConnection()
  cleanUps.push(connection.cut)
  const app = initializeApp({ projectId: PROJECT, apiKey: 'demo' }, crypto.randomUUID())
  cleanUps.push(() => deleteApp(app))
  const auth = initializeAuth(app, { persistence: inMemoryPersistence })
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  const db = getFirestore(app)
  connectFirestoreEmulator(db, '127.0.0.1', connection.port)
  const data = createDataLayer({ auth, db, clock })

  return {
    data,
    auth,
    db,
    connection,
    /** Google's side of sign-in, which the Authentication emulator plays. */
    async googleSignIn(email: string) {
      const idToken = JSON.stringify({ sub: email, email, email_verified: true })
      await signInWithCredential(auth, GoogleAuthProvider.credential(idToken))
    },
    /** Someone claiming an address without proving it is theirs. */
    async unverifiedSignIn(email: string) {
      await createUserWithEmailAndPassword(auth, email, 'kata-laluan-contoh')
    },
    async waitForAccess(status: ReturnType<typeof data.access>['status']) {
      return vi.waitFor(
        () => {
          const access = data.access()
          if (access.status !== status) throw new Error(`access is ${access.status}, not ${status}`)
          return access
        },
        { timeout: 4000 },
      )
    },
  }
}
