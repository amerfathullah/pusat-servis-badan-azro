#!/usr/bin/env bash
# Saves the deployment credential outside the checkout, and stops if it is
# missing or belongs to a different Firebase project than the one being deployed.
set -euo pipefail

if [[ -z "${FIREBASE_SERVICE_ACCOUNT:-}" ]]; then
  echo "::error::The secret FIREBASE_SERVICE_ACCOUNT is not set for this environment. See README.md."
  exit 1
fi

(umask 077 && printf '%s' "$FIREBASE_SERVICE_ACCOUNT" > "$GOOGLE_APPLICATION_CREDENTIALS")

if ! node -e '
  const { readFileSync } = require("node:fs")
  const credential = JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, "utf8"))
  process.exit(credential.project_id === process.env.FIREBASE_PROJECT_ID ? 0 : 1)
' 2>/dev/null; then
  echo "::error::The credential is not valid, or does not belong to the project in FIREBASE_PROJECT_ID."
  exit 1
fi
