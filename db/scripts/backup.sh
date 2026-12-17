#!/bin/bash
# backup.sh
# Takes both backup types Midas uses (criterion 6), encrypted, inside the container:
#
#   1. Physical base backup (pg_basebackup) -> /backups/base/
#      Together with the WAL files archived continuously to /backups/wal (archive_command
#      in postgresql.conf), this restores the whole server to ANY moment after the
#      backup: point-in-time recovery. This is the main backup.
#   2. Logical dump (pg_dump, custom format)  -> /backups/dump/
#      Restores one database or a single table into any PostgreSQL 16. Handy when only
#      one table was damaged.
#
# Both files are compressed and encrypted (AES-256, key derived from MIDAS_BACKUP_KEY
# with PBKDF2), with a SHA-256 checksum beside each so a damaged copy is noticed before
# a restore depends on it. /backups is db/backups on the host (gitignored); copy it
# off the PC (external drive / cloud) to survive a dead disk.
#
# Retention: the newest KEEP (default 7) of each type; WAL older than the oldest kept
# base backup is removed with pg_archivecleanup.
#
#   docker exec -u postgres midas-db bash /scripts/backup.sh
# Schedule it daily with Windows Task Scheduler (see docs/backup-recovery.md).
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/backups}"
KEEP="${KEEP:-7}"
DB="${POSTGRES_DB:-midas}"
: "${MIDAS_BACKUP_KEY:?Set MIDAS_BACKUP_KEY in db/.env, then run: docker compose up -d}"

ts=$(date +%Y%m%d-%H%M%S)
mkdir -p "$BACKUP_DIR/base" "$BACKUP_DIR/dump" "$BACKUP_DIR/wal"
encrypt() { openssl enc -aes-256-cbc -salt -pbkdf2 -iter 200000 -pass env:MIDAS_BACKUP_KEY; }
started=$(date +%s)

# --- 1. Base backup ---------------------------------------------------------------
# -Ft -D - : one tar stream to stdout (single tablespace).  -X none : WAL is not copied
# into the tar; the restore takes it from the archive, which pg_basebackup waits for.
base="$BACKUP_DIR/base/base-$ts.tar.gz.enc"
echo "[$(date +%T)] Base backup -> $(basename "$base")"
pg_basebackup -d "dbname=$DB" -D - -Ft -X none --checkpoint=fast --label="midas-$ts" -v 2> "$base.log" \
  | gzip -6 | encrypt > "$base"
# The server writes a small history file for every base backup into the WAL archive,
# naming the first WAL file the backup needs. Retention uses it below.
hist=$(grep -l "LABEL: midas-$ts\$" "$BACKUP_DIR"/wal/*.backup)
start_lsn=$(sed -n 's/^START WAL LOCATION: \([0-9A-F/]*\) .*/\1/p' "$hist")
start_wal=$(sed -n 's/^START WAL LOCATION: .*(file \([0-9A-F]*\)).*/\1/p' "$hist")
{
  echo "label=midas-$ts"
  echo "created=$(date -Iseconds)"
  echo "start_lsn=$start_lsn"
  echo "start_wal=$start_wal"
  echo "bytes=$(stat -c %s "$base")"
} > "${base%.tar.gz.enc}.info"
rm -f "$base.log"
sha256sum "$base" | sed "s#  .*/#  #" > "$base.sha256"

# --- 2. Logical dump ----------------------------------------------------------------
dump="$BACKUP_DIR/dump/midas-$ts.dump.enc"
echo "[$(date +%T)] Logical dump -> $(basename "$dump")"
pg_dump -d "$DB" -Fc -Z 6 | encrypt > "$dump"
sha256sum "$dump" | sed "s#  .*/#  #" > "$dump.sha256"

# Make the newest WAL (holding the end of this backup) reach the archive now.
psql -X -At -d "$DB" -c "SELECT pg_switch_wal()" > /dev/null

# --- 3. Retention -------------------------------------------------------------------
prune() {  # prune <dir> <pattern>: keep the newest $KEEP files and their sidecars
  ls -1t "$1"/$2 2>/dev/null | tail -n +$((KEEP + 1)) | while read -r f; do
    rm -f "$f" "$f.sha256" "${f%.tar.gz.enc}.info"
    echo "Removed old backup $(basename "$f")"
  done
}
prune "$BACKUP_DIR/base" 'base-*.tar.gz.enc'
prune "$BACKUP_DIR/dump" 'midas-*.dump.enc'
oldest_info=$(ls -1t "$BACKUP_DIR"/base/base-*.info | tail -1)
oldest_wal=$(sed -n 's/^start_wal=//p' "$oldest_info")
if [ -n "$oldest_wal" ]; then
  pg_archivecleanup "$BACKUP_DIR/wal" "$oldest_wal"
fi

echo
echo "Backup finished in $(( $(date +%s) - started ))s"
printf '  %-40s %s\n' "$(basename "$base")" "$(du -h "$base" | cut -f1)" \
                       "$(basename "$dump")" "$(du -h "$dump" | cut -f1)"
echo "  WAL archive: $(ls "$BACKUP_DIR/wal" | grep -c '^[0-9A-F]\{24\}$') segments, oldest needed: $oldest_wal"
echo "  Kept: $(ls "$BACKUP_DIR"/base/base-*.tar.gz.enc | wc -l) base backups, $(ls "$BACKUP_DIR"/dump/*.dump.enc | wc -l) dumps"
