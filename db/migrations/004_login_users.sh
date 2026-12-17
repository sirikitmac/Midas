#!/bin/bash
# 004_login_users.sh
# Creates the login users the app and tools connect as, one per group role.
# Passwords come from db/.env (never from a file in Git). VALID UNTIL makes them
# expire at the end of the term, so a forgotten password can't be used forever.
set -eo pipefail

: "${MIDAS_CUSTOMER_APP_PASSWORD:?Set MIDAS_CUSTOMER_APP_PASSWORD in db/.env}"
: "${MIDAS_CASHIER_APP_PASSWORD:?Set MIDAS_CASHIER_APP_PASSWORD in db/.env}"
: "${MIDAS_ADMIN_APP_PASSWORD:?Set MIDAS_ADMIN_APP_PASSWORD in db/.env}"
: "${MIDAS_AUDITOR_PASSWORD:?Set MIDAS_AUDITOR_PASSWORD in db/.env}"

psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-postgres}" --dbname "${POSTGRES_DB:-midas}" \
  -v customer_pw="$MIDAS_CUSTOMER_APP_PASSWORD" \
  -v cashier_pw="$MIDAS_CASHIER_APP_PASSWORD" \
  -v admin_pw="$MIDAS_ADMIN_APP_PASSWORD" \
  -v auditor_pw="$MIDAS_AUDITOR_PASSWORD" <<'EOSQL'
CREATE ROLE midas_customer_app LOGIN PASSWORD :'customer_pw' IN ROLE midas_customer
  CONNECTION LIMIT 20 VALID UNTIL '2027-06-30';
CREATE ROLE midas_cashier_app  LOGIN PASSWORD :'cashier_pw'  IN ROLE midas_cashier
  CONNECTION LIMIT 10 VALID UNTIL '2027-06-30';
CREATE ROLE midas_admin_app    LOGIN PASSWORD :'admin_pw'    IN ROLE midas_admin
  CONNECTION LIMIT 5  VALID UNTIL '2027-06-30';
CREATE ROLE midas_auditor_user LOGIN PASSWORD :'auditor_pw'  IN ROLE midas_auditor
  CONNECTION LIMIT 3  VALID UNTIL '2027-06-30';
EOSQL

echo "Login users created: midas_customer_app, midas_cashier_app, midas_admin_app, midas_auditor_user"
