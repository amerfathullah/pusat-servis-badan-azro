import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { loadLocalData, LOCAL_PEMILIK } from './local-data.ts'

process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
await loadLocalData(getFirestore(initializeApp({ projectId: 'demo-azro' })))
console.log(`Local data loaded. Sign in as ${LOCAL_PEMILIK}.`)
