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

node ./migrate.cjs || echo "[entrypoint] migrations failed; starting the app anyway. /api/health reports the database status."
exec node ./server.js
