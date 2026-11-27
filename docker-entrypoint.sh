#!/bin/sh
set -u
node ./migrate.cjs || echo "[entrypoint] migrations failed; starting the app anyway. /api/health reports the database status."
exec node ./server.js
