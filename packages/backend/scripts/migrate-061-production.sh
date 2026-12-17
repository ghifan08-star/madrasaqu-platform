#!/usr/bin/env bash
# Automated Production Migration 060 -> 061 (TLS verify-full + Supabase CA + Persistent Backups)
# Owner runs locally in Terminal; credentials are entered hidden and never logged or stored.
set -euo pipefail
umask 077

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
backup_dir="$HOME/.madrasaqu-backups"
ca_cert="$backup_dir/prod-ca-2021.crt"

if [[ ! -f "$ca_cert" ]]; then
  printf 'ERROR: CA certificate not found at %s\n' "$ca_cert" >&2
  exit 1
fi
openssl x509 -in "$ca_cert" -noout -subject -dates >/dev/null
printf '[OK] Verified CA certificate: %s\n' "$ca_cert"

mkdir -p "$backup_dir"
chmod 700 "$backup_dir"

for bin in pg_dump pg_restore psql node npm; do
  if ! command -v "$bin" >/dev/null 2>&1; then
    printf 'ERROR: Required tool %s not found in PATH.\n' "$bin" >&2
    exit 1
  fi
done

python3 - "$repo_root" "$backup_dir" "$ca_cert" <<'PY'
import getpass
import os
import subprocess
import sys
from datetime import datetime
from urllib.parse import quote, unquote, urlsplit, urlunsplit

repo_root, backup_dir, ca_cert = sys.argv[1:]

raw_dsn = getpass.getpass('Paste Supabase Session pooler URL (hidden, port 5432): ').strip()
parts = urlsplit(raw_dsn)
if parts.scheme not in ('postgres', 'postgresql') or not parts.hostname:
    raise SystemExit('ERROR: Invalid PostgreSQL URL.')
if '.pooler.supabase.com' not in parts.hostname:
    raise SystemExit('ERROR: Expected Supabase Session pooler host (*.pooler.supabase.com).')
port = parts.port or 5432
if port != 5432:
    raise SystemExit(f'ERROR: Expected Session pooler port 5432, got {port}.')

username = unquote(parts.username or '')
password = unquote(parts.password or '')
if not password:
    password = getpass.getpass('Enter production database password (hidden): ')
if not username or not password:
    raise SystemExit('ERROR: Username and password are required.')

db_path = parts.path or '/postgres'
netloc = f'{quote(username, safe="")}:{quote(password, safe="")}@{parts.hostname}:{port}'
clean_dsn = urlunsplit(('postgresql', netloc, db_path, f'sslmode=verify-full&sslrootcert={quote(ca_cert, safe="")}', ''))

env = os.environ.copy()
env['PGSSLMODE'] = 'verify-full'
env['PGSSLROOTCERT'] = ca_cert
env['DATABASE_URL'] = clean_dsn
env['NODE_ENV'] = 'production'

def run_psql(sql: str) -> str:
    res = subprocess.run(
        ['psql', clean_dsn, '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql],
        env=env, capture_output=True, text=True
    )
    if res.returncode != 0:
        raise SystemExit(f'psql failed: {res.stderr.strip()}')
    return res.stdout.strip()

print('[1/6] Verifying target database & migration ledger...')
ledger_info = run_psql(
    "SELECT count(*)::text || '|' || coalesce((SELECT name FROM _schema_migrations ORDER BY id DESC LIMIT 1), '') FROM _schema_migrations;"
)
count_str, latest_mig = ledger_info.split('|', 1)
print(f'      Current _schema_migrations count={count_str}, latest={latest_mig}')
if count_str != '60' or latest_mig != '060_library_issue_copy_lock.sql':
    raise SystemExit(f'ABORTED: Expected ledger count=60 and latest=060_library_issue_copy_lock.sql, got {count_str} / {latest_mig}')

already_061 = run_psql("SELECT count(*)::text FROM _schema_migrations WHERE name = '061_student_profile_gender.sql';")
if already_061 != '0':
    raise SystemExit('ABORTED: 061_student_profile_gender.sql is already recorded in _schema_migrations.')

ts = datetime.now().strftime('%Y%m%d-%H%M%S')
pre_dump = os.path.join(backup_dir, f'madrasaqu-production-pre-061-{ts}.dump')
post_dump = os.path.join(backup_dir, f'madrasaqu-production-post-061-{ts}.dump')

print(f'[2/6] Capturing pre-061 backup -> {pre_dump}')
res = subprocess.run(
    ['pg_dump', clean_dsn, '--format=custom', '--no-owner', '--no-privileges', '--schema=public', f'--file={pre_dump}'],
    env=env, capture_output=True, text=True
)
if res.returncode != 0:
    raise SystemExit(f'pg_dump pre-061 failed: {res.stderr.strip()}')
os.chmod(pre_dump, 0o600)

print('[3/6] Verifying pre-061 backup integrity...')
chk = subprocess.run(['pg_restore', '--file=/dev/null', pre_dump], capture_output=True, text=True)
if chk.returncode != 0:
    raise SystemExit(f'pg_restore integrity check failed: {chk.stderr.strip()}')
print(f'      Verified pre-061 backup ({os.path.getsize(pre_dump)} bytes, mode 0600)')

print('[4/6] Running official Madrasaqu migration engine (060 -> 061)...')
mig = subprocess.run(
    ['npm', '--workspace=packages/backend', 'exec', '--', 'tsx', 'src/db/migrate.ts'],
    cwd=repo_root, env=env
)
if mig.returncode != 0:
    raise SystemExit(
        'MIGRATION FAILED. No automatic DROP COLUMN was executed to protect data. '
        f'Inspect error and restore from {pre_dump} if needed.'
    )

print('[5/6] Verifying ledger 61 & student_profiles.gender column...')
after_info = run_psql(
    "SELECT count(*)::text || '|' || coalesce((SELECT name FROM _schema_migrations ORDER BY id DESC LIMIT 1), '') FROM _schema_migrations;"
)
has_col = run_psql(
    "SELECT count(*)::text FROM information_schema.columns WHERE table_schema='public' AND table_name='student_profiles' AND column_name='gender';"
)
student_cnt = run_psql("SELECT count(*)::text FROM student_profiles;")
print(f'      Ledger after migration: {after_info}; gender column present: {has_col}; student_profiles rows: {student_cnt}')
if not after_info.startswith('61|061_student_profile_gender.sql') or has_col != '1':
    raise SystemExit('VERIFICATION FAILED after migration 061.')

print(f'[6/6] Capturing post-061 backup -> {post_dump}')
res2 = subprocess.run(
    ['pg_dump', clean_dsn, '--format=custom', '--no-owner', '--no-privileges', '--schema=public', f'--file={post_dump}'],
    env=env, capture_output=True, text=True
)
if res2.returncode != 0:
    raise SystemExit(f'pg_dump post-061 failed: {res2.stderr.strip()}')
os.chmod(post_dump, 0o600)
chk2 = subprocess.run(['pg_restore', '--file=/dev/null', post_dump], capture_output=True, text=True)
if chk2.returncode != 0:
    raise SystemExit(f'pg_restore post-061 integrity check failed: {chk2.stderr.strip()}')
print(f'      Verified post-061 backup ({os.path.getsize(post_dump)} bytes, mode 0600)')
print('[DONE] Production migration 060 -> 061 completed and verified.')
PY
