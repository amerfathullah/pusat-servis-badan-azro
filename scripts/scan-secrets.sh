#!/usr/bin/env bash
# Looks for secrets in every commit up to this one, so a secret that was added
# and then removed is still found. Runs on Linux x64, as the pull request checks do.
set -euo pipefail

# Dependabot cannot update these two. Take both from the same gitleaks release.
version=8.30.1
checksum=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb

cd "$(git rev-parse --show-toplevel)"

if [[ "$(git rev-parse --is-shallow-repository)" == true ]]; then
  echo "::error::The secret scan needs the full history. Check out with fetch-depth: 0."
  exit 1
fi

tools="$(mktemp -d)"
trap 'rm -rf "$tools"' EXIT
curl -sSfL --retry 3 -o "$tools/gitleaks.tar.gz" \
  "https://github.com/gitleaks/gitleaks/releases/download/v$version/gitleaks_${version}_linux_x64.tar.gz"
echo "$checksum  $tools/gitleaks.tar.gz" | sha256sum --check --quiet
tar -xzf "$tools/gitleaks.tar.gz" -C "$tools" gitleaks

# Says where a finding is, but never shows it or the email of whoever committed it.
printf '%s' '{{range .}}{{.RuleID}} in {{.File}} line {{.StartLine}}. Fingerprint: {{.Fingerprint}}{{"\n"}}{{end}}' > "$tools/finding.tmpl"

# -m also looks inside merge commits, which git log leaves out.
if ! "$tools/gitleaks" git --no-banner --no-color --redact --ignore-gitleaks-allow --log-opts="-m HEAD" \
  --report-format template --report-template "$tools/finding.tmpl" --report-path - .; then
  echo "::error::The secret scan failed. If it found a secret, treat it as leaked. See Secrets in README.md."
  exit 1
fi
