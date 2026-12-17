#!/bin/bash
# restore-drill.sh
# Proves the backups work (criterion 6) and measures how long a restore takes (RTO).
# It restores the newest encrypted base backup plus archived WAL into a SEPARATE server
# (port 5499, inside the container, its own folder) and checks the copy against the live
# database. The live database is never touched, except for the --pitr test transfers.
#
#   docker exec -u postgres midas-db bash /scripts/restore-drill.sh          full restore
#   docker exec -u postgres midas-db bash /scripts/restore-drill.sh --pitr   point-in-time
#
# --pitr: notes the time T, posts 3 test transfers on the live database, then restores
# to T. The copy must have the state at T: the 3 transfers must NOT be in it. This is how
# you'd undo a mistake made at a known time ("someone did X at 14:05, restore to 14:04").
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/backups}"
DB="${POSTGRES_DB:-midas}"
WORK="${RESTORE_DIR:-/tmp/midas-restore}"
SOCK="$WORK/sock"
PORT=5499
: "${MIDAS_BACKUP_KEY:?Set MIDAS_BACKUP_KEY in db/.env}"
PGBIN="${PGBIN:-$(dirname "$(command -v pg_ctl)")}"

live() { psql -X -v ON_ERROR_STOP=1 -At -d "$DB" "$@"; }
copy() { psql -X -v ON_ERROR_STOP=1 -At -h "$SOCK" -p "$PORT" -d "$DB" "$@"; }
stop_copy() { "$PGBIN/pg_ctl" -D "$WORK/data" -m fast stop > /dev/null 2>&1 || true; }
trap 'stop_copy; rm -rf "$WORK"' EXIT

base=$(ls -1t "$BACKUP_DIR"/base/base-*.tar.gz.enc 2>/dev/null | head -1)
[ -n "$base" ] || { echo "No base backup in $BACKUP_DIR/base. Run backup.sh first."; exit 1; }
echo "== Restore drill: $(basename "$base") =="
sed 's/^/   /' "${base%.tar.gz.enc}.info"

# --- Point-in-time setup -----------------------------------------------------------
target=""
if [ "${1:-}" = "--pitr" ]; then
  target=$(live -c "SELECT now()")
  before=$(live -c "SELECT count(*) FROM transactions")
  sleep 1
  andrea=$(live -c "SELECT id FROM users WHERE email = 'andrea@midas.test'")
  from=$(live -c "SELECT min(id) FROM wallets WHERE user_id = $andrea")
  to=$(live -c "SELECT min(w.id) FROM wallets w JOIN users u ON u.id = w.user_id WHERE u.email = 'juan@midas.test'")
  for i in 1 2 3; do
    live -c "BEGIN; SET LOCAL ROLE midas_customer; SELECT set_config('app.user_id', '$andrea', true);
             SELECT transfer($from, $to, 100, 'pitr-drill-$(date +%s)-$i', 'PITR drill'); COMMIT;" > /dev/null
  done
  after=$(live -c "SELECT count(*) FROM transactions")
  echo
  echo "PITR target T = $target"
  echo "   transactions at T: $before;  after 3 test transfers: $after"
fi

# Push the newest WAL into the archive so the copy can replay up to now.
live -c "SELECT pg_switch_wal()" > /dev/null
sleep 2

t0=$(date +%s.%N)

# --- 1. Verify, decrypt and unpack ---------------------------------------------------
echo
echo "[1/4] Checking the backup's SHA-256 checksum"
( cd "$(dirname "$base")" && sha256sum -c --quiet "$(basename "$base").sha256" ) && echo "      checksum OK"
rm -rf "$WORK"; mkdir -p "$WORK/data" "$SOCK"; chmod 700 "$WORK/data"
echo "[2/4] Decrypting and unpacking"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:MIDAS_BACKUP_KEY -in "$base" \
  | gunzip | tar -x -C "$WORK/data"
t1=$(date +%s.%N)

# --- 2. Recover --------------------------------------------------------------------
# recovery.signal = "replay archived WAL, then open". With a target time, stop there.
touch "$WORK/data/recovery.signal"
opts=(-c port=$PORT -c listen_addresses='' -c unix_socket_directories="$SOCK"
      -c archive_mode=off -c ssl=off
      -c shared_preload_libraries='pg_stat_statements,pgaudit'
      -c restore_command="cp $BACKUP_DIR/wal/%f %p"
      -c recovery_target_action=promote -c logging_collector=off)
# The copy's own access file: only the postgres OS user, over its private socket.
echo "local all postgres peer" > "$WORK/hba.conf"
opts+=(-c hba_file="$WORK/hba.conf")
[ -n "$target" ] && opts+=(-c recovery_target_time="$target")

echo "[3/4] Replaying archived WAL$([ -n "$target" ] && echo " up to T")"
"$PGBIN/pg_ctl" -D "$WORK/data" -l "$WORK/server.log" -w -t 600 -o "$(printf '%q ' "${opts[@]}")" start > /dev/null
until [ "$(copy -c 'SELECT NOT pg_is_in_recovery()' 2>/dev/null)" = "t" ]; do sleep 1; done
t2=$(date +%s.%N)
replayed=$(grep -c 'restored log file' "$WORK/server.log" || true)
echo "      $replayed WAL files replayed; the copy is open"

# --- 3. Compare -------------------------------------------------------------------
echo "[4/4] Comparing the restored copy with the live database"
q="SELECT (SELECT count(*) FROM users), (SELECT count(*) FROM wallets), (SELECT count(*) FROM transactions),
          (SELECT count(*) FROM ledger_entries), (SELECT COALESCE(sum(amount), 0) FROM ledger_entries),
          (SELECT count(*) FROM audit_log)"
IFS='|' read -r lu lw lt ll ls la <<< "$(live -c "$q")"
IFS='|' read -r cu cw ct cl cs ca <<< "$(copy -c "$q")"
chain=$(copy -c "SELECT CASE WHEN ok THEN 'intact (' || rows_checked || ' rows)' ELSE 'BROKEN: ' || problem END FROM verify_audit_chain()")
unbalanced=$(copy -c "SELECT count(*) FROM (SELECT 1 FROM ledger_entries GROUP BY transaction_id HAVING sum(amount) <> 0) x")
t3=$(date +%s.%N)

printf '\n      %-22s %12s %12s\n' "" "live" "restored"
printf '      %-22s %12s %12s\n' users "$lu" "$cu" wallets "$lw" "$cw" transactions "$lt" "$ct" \
       "ledger entries" "$ll" "$cl" "ledger total (must 0)" "$ls" "$cs" "audit log rows" "$la" "$ca"
echo "      restored audit chain: $chain;  unbalanced transactions: $unbalanced"

result=PASS
if [ -n "$target" ]; then
  [ "$ct" = "$before" ] && echo "      PITR: restored copy has $ct transactions = the count at T (the 3 later transfers are not in it)" \
                        || { echo "      PITR: expected $before transactions at T, got $ct"; result=FAIL; }
else
  [ "$lt" = "$ct" ] && [ "$ll" = "$cl" ] && [ "$lu" = "$cu" ] || result=FAIL
fi
[ "$cs" = "0" ] && [ "$unbalanced" = "0" ] && [[ "$chain" == intact* ]] || result=FAIL

secs() { python3 -c "print(f'{$2 - $1:.1f}')" 2>/dev/null || awk "BEGIN{printf \"%.1f\", $2 - $1}"; }
echo
echo "== Timing (RTO target: 30 min) =="
echo "   decrypt + unpack:   $(secs "$t0" "$t1") s"
echo "   WAL replay + open:  $(secs "$t1" "$t2") s"
echo "   verification:       $(secs "$t2" "$t3") s"
echo "   TOTAL restore time: $(secs "$t0" "$t3") s"
echo
echo "== Data-loss window (RPO target: 15 min) =="
live -c "SELECT '   archive_timeout = ' || current_setting('archive_timeout')
          || ';  last WAL archived ' || COALESCE(to_char(last_archived_time, 'HH24:MI:SS'), 'never')
          || ';  failed archives: ' || failed_count FROM pg_stat_archiver"
echo "   Worst case, a disk failure loses the last archive_timeout (5 min) of changes."
echo
echo "RESULT: $result"
[ "$result" = PASS ]
