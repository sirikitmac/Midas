# Midas Database Documentation
 
ITD 104 Database Administration and Security, Final Project
 
This document contains the entity-relationship diagram, the data dictionary and the privilege matrix for the Midas database (PostgreSQL 16). The definitions come from the migration scripts in `db/migrations/`.
 
**Conventions**
 
- Money is stored as `bigint` centavos (PHP 1.00 = 100).
- Primary keys are `bigint GENERATED ALWAYS AS IDENTITY`.
- All tables, views and functions are owned by `midas_owner`, a role that cannot log in.
 
**Contents**
 
1. Entity-relationship diagram
2. Data dictionary
3. Privilege matrix
 
---
 
## 1. Entity-Relationship Diagram
 
### 1.1 Core model
 
```mermaid
erDiagram
  users ||--o{ wallets : "owns"
  users ||--o{ transactions : "created_by"
  users ||--o{ pii_reveals : "revealed_by"
  users ||--o{ pii_reveals : "subject (user_id)"
  transactions ||--|{ ledger_entries : "has 2 or more"
  wallets ||--o{ ledger_entries : "posted to"
  transactions |o--o| transactions : "reverses_id"
 
  users {
    bigint id PK
    text email UK
    text full_name
    text password_hash
    text role
    text status
    int failed_logins
    timestamptz created_at
    timestamptz last_login_at
    bytea mobile_enc
    text mobile_last4
  }
  wallets {
    bigint id PK
    bigint user_id FK
    text name
    text wallet_type
    text wallet_no UK
    text status
    timestamptz created_at
  }
  transactions {
    bigint id PK
    text kind
    text status
    text note
    bigint created_by FK
    text idempotency_key
    bigint reverses_id FK
    timestamptz created_at
  }
  ledger_entries {
    bigint id PK
    bigint transaction_id FK
    bigint wallet_id FK
    bigint amount
    timestamptz created_at
  }
  pii_reveals {
    bigint id PK
    timestamptz revealed_at
    bigint revealed_by FK
    bigint user_id FK
    text field
    text reason
  }
```
 
### 1.2 Audit and operations tables
 
These tables are related by value rather than by foreign key: an audit row refers to a row in any audited table, so a single foreign key cannot express the link, and the audit log must keep its history independent of the tables it describes.
 
```mermaid
erDiagram
  audit_log ||--|| audit_head : "head holds newest hash"
  audit_log ||--o{ audit_anchors : "anchor copies a hash"
  audit_log ||--o{ audit_verifications : "chain check results"
 
  audit_log {
    bigint id PK
    timestamptz occurred_at
    text db_user
    bigint app_user_id
    inet client_addr
    text action
    text table_name
    bigint row_id
    jsonb old_data
    jsonb new_data
    text prev_hash
    text row_hash
  }
  audit_head {
    boolean singleton PK
    bigint last_id
    text last_hash
  }
  audit_anchors {
    bigint id PK
    timestamptz anchored_at
    bigint last_id
    text last_hash
  }
  audit_verifications {
    bigint id PK
    timestamptz checked_at
    bigint rows_checked
    boolean ok
    bigint broken_at_id
    text problem
  }
  integrity_checks {
    bigint id PK
    timestamptz checked_at
    bigint unbalanced_transactions
    bigint negative_customer_wallets
    bigint ledger_total
    boolean ok
  }
  schema_migrations {
    text name PK
    timestamptz applied_at
  }
```
 
### 1.3 Relationships
 
| Parent | Child | Cardinality | Foreign key | Meaning |
|---|---|---|---|---|
| `users` | `wallets` | 1 to 0..many | `wallets.user_id` | A user owns several wallets. The `system` user owns the cash vault. |
| `users` | `transactions` | 1 to 0..many | `transactions.created_by` | The user who initiated the transaction. |
| `transactions` | `ledger_entries` | 1 to 2..many | `ledger_entries.transaction_id` | Each transaction has at least two entries that sum to zero, checked at COMMIT. |
| `wallets` | `ledger_entries` | 1 to 0..many | `ledger_entries.wallet_id` | The wallet an entry moves money into or out of. |
| `transactions` | `transactions` | 1 to 0..1 | `transactions.reverses_id` | A reversal points to the transaction it undoes. Only reversals set this column. |
| `users` | `pii_reveals` | 1 to 0..many (twice) | `revealed_by`, `user_id` | The admin who decrypted a mobile number, and the user it belongs to. |
 
---
 
## 2. Data Dictionary
 
Key: **PK** primary key, **FK** foreign key, **UK** unique, **NN** not null.
 
### 2.1 users
 
People who use Midas (customers, cashiers and admins) and the system treasury.
 
| Column | Type | Keys | Default | Constraint | Description |
|---|---|---|---|---|---|
| `id` | bigint | PK | identity | | User id. Also the value the application sets as `app.user_id`. |
| `email` | text | NN, UK | | `users_email_format`; unique index on `lower(email)` | Login name, unique regardless of letter case. |
| `full_name` | text | NN | | `users_full_name_not_blank` | Display name. |
| `password_hash` | text | NN | | `users_password_is_hashed` (bcrypt or Argon2 prefix only) | One-way password hash. No application role can read it. |
| `role` | text | NN | `'customer'` | `users_role_valid`: customer, cashier, admin, system | Application role. |
| `status` | text | NN | `'active'` | `users_status_valid`: active, locked, disabled | Account state. Set to `locked` after 5 failed sign-ins. |
| `failed_logins` | integer | NN | `0` | `users_failed_logins_not_negative` | Consecutive failed sign-ins. |
| `created_at` | timestamptz | NN | `now()` | | Creation time. |
| `last_login_at` | timestamptz | | | | Last successful sign-in (migration 013). |
| `mobile_enc` | bytea | | | | Mobile number encrypted with `pgp_sym_encrypt` (AES-256). The key is never stored in the database (migration 008). |
| `mobile_last4` | text | | | `users_mobile_last4_format` (four digits) | Last four digits in plain text, for display. |
 
### 2.2 wallets
 
A user's wallets. A balance is not stored; it is the sum of the wallet's ledger entries.
 
| Column | Type | Keys | Default | Constraint | Description |
|---|---|---|---|---|---|
| `id` | bigint | PK | identity | | Wallet id. |
| `user_id` | bigint | NN, FK to `users.id` | | | Owner. |
| `name` | text | NN | | `wallets_name_not_blank`; unique with `user_id` (`wallets_user_name_key`) | Wallet name, unique per user. |
| `wallet_type` | text | NN | | `wallets_type_valid`: spending, savings, budget, system | Kind of wallet. |
| `wallet_no` | text | NN, UK | `'MD-'` plus sequence | `wallets_wallet_no_format` (`MD-` and 10 digits) | Public wallet number. |
| `status` | text | NN | `'active'` | `wallets_status_valid`: active, frozen, closed | Wallet state. |
| `created_at` | timestamptz | NN | `now()` | | Creation time. |
 
### 2.3 transactions
 
One row per money movement. The amounts are in `ledger_entries`.
 
| Column | Type | Keys | Default | Constraint | Description |
|---|---|---|---|---|---|
| `id` | bigint | PK | identity | | Transaction id. |
| `kind` | text | NN | | `transactions_kind_valid`: transfer, cash_in, cash_out, reversal | Type of movement. |
| `status` | text | NN | `'posted'` | `transactions_status_valid`: posted, reversed | Becomes `reversed` when the transaction is undone. |
| `note` | text | | | `transactions_note_length` (140 characters or fewer) | Free-text note. |
| `created_by` | bigint | NN, FK to `users.id` | | | User who initiated the transaction. |
| `idempotency_key` | text | NN | | `transactions_idempotency_key_length` (8 to 100); unique with `created_by` | Sent with each request so a double click or retry posts only once. |
| `reverses_id` | bigint | FK to `transactions.id` | | `transactions_reversal_link`: set if and only if `kind = 'reversal'` | The transaction this reversal undoes. |
| `created_at` | timestamptz | NN | `now()` | | Posting time. |
 
### 2.4 ledger_entries
 
The double-entry ledger and the source of truth for every balance. Rows are append-only.
 
| Column | Type | Keys | Default | Constraint | Description |
|---|---|---|---|---|---|
| `id` | bigint | PK | identity | | Entry id. |
| `transaction_id` | bigint | NN, FK to `transactions.id` | | Deferred trigger `ledger_entries_balanced`: at least 2 entries per transaction, summing to 0 at COMMIT | Parent transaction. |
| `wallet_id` | bigint | NN, FK to `wallets.id` | | | Wallet affected. |
| `amount` | bigint | NN | | `ledger_entries_amount_not_zero` | Centavos. Negative is money out (debit); positive is money in (credit). |
| `created_at` | timestamptz | NN | `now()` | | Posting time. |
 
Triggers `ledger_entries_append_only` and `ledger_entries_no_truncate` block UPDATE, DELETE and TRUNCATE. Mistakes are corrected with a reversal transaction.
 
### 2.5 pii_reveals
 
A record of every decryption of personal data. Each insert is also written to `audit_log`.
 
| Column | Type | Keys | Default | Constraint | Description |
|---|---|---|---|---|---|
| `id` | bigint | PK | identity | | Record id. |
| `revealed_at` | timestamptz | NN | `now()` | | Time of the reveal. |
| `revealed_by` | bigint | NN, FK to `users.id` | | | Admin who decrypted the value. |
| `user_id` | bigint | NN, FK to `users.id` | | | User the data belongs to. |
| `field` | text | NN | | | Field that was decrypted. |
| `reason` | text | NN | | `pii_reveals_reason_not_blank` (5 characters or more) | Stated reason. |
 
### 2.6 audit_log
 
The SHA-256 hash chain of every change to `users`, `wallets`, `transactions`, `ledger_entries` and `pii_reveals`. Append-only for every role.
 
| Column | Type | Keys | Default | Constraint | Description |
|---|---|---|---|---|---|
| `id` | bigint | PK | identity | | Position in the chain. |
| `occurred_at` | timestamptz | NN | `clock_timestamp()` | | Time of the change. |
| `db_user` | text | NN | | | PostgreSQL login that made the change. |
| `app_user_id` | bigint | | | | Midas user from `app.user_id`, when the application set it. |
| `client_addr` | inet | | | | Address the connection came from. |
| `action` | text | NN | | `audit_log_action_valid`: INSERT, UPDATE, DELETE | Type of change. |
| `table_name` | text | NN | | | Table that changed. |
| `row_id` | bigint | | | | Id of the changed row. |
| `old_data` | jsonb | | | Password hashes and ciphertext are redacted | Row before the change. |
| `new_data` | jsonb | | | Password hashes and ciphertext are redacted | Row after the change. |
| `prev_hash` | text | NN | | `audit_log_prev_hash_format` (64 hex characters) | Hash of the previous row. |
| `row_hash` | text | NN | | `audit_log_row_hash_format` (64 hex characters) | `sha256(prev_hash` plus this row's contents`)`. |
 
Indexes: `audit_log_table_row_idx` on (`table_name`, `row_id`); `audit_log_app_user_idx` on (`app_user_id`, `occurred_at DESC`).
 
### 2.7 audit_head
 
A single row holding the newest hash. Every audited change locks it, which puts audit rows in one strict order.
 
| Column | Type | Keys | Constraint | Description |
|---|---|---|---|---|
| `singleton` | boolean | PK, default `true` | `audit_head_one_row` | Guarantees one row. |
| `last_id` | bigint | NN | | Id of the newest audit row. |
| `last_hash` | text | NN | | Its `row_hash`. |
 
### 2.8 audit_anchors
 
Copies of the head hash taken hourly by pg_cron. `scripts/anchor-audit.sh` also saves each anchor outside the database.
 
| Column | Type | Keys | Default | Description |
|---|---|---|---|---|
| `id` | bigint | PK | identity | Anchor id. |
| `anchored_at` | timestamptz | NN | `now()` | Time the anchor was taken. |
| `last_id` | bigint | NN | | Audit row id at that moment. |
| `last_hash` | text | NN | | Hash at that moment. |
 
### 2.9 audit_verifications
 
Results of the scheduled chain checks, shown on the admin dashboard.
 
| Column | Type | Keys | Default | Description |
|---|---|---|---|---|
| `id` | bigint | PK | identity | Check id. |
| `checked_at` | timestamptz | NN | `now()` | Time of the check. |
| `rows_checked` | bigint | NN | | Number of rows verified. |
| `ok` | boolean | NN | | Whether the chain is intact. |
| `broken_at_id` | bigint | | | First broken row, if any. |
| `problem` | text | | | Description of the problem. |
 
### 2.10 integrity_checks
 
Results of the nightly ledger integrity check.
 
| Column | Type | Keys | Default | Description |
|---|---|---|---|---|
| `id` | bigint | PK | identity | Check id. |
| `checked_at` | timestamptz | NN | `now()` | Time of the check. |
| `unbalanced_transactions` | bigint | NN | | Must be 0. |
| `negative_customer_wallets` | bigint | NN | | Must be 0. |
| `ledger_total` | bigint | NN | | Must be 0, because money is only moved, never created. |
| `ok` | boolean | NN | | Overall result. |
 
### 2.11 schema_migrations
 
| Column | Type | Keys | Default | Description |
|---|---|---|---|---|
| `name` | text | PK | | Migration name, for example `002_schema`. |
| `applied_at` | timestamptz | NN | `now()` | Time the migration was applied. |
 
### 2.12 Views
 
| View | Type | Purpose |
|---|---|---|
| `wallet_balances` | view (`security_invoker`) | Balance of each wallet, calculated as the sum of its ledger entries. The caller's row-level security still applies. |
| `daily_transaction_volume` | materialized view | Transaction count and amount moved per day and kind. Refreshed concurrently every 15 minutes by pg_cron. Unique index on (`day`, `kind`). |
| `maintenance_status` | view | Status of the scheduled maintenance jobs. |
 
### 2.13 Indexes
 
Besides the primary keys and unique constraints above:
 
| Index | Table | Columns | Purpose |
|---|---|---|---|
| `users_email_lower_key` | `users` | `lower(email)`, unique | Case-insensitive unique login. |
| `ledger_entries_transaction_id_idx` | `ledger_entries` | `transaction_id` | Balance check at COMMIT. |
| `ledger_entries_wallet_created_idx` | `ledger_entries` | `wallet_id`, `created_at DESC`, includes `amount` and `transaction_id` | Wallet history and balances (migration 010). |
| `transactions_created_idx` | `transactions` | `created_at`, includes `kind` | Date-range reports (migration 010). |
| `audit_log_table_row_idx` | `audit_log` | `table_name`, `row_id` | History of one row. |
| `audit_log_app_user_idx` | `audit_log` | `app_user_id`, `occurred_at DESC` | Activity of one user. |
 
---
 
## 3. Privilege Matrix
 
Access to Midas is role-based. Privileges are granted to group roles that cannot log in, and each login account belongs to exactly one group role. The application never connects as `postgres` or as `midas_owner`.
 
PostgreSQL's default rights are removed first: all rights on the database and the `public` schema are revoked from PUBLIC, and `EXECUTE` on functions is revoked from PUBLIC, including for functions created later. Every privilege below is an explicit grant.
 
### 3.1 Roles and login accounts
 
| Role | Can log in | Purpose |
|---|---|---|
| `postgres` | Yes (superuser) | The only superuser. Administration, setup scripts and backups. |
| `midas_owner` | No | Owns all objects. Not subject to row-level security, which lets the money functions post to the ledger. |
| `midas_customer` | No | End users: view their own data and send money. |
| `midas_cashier` | No | Counter staff: look up customers, record cash in and cash out. |
| `midas_admin` | No | Administrators: view all data except secrets, lock and unlock users, reverse transactions, add users. |
| `midas_auditor` | No | Read-only audit access. |
| `midas_pgaudit` | No (no members) | Marker role. pgaudit logs every use of the privileges granted to it. |
 
| Login account | Member of | Connection limit | Expires | Used by |
|---|---|---|---|---|
| `midas_customer_app` | `midas_customer` | 20 | 2027-06-30 | Web application: customer screens and sign-in |
| `midas_cashier_app` | `midas_cashier` | 10 | 2027-06-30 | Web application: cashier screens |
| `midas_admin_app` | `midas_admin` | 5 | 2027-06-30 | Web application: admin screens |
| `midas_auditor_user` | `midas_auditor` | 3 | 2027-06-30 | Read-only checks in pgAdmin |
 
### 3.2 Tables, views and columns
 
Legend: **S** SELECT, **U** UPDATE, **-** no access. "Own" means row-level security (section 3.4) limits the rows to the signed-in user.
 
| Object | customer | cashier | admin | auditor | Notes |
|---|---|---|---|---|---|
| `users`: `id`, `email`, `full_name`, `role`, `status` | S (own row) | S (all rows) | S (all rows) | - | |
| `users`: `created_at` | S (own row) | - | S | - | |
| `users`: `failed_logins` | - | - | S | - | |
| `users`: `mobile_last4`, `last_login_at` | S (own row) | S | S | - | |
| `users`: update `status`, `failed_logins` | - | - | U | - | Only rows where `role <> 'system'`. |
| `users`: `password_hash` | - | - | - | - | No role can read it. |
| `users`: `mobile_enc` | - | - | - | - | No role can read it. Decrypted only by `reveal_mobile()`. |
| `wallets` | S (own) | S | S | - | |
| `transactions` | S (own) | - | S | S | |
| `ledger_entries` | S (own) | S | S | S | No role can INSERT, UPDATE or DELETE. Rows are written only by the money functions. |
| `wallet_balances` | S (own) | S | S | - | `security_invoker` view. |
| `pii_reveals` | - | - | S | S | |
| `audit_log` | - | - | S | S | Append-only. |
| `audit_anchors` | - | - | S | S | |
| `audit_verifications` | - | - | S | S | |
| `audit_head` | - | - | - | - | Written only by the audit trigger. |
| `integrity_checks` | - | - | S | S | |
| `daily_transaction_volume` | - | - | S | S | |
| `pg_stat_statements`, `pg_stat_statements_info` | - | - | S | S | Revoked from PUBLIC (migration 009). |
| `maintenance_status` | - | - | - | - | Superuser only. |
| `schema_migrations` | - | - | - | - | Owner only. |
 
### 3.3 Functions
 
Legend: **X** EXECUTE, **-** no access.
 
| Function | customer | cashier | admin | auditor | Purpose |
|---|---|---|---|---|---|
| `app_user_id()` | X | X | X | X | Returns the current application user for row-level security. |
| `get_login(text)` | X | X | X | - | Fetches the password hash for sign-in. |
| `record_login(text, boolean)` | X | X | X | - | Counts failed sign-ins, locks after 5, records the last login. |
| `transfer(...)` | X | - | - | - | Sends money between wallets. |
| `lookup_recipient(text)` | X | - | - | - | Finds a recipient's wallet by email. |
| `my_activity(integer, bigint)` | X | - | - | - | Lists the caller's activity. |
| `my_recent_recipients(integer)` | X | - | - | - | Lists the caller's recent recipients. |
| `set_my_mobile(text, text)` | X | - | - | - | Stores the caller's mobile number, encrypted. |
| `cash_in(...)` | - | X | - | - | Records a cash deposit. |
| `cash_out(...)` | - | X | - | - | Records a cash withdrawal. |
| `reverse_transaction(bigint, text, text)` | - | - | X | - | Posts a reversal. A reason is required. |
| `reveal_mobile(bigint, text, text)` | - | - | X | - | Decrypts a mobile number. A reason is required and the reveal is logged. |
| `admin_create_user(...)` | - | - | X | - | Adds a user from a bcrypt hash. |
| `record_integrity_check()` | - | - | X | - | Runs and stores the ledger integrity check. |
| `record_audit_verification()` | - | - | X | - | Runs and stores an audit-chain check. |
| `verify_audit_chain()` | - | - | X | X | Recomputes the whole hash chain. |
| `verify_audit_anchor(bigint, text)` | - | - | - | X | Compares a saved anchor with the audit log. |
| `take_audit_anchor()` | - | - | - | - | Run by pg_cron and `anchor-audit.sh`. |
| `audit_capture()`, `audit_row_hash()`, `forbid_*()`, `check_transaction_balanced()`, `encrypt_mobile()` | - | - | - | - | Internal. `EXECUTE` revoked from PUBLIC. |
| `pgp_sym_encrypt()`, `pgp_sym_decrypt()` | - | - | - | - | Granted to `midas_owner` only. |
 
The money functions (`transfer`, `cash_in`, `cash_out`, `reverse_transaction`) are `SECURITY DEFINER` with a fixed `search_path`. Each one also checks that the caller holds the correct application role and has an active account.
 
### 3.4 Row-level security policies
 
Row-level security is enabled on `users`, `wallets`, `transactions` and `ledger_entries`. At the start of each request the application sets `app.user_id` for the current transaction only.
 
| Policy | Table | Command | Roles | Condition |
|---|---|---|---|---|
| `users_customer_self` | `users` | SELECT | customer | `id = app_user_id()` |
| `wallets_customer_own` | `wallets` | SELECT | customer | `user_id = app_user_id()` |
| `ledger_customer_own` | `ledger_entries` | SELECT | customer | The wallet belongs to `app_user_id()`. |
| `transactions_customer_own` | `transactions` | SELECT | customer | The transaction has an entry in a wallet owned by `app_user_id()`. |
| `users_staff_read` | `users` | SELECT | cashier, admin | All rows |
| `users_admin_update` | `users` | UPDATE | admin | `role <> 'system'`, before and after the change |
| `wallets_staff_read` | `wallets` | SELECT | cashier, admin | All rows |
| `ledger_staff_read` | `ledger_entries` | SELECT | cashier, admin, auditor | All rows |
| `transactions_staff_read` | `transactions` | SELECT | admin, auditor | All rows |
 
### 3.5 pgaudit marker role
 
`midas_pgaudit` has no login and no members. The privileges granted to it tell pgaudit which objects to log.
 
| Object | Privilege | Effect |
|---|---|---|
| `users` | SELECT, UPDATE | Every read or change of `users` is written to the server log. |
| `wallets` | SELECT | Every read of `wallets` is written to the server log. |
| `audit_log` | UPDATE, DELETE | Any change to `audit_log` is written to the server log. |
 
### 3.6 Verification
 
Each role's allowed and denied actions are tested by `db/tests/access.sql`. The 28 checks and their results are in `docs/evidence/tests-access.txt`. Integrity rules are tested by `db/tests/constraints.sql`, with results in `docs/evidence/tests-constraints.txt`.