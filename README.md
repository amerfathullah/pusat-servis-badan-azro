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

Dependabot opens one pull request a month with every update. It runs the checks but skips the test site, because GitHub gives it no credentials. An urgent security update may arrive on its own.

### When stored records change

Merging is the release, so make a full backup of the live records **before** merging any pull request that changes stored records, and confirm it in the pull request. Until the backup in #26 is done, no such release goes live once real data exists.

A change to stored records is any of these:

- adding, removing or renaming a stored field or collection
- giving an existing field a new meaning, unit or format
- rewriting or deleting existing records

A new screen, or new wording, that reads the same records is not.

`tests/rules/older-records.test.ts` holds records as earlier releases saved them and reads them through the current app and access rules. When a format changes, add an example of the new one beside the old ones. Never edit or remove an old one: live records may still be in that format. A new kind of record gets its own list and test there. These examples are only for the test and never reach the test site.

### Returning to the previous version

1. Open the merged pull request on GitHub and choose **Revert**. This opens a new pull request that undoes it.
2. Wait for the checks, then look at the test site.
3. Merge it. The app and the access rules go back together.
4. On each installed copy, close the app fully and open it twice. The first opening still shows the bad version while it fetches the returned one in the background, and the second shows the returned one. An app left open stays on the bad version until then.

**If the bad release already saved records in a new format,** do not revert. The older app or access rules may not accept those records. Fix the problem in a new pull request instead. Restoring a backup is the last resort, because everything entered since that backup is lost. The restore steps belong to #26.

**The Firebase console can also roll back Hosting,** but only the app. Do not rely on it to bring back the access rules, and expect the next merge to `main` to replace it.

### Secrets

Every pull request is scanned for secrets, in every commit and not only the final files. The scan prints where a finding is, never the secret. On Linux you can run it with `bash scripts/scan-secrets.sh`.

If it finds a real secret, treat it as leaked, because this repository is public. First cancel the secret where it was issued and make a new one. Then remove it from the branch's history, because deleting it in a later commit is not enough. If it is not a secret, add a narrow exception to `.gitleaks.toml`.

If the secret already reached `main`, the scan blocks every release until it is dealt with, even a revert. Once the secret is cancelled, put the fingerprint that the scan printed on a line of its own in `.gitleaksignore`. That lets through only that one finding.

### Setting up a Firebase project

Do this once for the test project and once for the live one. Never put a login email or credential in the repository, an issue or a pull request.

1. **Allowed list.** In Firestore, create the collection `akses` with the document `dibenarkan` and an array field `emel` holding the allowed Google addresses, in lowercase. The app cannot read or change it.
2. **Business name, live project only.** Create the collection `tetapan` with the document `utama` and a string field `namaPerniagaan`. The test site fills in its own.
3. **Deployment credential.** Create a service account with the roles Firebase Hosting Admin, API Keys Viewer, Firebase Rules Admin, Cloud Datastore Index Admin and Service Usage Consumer. None of these can read records, and the live credential must never be given a role that can. For the test project only, add Cloud Datastore User so that the database can be reset. Create a JSON key for it.
4. **GitHub environment.** Under Settings → Environments, create `test` or `live` with:
   - the secret `FIREBASE_SERVICE_ACCOUNT`: the whole JSON key
   - the variables `FIREBASE_PROJECT_ID` and `FIREBASE_API_KEY`: from the web app under Project settings in Firebase. Both are public by design.

   Limit `live` to the `main` branch.
