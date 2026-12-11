# Midas database server: official PostgreSQL 16 plus the extensions the project needs.
#   pgaudit  -> audit logging of role changes, DDL and sensitive-table reads (criterion 7)
#   pg_cron  -> scheduled jobs inside the database: maintenance and integrity checks (criteria 2, 9)
#   openssl  -> generates the TLS certificates (criterion 5)
# pgcrypto and pg_stat_statements already ship with PostgreSQL.
FROM postgres:16

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      postgresql-16-pgaudit \
      postgresql-16-cron \
      openssl \
 && rm -rf /var/lib/apt/lists/*

COPY scripts/start-postgres.sh /usr/local/bin/start-postgres.sh
RUN chmod +x /usr/local/bin/start-postgres.sh

ENTRYPOINT ["start-postgres.sh"]
