#!/bin/sh
set -eu
# The image's initial superuser is only used inside PostgreSQL. Give the
# migrator ownership of this database, without cluster admin privileges.
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  --set=app_user="$APP_USER" --set=app_db="$POSTGRES_DB" <<'SQL'
\getenv app_password APP_PASSWORD
CREATE ROLE :"app_user" LOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB PASSWORD :'app_password';
ALTER DATABASE :"app_db" OWNER TO :"app_user";
SQL
