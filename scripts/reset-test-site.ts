import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { resetTestData } from './test-data.ts'

// Run by the test site deployment only. The credential belongs to the test
// project and has no access to the live one.
const projectId = process.env.FIREBASE_PROJECT_ID
if (!projectId) throw new Error('FIREBASE_PROJECT_ID is not set.')

await resetTestData(getFirestore(initializeApp({ credential: applicationDefault(), projectId })))
console.log('Test database reset.')
