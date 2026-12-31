import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, initializeFirestore, memoryLocalCache } from 'firebase/firestore'
import { systemClock } from '../clock.ts'
import { createDataLayer } from './data-layer.ts'

const forEmulators = import.meta.env.MODE === 'emulator'

const projectId: string = forEmulators ? 'demo-azro' : import.meta.env.VITE_FIREBASE_PROJECT_ID
const apiKey: string = forEmulators ? 'demo' : import.meta.env.VITE_FIREBASE_API_KEY

const app = initializeApp({ projectId, apiKey, authDomain: `${projectId}.firebaseapp.com` })
const auth = getAuth(app)
auth.languageCode = 'ms'
// Nothing is kept on the device: a change either reaches the database or fails.
const db = initializeFirestore(app, { localCache: memoryLocalCache() })

// The build drops this block from every deployed site.
if (forEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}

export const data = createDataLayer({ auth, db, clock: systemClock })
