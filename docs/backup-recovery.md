# Midas: backup and recovery (criterion 6)

## Targets

| | Target | How we meet it | Measured |
|---|---|---|---|
| **RPO** (most data we can lose) | 15 minutes | WAL is archived continuously; `archive_timeout = 300s` forces a WAL switch at least every 5 min | worst case 5 min |
| **RTO** (time to be back up) | 30 minutes | Scripted restore: decrypt, unpack, replay WAL, verify | see `docs/evidence/restore-drill.txt` |

## What we back up, and how

| Type | Tool | Where (on the PC) | When | Restores |
|---|---|---|---|---|
| Physical base backup | `pg_basebackup` (tar, gzip) | `db/backups/base/` | daily, `backup.sh` | the whole server |
| Continuous WAL archive | `archive_command` | `db/backups/wal/` | every finished WAL file, at most every 5 min | replays changes after a base backup, to any moment (PITR) |
| Logical dump | `pg_dump -Fc` | `db/backups/dump/` | daily, `backup.sh` | one database, or a single table |

- **Encrypted:** base backups and dumps are AES-256 encrypted (`openssl enc -pbkdf2`) with `MIDAS_BACKUP_KEY` from `db/.env`. A copied backup file is useless without the key. Keep a copy of the key somewhere other than the PC (a password manager).
- **Checked:** each backup has a `.sha256` file; the restore drill refuses a damaged backup.
- **Retention:** newest 7 base backups and 7 dumps; WAL older than the oldest kept base backup is removed (`pg_archivecleanup`).
- **Off the PC:** `db/backups` is on the same disk as the database. Copy it to an external drive or cloud folder weekly; a dead disk otherwise loses both.

## Commands

```powershell
# Take a backup now
docker exec -u postgres midas-db bash /scripts/backup.sh

# Restore drill: restores the newest backup into a separate server and compares it
docker exec -u postgres midas-db bash /scripts/restore-drill.sh

# Point-in-time drill: notes time T, makes 3 test transfers, restores to T
docker exec -u postgres midas-db bash /scripts/restore-drill.sh --pitr
```

Schedule the daily backup with Windows Task Scheduler (run once in PowerShell):

```powershell
$action  = New-ScheduledTaskAction -Execute "docker" -Argument "exec -u postgres midas-db bash /scripts/backup.sh"
$trigger = New-ScheduledTaskTrigger -Daily -At 1:30am
Register-ScheduledTask -TaskName "Midas daily backup" -Action $action -Trigger $trigger
```

## Recovery procedures

**1. The disk or the container's data is lost (full restore).**
1. `docker compose down`, then `docker volume rm db_midas-pgdata` (only if the old data is truly gone).
2. Decrypt and unpack the newest base backup into a new data folder:
   `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:MIDAS_BACKUP_KEY -in base-....tar.gz.enc | gunzip | tar -x -C <data folder>`
3. Create `recovery.signal` in it and set `restore_command = 'cp /backups/wal/%f %p'`.
4. Start PostgreSQL: it replays every archived WAL file, then opens.
5. Run `tests/constraints.sql`, `scripts/healthcheck.sql` and `SELECT * FROM verify_audit_chain();`.

`restore-drill.sh` does steps 2 to 5 automatically into a separate folder; it's the tested version of this procedure.

**2. A mistake at a known time** (e.g. an admin disabled every account at 14:05).
Same as above, with `recovery_target_time = '2026-12-17 14:04:00+08'`: the copy stops just before the mistake. Check it, then either switch over to it or copy the affected rows back. Proven by `restore-drill.sh --pitr`.

**3. One table damaged.** Restore it alone from the logical dump:
```bash
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:MIDAS_BACKUP_KEY -in midas-....dump.enc > /tmp/midas.dump
pg_restore -d midas_check --table=wallets /tmp/midas.dump
```

## Why a restore can be trusted

The drill doesn't just start the copy. It checks that row counts match the live database, that the ledger still sums to zero, that no transaction is unbalanced, and that the **tamper-evident audit chain is intact** in the restored copy. That last check also proves the backup carried the audit history over unchanged.
