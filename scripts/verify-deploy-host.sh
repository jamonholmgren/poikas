#!/usr/bin/env bash
set -euo pipefail

expected='SHA256:WUumQ5UEue0k9ELoh/ppZrcc37slvajHSe13IQOh6VI'
key_scan="$(mktemp)"
trap 'rm -f "$key_scan"' EXIT
ssh-keyscan -T 10 -t ed25519 -p 22 -- "${REMOTE_HOST:?Deployment hostname is required}" > "$key_scan" 2>/dev/null
actual="$(ssh-keygen -lf "$key_scan" -E sha256 | awk '{ print $2 }')"
if [[ "$actual" != "$expected" ]]; then
  echo "The deployment host key does not match the pinned fingerprint." >&2
  exit 1
fi

install -d -m 700 "$HOME/.ssh"
install -m 600 "$key_scan" "$HOME/.ssh/known_hosts"
