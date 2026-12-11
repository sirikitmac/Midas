#!/bin/bash
# Container entrypoint. Copies the TLS certificates from the Windows bind mount into the
# container with the strict permissions PostgreSQL requires (it refuses a server.key
# that others can read, and Windows folders can't express that), then starts PostgreSQL
# through the official entrypoint with our own config files.
set -euo pipefail

SRC=/certs-src
DST=/etc/ssl/midas

if [ ! -f "$SRC/server.crt" ] || [ ! -f "$SRC/server.key" ] || [ ! -f "$SRC/ca.crt" ]; then
  echo "ERROR: TLS certificates not found in db/certs. Run the certificate step in db/README.md first." >&2
  exit 1
fi

mkdir -p "$DST"
cp "$SRC/server.crt" "$SRC/server.key" "$SRC/ca.crt" "$DST/"
chown -R postgres:postgres "$DST"
chmod 600 "$DST/server.key"
chmod 644 "$DST/server.crt" "$DST/ca.crt"

# Folder for archived WAL files (log-based backups, criterion 6)
mkdir -p /backups/wal /backups/base
chown -R postgres:postgres /backups

exec docker-entrypoint.sh postgres \
  -c config_file=/etc/postgresql/postgresql.conf \
  -c hba_file=/etc/postgresql/pg_hba.conf
