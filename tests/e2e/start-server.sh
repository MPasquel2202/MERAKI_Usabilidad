#!/usr/bin/env bash
set -euo pipefail

e2e_directory="$(mktemp -d -t meraki-e2e.XXXXXXXX)"
e2e_pid=
cleanup() {
  if [[ -n "$e2e_pid" ]]; then
    kill "$e2e_pid" 2>/dev/null || true
    wait "$e2e_pid" 2>/dev/null || true
  fi
  rm -r -- "$e2e_directory"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

export MERAKI_DEMO=1
export MERAKI_DB="$e2e_directory/test.sqlite"
export HOST=127.0.0.1
export PORT="$1"
export MERAKI_ORIGIN="http://$HOST:$PORT"
export MERAKI_SECURE_COOKIES=0

npm run build
node --env-file-if-exists=.env server/src/setup.ts --demo
node --env-file-if-exists=.env dist/server/index.js &
e2e_pid=$!
wait "$e2e_pid"
