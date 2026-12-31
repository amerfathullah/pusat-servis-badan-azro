# pusat-servis-badan-azro
A management app for Pusat Servis Badan Azro

An installable web app in Bahasa Melayu: React and Vite, with Firebase for hosting, Google sign-in and the database. See [DESIGN.md](DESIGN.md) for how it looks and [GLOSSARY.md](GLOSSARY.md) for the words it uses.

## Working on it

You need Node 22.18 or later and Java 21 or later (for the Firebase emulators).

```sh
npm install
npx playwright install chromium   # once, for the browser tests
npm run dev                       # the app on local emulators, with invented data
npm test                          # every test
```

In `npm run dev`, choose "Add new account" in the sign-in window and use `pemilik@example.com`. Nothing reaches a real Firebase project.

| Folder | What it holds |
|---|---|
| `src/data/` | The data layer: the only code that talks to Firebase |
| `src/ui/` | Screens and styles |
| `firestore.rules` | Who may read and write. A collection without a rule is closed |
| `tests/rules/` | The data layer against the emulators, with the real access rules |
| `tests/browser/` | Journeys at phone and tablet sizes |

## Releases

`.github/workflows/ci.yml` runs type checks, lint and tests on every pull request. Those from this repository then go to the shared test site, which is emptied and filled with invented data each time. Merging to `main` releases the access rules, then the app, to the live site.

### Setting up a Firebase project

Do this once for the test project and once for the live one. Never put a login email or credential in the repository, an issue or a pull request.

1. **Allowed list.** In Firestore, create the collection `akses` with the document `dibenarkan` and an array field `emel` holding the allowed Google addresses, in lowercase. The app cannot read or change it.
2. **Business name, live project only.** Create the collection `tetapan` with the document `utama` and a string field `namaPerniagaan`. The test site fills in its own.
3. **Deployment credential.** Create a service account with the roles Firebase Hosting Admin, API Keys Viewer, Firebase Rules Admin, Cloud Datastore Index Admin and Service Usage Consumer. None of these can read records. For the test project only, add Cloud Datastore User so that the database can be reset. Create a JSON key for it.
4. **GitHub environment.** Under Settings → Environments, create `test` or `live` with:
   - the secret `FIREBASE_SERVICE_ACCOUNT`: the whole JSON key
   - the variables `FIREBASE_PROJECT_ID` and `FIREBASE_API_KEY`: from the web app under Project settings in Firebase. Both are public by design.

   Limit `live` to the `main` branch.
