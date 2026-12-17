# Midas: configuration changes (criterion 2)

Every server setting we changed from the PostgreSQL 16 default, why we changed it, and
how to check it's in effect. Anything not listed here keeps the default. The live
values come from `db/config/postgresql.conf` and `db/config/pg_hba.conf`; check them with:

```sql
SELECT name, setting, unit, source FROM pg_settings WHERE source = 'configuration file' ORDER BY name;
```

## postgresql.conf

| Area | Setting | Default | Midas | Why |
|---|---|---|---|---|
| Connections | `listen_addresses` | `localhost` | `*` | Listens on all interfaces **inside the container** only. Exposure to the outside is controlled by Docker (published on `DB_BIND_IP`, default 127.0.0.1) and the Windows Firewall. |
| | `max_connections` | 100 | 50 | A few app pools and admin tools need far fewer than 100; fewer slots leave more memory per connection. |
| | `idle_in_transaction_session_timeout` | 0 (off) | 5min | A client that opens a transaction and walks away holds locks on wallets; this cuts it off. |
| | `statement_timeout` | 0 (off) | 60s | Stops runaway queries before they exhaust the server. |
| Authentication | `password_encryption` | scram-sha-256 | scram-sha-256 | Already the PG16 default; stated explicitly so it can't silently drop to MD5. |
| TLS | `ssl` | off | on | Encrypts every network connection (criterion 5). |
| | `ssl_cert_file`, `ssl_key_file`, `ssl_ca_file` | `server.crt` / `server.key` / none | `/etc/ssl/midas/...` | Our own CA and server certificate (`db/scripts/gen-certs.sh`), so clients can use `verify-full`. |
| | `ssl_min_protocol_version` | TLSv1.2 | TLSv1.2 | Stated explicitly: refuse TLS 1.0/1.1. |
| Memory | `shared_buffers` | 128MB | 1GB | Keeps the hot part of the ~1M-row ledger in memory (host has 32 GB, shared with other work). |
| | `effective_cache_size` | 4GB | 3GB | Planner hint matched to what the container realistically gets. |
| | `work_mem` | 4MB | 16MB | Reports (daily totals, admin lists) sort and hash in memory instead of on disk. |
| | `maintenance_work_mem` | 64MB | 256MB | Faster VACUUM and index builds on the big tables. |
| WAL / backups | `wal_level` | replica | replica | Stated explicitly because `pg_basebackup` and WAL archiving depend on it. |
| | `archive_mode` | off | on | Copies every finished WAL file to `/backups/wal`: the log-based backup that allows point-in-time recovery. |
| | `archive_command` | (empty) | `test ! -f ... && cp ...` | Never overwrites an archived file. |
| | `archive_timeout` | 0 (off) | 300s | Forces a WAL switch at least every 5 minutes, so at most 5 minutes of changes are unarchived (RPO target: 15 min). |
| Extensions | `shared_preload_libraries` | (empty) | `pg_stat_statements,pgaudit,pg_cron` | Query statistics (criterion 8), audit logging (criterion 7), scheduled jobs (criterion 2). |
| | `cron.database_name` | postgres | midas | pg_cron's jobs live in the Midas database. |
| | `cron.timezone` | GMT | Asia/Manila | Job times are local time. |
| | `cron.use_background_workers` | off | on | Jobs run inside the server instead of logging in over the network, which would need a stored password. |
| | `pg_stat_statements.track` | top | all | Also counts statements run inside functions (all money movement is in functions). |
| Logging | `logging_collector` | off | on | Writes logs to daily files in `$PGDATA/log`. |
| | `log_filename` / `log_rotation_age` | `postgresql-%Y-%m-%d_%H%M%S.log` / 1d | `postgresql-%Y-%m-%d.log` / 1d | One file per day, easy to find. |
| | `log_line_prefix` | `%m [%p] ` | `%m [%p] %q%u@%d from %h app=%a ` | Every line shows who, which database, from where and which app. |
| | `log_connections`, `log_disconnections` | off | on | Record every login and logout (failed logins are always logged). |
| | `log_statement` | none | ddl | Record every schema change. |
| | `log_min_duration_statement` | -1 (off) | 500ms | Slow-query log for tuning (criterion 8). |
| | `log_lock_waits` | off | on | Logs lock waits, which shows up in the concurrency demo. |
| | `log_parameter_max_length` | -1 (all) | 0 | Bind-parameter values are never written to the log; the app sends the column-encryption key as a parameter. |
| | `pgaudit.log` | none | role, ddl | Logs privilege changes and schema changes for every session. |
| | `pgaudit.log_relation` | off | on | One log line per table touched. |
| | `pgaudit.role` | (empty) | midas_pgaudit | Object auditing: reads/changes of `users`, `wallets` and changes to `audit_log` are logged. |
| Time | `timezone`, `log_timezone` | GMT | Asia/Manila | Times in the app and the logs match local time. |

## Per-table settings (migration 007)

| Table | Setting | Default | Midas | Why |
|---|---|---|---|---|
| `ledger_entries` | `autovacuum_vacuum_insert_scale_factor` | 0.2 | 0.02 | Insert-only table: vacuum after 2% new rows instead of 20%, keeping the visibility map current for index-only scans. |
| | `autovacuum_analyze_scale_factor` | 0.1 | 0.02 | Fresher planner statistics on the biggest table. |
| `audit_log` | both of the above | 0.2 / 0.1 | 0.05 / 0.05 | Same reason; grows with every change. |
| `transactions` | `autovacuum_analyze_scale_factor` | 0.1 | 0.02 | Reversals update rows; keep statistics fresh. |

## pg_hba.conf (who may connect, and how)

| Default (official image) | Midas | Why |
|---|---|---|
| `host all all all scram-sha-256` (any address, TLS optional) | `hostssl ... scram-sha-256`, then `host ... reject` | TLS is required for every network connection; non-TLS attempts are refused. |
| `local all all trust` | `local all postgres peer`, `local all all scram-sha-256` | Only the `postgres` OS user inside the container gets password-free access to the socket; everyone else needs a password. |

## Container (docker-compose.yml)

| Setting | Value | Why |
|---|---|---|
| `initdb --data-checksums` | on | Detects silent disk corruption on every page read (off by default). |
| Port publishing | `${DB_BIND_IP:-127.0.0.1}:${DB_PORT:-5432}:5432` | By default the database is reachable only from the PC itself; group access goes through Tailscale's IP, never the open internet. |
| Secrets | `env_file: .env` (gitignored) | No password is ever written in a file tracked by Git. |

## Scheduled jobs (pg_cron)

| Job | When (Asia/Manila) | What |
|---|---|---|
| `midas-audit-anchor` | every hour at :00 | Saves the newest audit hash as an anchor. |
| `midas-audit-verify` | every hour at :05 | Re-checks the whole audit hash chain; result shown on the admin dashboard. |
| `midas-nightly-vacuum` | 02:30 daily | `VACUUM (ANALYZE)` on the main tables. |
| `midas-nightly-integrity` | 03:00 daily | Ledger integrity check: no unbalanced transactions, no negative customer wallets, ledger total = 0. |
| `midas-weekly-cron-cleanup` | 03:30 Sundays | Keeps two weeks of job history. |

Check them: `SELECT * FROM maintenance_status;`
