#!/usr/bin/env bash
# Applies every migration to a throwaway PostgreSQL database, then runs the SQL
# assertions in supabase/tests. Exits non-zero on the first failure.
#
#   PGHOST set   -> use that server; nothing is started or stopped.
#   PGHOST unset -> create a temporary cluster on PGPORT (default 55432).
#   DB_PRE_007_FIXTURE=path
#                -> apply migrations before 20261204000008_007_owner_member_roles.sql,
#                   then this fixture, then the remaining migrations.
#
# staged_*.sql tests only run when DB_PRE_007_FIXTURE is set, because they
# assert the result of migrating pre-existing rows.
#
#   --force      allow destructive migrations against a non-test database name.
#                Temporary clusters started by this script never need it.
set -euo pipefail

FORCE=0
for arg in "$@"; do
  case "$arg" in
    --force) FORCE=1 ;;
    -h|--help)
      cat <<'EOF'
Usage: scripts/db-test.sh [--force]

Applies migrations and runs the SQL assertions against PGDATABASE.
When PGHOST points at an existing server, PGDATABASE must look like a test
database (for example kirafin_test) or --force must be passed.
EOF
      exit 0
      ;;
    *)
      printf 'FATAL: unknown argument: %s\n' "$arg" >&2
      exit 2
      ;;
  esac
done

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MIGRATIONS="$ROOT/supabase/migrations"
TESTS="$ROOT/supabase/tests"
SHIM="$TESTS/shim/supabase.sql"
SPLIT_MIGRATION="20261204000008_007_owner_member_roles.sql"

: "${PGPORT:=55432}"
: "${PGUSER:=postgres}"
: "${PGDATABASE:=postgres}"
export PGPORT PGUSER PGDATABASE

PG_BIN=""
pg_bin() {
  local name="$1" candidate
  if [ -n "$PG_BIN" ] && [ -x "$PG_BIN/$name" ]; then
    printf '%s\n' "$PG_BIN/$name"
    return
  fi
  if command -v "$name" >/dev/null 2>&1; then
    command -v "$name"
    return
  fi
  candidate="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
  if [ -n "$candidate" ] && [ -x "$candidate/$name" ]; then
    PG_BIN="$candidate"
    printf '%s\n' "$candidate/$name"
    return
  fi
  printf 'FATAL: %s not found. Install postgresql server binaries or set PGHOST.\n' "$name" >&2
  exit 1
}

ERR_FILE="$(mktemp "${TMPDIR:-/tmp}/kirafin-db-err.XXXXXX")"
CLUSTER_DIR=""
OWN_CLUSTER=0

stop_cluster() {
  if [ -n "$CLUSTER_DIR" ] && [ -d "$CLUSTER_DIR" ]; then
    "$(pg_bin pg_ctl)" -D "$CLUSTER_DIR" -m immediate stop >/dev/null 2>&1 || true
    rm -rf "$CLUSTER_DIR"
  fi
  rm -f "$ERR_FILE"
}
trap stop_cluster EXIT

if [ -z "${PGHOST:-}" ]; then
  if [ "$(id -u)" = "0" ]; then
    printf 'FATAL: initdb refuses to run as root. Run as a non-root user or set PGHOST.\n' >&2
    exit 1
  fi
  export PGHOST=127.0.0.1
  OWN_CLUSTER=1
  CLUSTER_DIR="$(mktemp -d "${TMPDIR:-/tmp}/kirafin-db.XXXXXX")"
  printf 'Starting temporary cluster on %s:%s\n' "$PGHOST" "$PGPORT"
  "$(pg_bin initdb)" -D "$CLUSTER_DIR" -U "$PGUSER" -A trust -E UTF8 >/dev/null
  "$(pg_bin pg_ctl)" -D "$CLUSTER_DIR" -w -t 60 \
    -o "-p $PGPORT -c listen_addresses=127.0.0.1" \
    -l "$CLUSTER_DIR/server.log" start >/dev/null
fi

psql_run() {
  psql -X -q --no-psqlrc -v ON_ERROR_STOP=1 "$@"
}

apply_migration() {
  printf 'MIGRATE  %s\n' "$(basename "$1")"
  psql_run -f "$1" >/dev/null
}

# Migrations are destructive and there is no dry run. Only touch a shared
# server when the database name is clearly a test database, unless forced.
if [ "$OWN_CLUSTER" -eq 0 ] && [ "$FORCE" -eq 0 ]; then
  DB_NAME_LOWER="$(printf '%s' "$PGDATABASE" | tr '[:upper:]' '[:lower:]')"
  case "$DB_NAME_LOWER" in
    test|test_*|*_test|tests|ci|ci_*|*_ci) ;;
    *)
      printf 'FATAL: refusing destructive migrations against database "%s" on %s.\n' \
        "$PGDATABASE" "$PGHOST" >&2
      printf 'Use a test database name (for example kirafin_test) or pass --force.\n' >&2
      exit 1
      ;;
  esac
fi

printf 'SHIM     %s\n' "$(basename "$SHIM")"
psql_run -f "$SHIM" >/dev/null

mapfile -t MIGRATION_FILES < <(find "$MIGRATIONS" -maxdepth 1 -name '*.sql' -type f | sort -V)
if [ "${#MIGRATION_FILES[@]}" -eq 0 ]; then
  printf 'FATAL: no migrations found in %s\n' "$MIGRATIONS" >&2
  exit 1
fi

if [ -n "${DB_PRE_007_FIXTURE:-}" ]; then
  BEFORE=()
  AFTER=()
  SEEN_SPLIT=0
  for file in "${MIGRATION_FILES[@]}"; do
    if [ "$(basename "$file")" = "$SPLIT_MIGRATION" ]; then
      SEEN_SPLIT=1
    fi
    if [ "$SEEN_SPLIT" -eq 0 ]; then
      BEFORE+=("$file")
    else
      AFTER+=("$file")
    fi
  done
  if [ "$SEEN_SPLIT" -eq 0 ]; then
    printf 'FATAL: %s not found; cannot stage the pre-007 fixture.\n' "$SPLIT_MIGRATION" >&2
    exit 1
  fi
  for file in ${BEFORE[@]+"${BEFORE[@]}"}; do apply_migration "$file"; done
  printf 'FIXTURE  %s\n' "$(basename "$DB_PRE_007_FIXTURE")"
  psql_run -f "$DB_PRE_007_FIXTURE" >/dev/null
  for file in ${AFTER[@]+"${AFTER[@]}"}; do apply_migration "$file"; done
else
  for file in "${MIGRATION_FILES[@]}"; do apply_migration "$file"; done
fi

run_test() {
  local name
  name="$(basename "$1")"
  if psql_run -f "$1" >/dev/null 2>"$ERR_FILE"; then
    printf 'PASS     %s\n' "$name"
    return 0
  fi
  printf 'FAIL     %s\n' "$name" >&2
  cat "$ERR_FILE" >&2
  exit 1
}

for file in "$TESTS"/*.sql; do
  [ -e "$file" ] || continue
  case "$(basename "$file")" in
    staged_*) continue ;;
  esac
  run_test "$file"
done

if [ -n "${DB_PRE_007_FIXTURE:-}" ]; then
  for file in "$TESTS"/staged_*.sql; do
    [ -e "$file" ] || continue
    run_test "$file"
  done
fi

printf 'OK       migrations and assertions passed\n'
