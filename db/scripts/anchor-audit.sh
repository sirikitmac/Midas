#!/bin/bash
# anchor-audit.sh
# Copies the newest audit hash OUT of the database, into db/backups/audit-anchors.log on
# the host. Someone who controls the database can rewrite audit_log and audit_anchors,
# but not this file (and not the copies you print, email or timestamp). Each line is:
#   <time> <last_id> <last_hash>
#
#   docker exec -u postgres midas-db bash /scripts/anchor-audit.sh          take an anchor
#   docker exec -u postgres midas-db bash /scripts/anchor-audit.sh verify   check every saved anchor
set -euo pipefail

FILE="${BACKUP_DIR:-/backups}/audit-anchors.log"
PSQL=(psql -X -v ON_ERROR_STOP=1 -At -d midas)

if [ "${1:-}" = "verify" ]; then
  [ -s "$FILE" ] || { echo "No anchors saved yet in $FILE"; exit 0; }
  bad=0
  while read -r when id hash; do
    [ "$id" = "0" ] && continue
    ok=$("${PSQL[@]}" -c "SELECT verify_audit_anchor($id, '$hash')")
    if [ "$ok" = "t" ]; then
      echo "OK        anchor $when  row $id  ${hash:0:16}..."
    else
      echo "MISMATCH  anchor $when  row $id  ${hash:0:16}...  (history up to this row was changed)"
      bad=1
    fi
  done < "$FILE"
  exit $bad
fi

line=$("${PSQL[@]}" -F ' ' -c "SELECT to_char(anchored_at, 'YYYY-MM-DD\"T\"HH24:MI:SSOF'), last_id, last_hash FROM take_audit_anchor()")
echo "$line" >> "$FILE"
echo "Anchor saved to db/backups/audit-anchors.log: $line"
