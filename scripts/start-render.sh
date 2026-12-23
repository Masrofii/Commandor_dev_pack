#!/bin/sh
# Single-port hosting (Render): API stays internal on 3000 (Next rewrites
# /api/* to 127.0.0.1:3000), dashboard serves the public $PORT.
set -u
cd "$(dirname "$0")/.." || exit 1

PUBLIC_PORT="${PORT:-3001}"
if [ "$PUBLIC_PORT" = "3000" ]; then
  PUBLIC_PORT=3001
fi

# Persistent-disk paths may not exist on first boot.
mkdir -p data uploads backups logs exports storage \
  "$(dirname "${DATABASE_PATH:-./data/app.db}")" \
  "${UPLOAD_DIR:-./uploads}" "${BACKUP_DIR:-./backups}" \
  "${LOG_DIR:-./logs}" "${APP_DEPLOY_DIR:-./data/apps}" 2>/dev/null || true

PORT=3000 WEB_PORT="$PUBLIC_PORT" node server.js &
API_PID=$!

cd web || exit 1
./node_modules/.bin/next start -p "$PUBLIC_PORT" -H 0.0.0.0 &
WEB_PID=$!
cd ..

shutdown() {
  kill -TERM "$API_PID" "$WEB_PID" 2>/dev/null || true
  wait "$API_PID" 2>/dev/null
  wait "$WEB_PID" 2>/dev/null
  exit 0
}
trap shutdown TERM INT

# Exit (so the host restarts us) if either process dies.
while kill -0 "$API_PID" 2>/dev/null && kill -0 "$WEB_PID" 2>/dev/null; do
  sleep 2
done
echo "start-render: a child process exited, shutting down" >&2
kill -TERM "$API_PID" "$WEB_PID" 2>/dev/null || true
wait "$API_PID" 2>/dev/null
wait "$WEB_PID" 2>/dev/null
exit 1
