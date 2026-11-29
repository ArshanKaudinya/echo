#!/bin/sh
set -u

# Without a configured secret, keep one on the secrets volume so sessions survive restarts.
if [ -z "${SESSION_SECRET:-}" ]; then
  secret_file=/data/secrets/session-secret
  if [ ! -s "$secret_file" ]; then
    (umask 077 && node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))" > "$secret_file")
  fi
  SESSION_SECRET=$(cat "$secret_file")
  export SESSION_SECRET
fi

if ! node ./migrate.cjs; then
  echo "[entrypoint] migrations failed; exiting so the app never serves a schema older than its code." >&2
  exit 1
fi
exec node ./server.js
