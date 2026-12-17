# Midas: hardening and encryption (criteria 4 and 5)

## How we checked

| Check | Script | Evidence |
|---|---|---|
| CIS-style configuration scan (26 checks) | `db/tests/hardening.sql` | `docs/evidence/hardening-scan.txt` |
| SQL injection against every function that takes user input | `db/tests/sqli.sql` | `docs/evidence/tests-sqli.txt` |
| Secrets in the repository and its whole Git history | `scripts/secrets-scan.sh` (detect-secrets) | `docs/evidence/secrets-scan.txt` |
| Encryption at rest and in transit | `db/tests/encryption.sql` | `docs/evidence/tests-encryption.txt` |
| Role permissions | `db/tests/access.sql` | `docs/evidence/tests-access.txt` |

## Findings and fixes

| # | Finding | Risk | Fix | Where |
|---|---|---|---|---|
| F1 | `pg_stat_statements` views readable by every role (extension default) | Any login could read the SQL other users run, mapping the schema and app queries | Revoked from PUBLIC; granted to admin and auditor only | migration 009 |
| F2 | Slow-query log would print bind-parameter values | The encryption key, sent as a parameter, could land in a log file | `log_parameter_max_length = 0` | postgresql.conf |
| F3 | pg_cron logs in over the network by default | Would need a stored superuser password, or a weaker pg_hba rule | `cron.use_background_workers = on` | postgresql.conf |
| F4 | Double-entry check ran with the caller's rights, so RLS hid half the transaction | Customer transfers failed (availability), and the check depended on who called it | Check runs as the table owner | migration 005 |
| F5 | The secrets scanner flagged `password_encryption` | False positive (a setting name) | Marked inline with an allowlist comment | postgresql.conf |

## Accepted risk

| Risk | Why we accept it | Mitigation |
|---|---|---|
| `postgres` (superuser) can log in over the network (scan check 1.5 = WARN) | pgAdmin needs an admin login for the demo and for grading | Port published on 127.0.0.1 (or the Tailscale IP) only, never the internet; TLS + SCRAM required; logins logged; every change by the superuser still lands in the tamper-evident audit log. For production: create a named DBA role and add `hostssl all postgres 0.0.0.0/0 reject` to pg_hba.conf. |

## Hardening measures in place

**Network:** TLS 1.2+ required for every network login (`hostssl`); plain connections rejected; SCRAM-SHA-256 only (no trust, md5 or password methods); port bound to 127.0.0.1 by default; groupmates connect over Tailscale (encrypted WireGuard tunnel), never a public port. On Windows, allow 5432 only from the Tailscale network:

```powershell
New-NetFirewallRule -DisplayName "Midas PostgreSQL (Tailscale only)" -Direction Inbound `
  -Protocol TCP -LocalPort 5432 -RemoteAddress 100.64.0.0/10 -Action Allow
```

**Roles:** one superuser; the object owner (`midas_owner`) can't log in; app logins have no CREATEDB/CREATEROLE/BYPASSRLS, expire on 2027-06-30 and have connection limits; default PUBLIC rights on the database, schema and functions revoked.

**Database code:** money moves only through SECURITY DEFINER functions with a pinned `search_path` (no hijacking); PUBLIC can execute none of them; row-level security on every table with customer data; the ledger and audit log are append-only.

**Limits:** `statement_timeout = 60s`, `idle_in_transaction_session_timeout = 5min`, account lock after 5 failed logins.

**Secrets:** passwords and keys only in `db/.env` (gitignored); the scan confirms none was ever committed.

## Encryption

| Data | In transit | At rest |
|---|---|---|
| All traffic | TLS 1.2/1.3, server certificate from our own CA; clients use `sslmode=verify-full` | |
| App user passwords | | bcrypt (cost 10), one-way; a `CHECK` rejects anything that isn't a bcrypt/Argon2 hash |
| Database role passwords | | SCRAM-SHA-256 |
| Mobile numbers (personal data) | | pgcrypto `pgp_sym_encrypt`, AES-256; key not in the database; only the last 4 digits in plain text; each decryption needs a reason and is written to the hash-chained audit log |
| Backups | | AES-256 (`openssl enc -pbkdf2`), key in `.env` |
| Disk | | Data checksums detect corruption; full-disk encryption is the PC owner's (BitLocker) |

**Key management:** `MIDAS_DATA_KEY` lives in `db/.env` and the app's environment, never in the database or Git. The app sends it as a bind parameter, so it never appears in SQL text, pgaudit lines or `pg_stat_statements`. Rotating it: decrypt with the old key and re-encrypt with the new key in one transaction (`UPDATE users SET mobile_enc = pgp_sym_encrypt(pgp_sym_decrypt(mobile_enc, old), new, ...)`).
