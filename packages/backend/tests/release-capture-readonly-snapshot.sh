#!/usr/bin/env bash
# Capture only the application schema from a source PostgreSQL database.
# The URL is entered without echo and is never printed or stored in this repository.
set -euo pipefail
umask 077

target="${1:-}"
if [[ "$target" != /private/tmp/madrasaqu-production-readonly-*.dump || -e "$target" ]]; then
  printf 'Use a new /private/tmp/madrasaqu-production-readonly-*.dump path.\n' >&2
  exit 2
fi
if ! command -v pg_dump >/dev/null || ! command -v pg_restore >/dev/null; then
  printf 'PostgreSQL pg_dump and pg_restore are required.\n' >&2
  exit 2
fi

if [[ -z "${MADRASAQU_SOURCE_DSN:-}" ]]; then
  if [[ ! -t 0 ]]; then
    printf 'Run interactively or supply MADRASAQU_SOURCE_DSN securely.\n' >&2
    exit 2
  fi
  read -r -s -p 'Paste the source PostgreSQL URL (hidden): ' MADRASAQU_SOURCE_DSN
  printf '\n'
fi
if [[ -z "$MADRASAQU_SOURCE_DSN" ]]; then
  printf 'Source URL is empty.\n' >&2
  exit 2
fi

export MADRASAQU_SOURCE_DSN
printf 'Capturing read-only public schema snapshot; wait for verification to finish...\n'
if ! python3 - "$target" <<'PY'
import os, subprocess, sys
from urllib.parse import parse_qs, unquote, urlsplit

parsed = urlsplit(os.environ['MADRASAQU_SOURCE_DSN'])
if parsed.scheme not in ('postgres', 'postgresql') or not parsed.hostname or not parsed.path.strip('/'):
    raise SystemExit('Invalid PostgreSQL URL')
env = os.environ.copy()
env.pop('MADRASAQU_SOURCE_DSN', None)
env['PGHOST'] = parsed.hostname
env['PGPORT'] = str(parsed.port or 5432)
env['PGDATABASE'] = unquote(parsed.path.lstrip('/'))
if parsed.username: env['PGUSER'] = unquote(parsed.username)
if parsed.password: env['PGPASSWORD'] = unquote(parsed.password)
sslmode = parse_qs(parsed.query).get('sslmode', [None])[0]
if sslmode: env['PGSSLMODE'] = sslmode
env['PGOPTIONS'] = '-c default_transaction_read_only=on'
result = subprocess.run(['pg_dump', '--format=custom', '--schema=public', '--no-owner',
    '--no-acl', '--no-tablespaces', '--serializable-deferrable', '--file=' + sys.argv[1]], env=env)
raise SystemExit(result.returncode)
PY
then
  rm -f -- "$target"
  printf 'Read-only snapshot failed; incomplete output removed.\n' >&2
  exit 1
fi
chmod 600 "$target"
if ! pg_restore --file=/dev/null "$target"; then
  rm -f -- "$target"
  printf 'Snapshot archive is incomplete; output removed. Retry with a new filename.\n' >&2
  exit 1
fi
printf 'Snapshot verified at %s (%s bytes). Keep it outside Git/ZIP.\n' "$target" "$(stat -f %z "$target")"
unset MADRASAQU_SOURCE_DSN
