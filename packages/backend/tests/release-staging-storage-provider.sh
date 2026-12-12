#!/usr/bin/env bash
# Owner runs this locally. Credentials are read without echo and remain in child process memory.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
project_ref="${1:-}"
if [[ ! "$project_ref" =~ ^[a-z]{20}$ ]]; then
  printf 'Pass the 20-letter staging project ref as the only argument.\n' >&2
  exit 2
fi

python3 - "$repo_root" "$project_ref" <<'PY'
import getpass
import base64
import json
import os
import subprocess
import sys
from urllib.parse import quote, unquote, urlsplit, urlunsplit

repo_root, ref = sys.argv[1:]
raw = getpass.getpass('Paste the STAGING PostgreSQL connection string (hidden): ')
parts = urlsplit(raw)
username = unquote(parts.username or '')
direct = parts.hostname == f'db.{ref}.supabase.co'
pooler = bool(parts.hostname and parts.hostname.endswith('.pooler.supabase.com') and username.endswith(f'.{ref}'))
if parts.scheme not in ('postgres', 'postgresql') or parts.path != '/postgres' or not (direct or pooler):
    raise SystemExit('Refused: connection string does not identify the named staging project')
password = getpass.getpass('Staging database password (hidden): ')
if not password:
    raise SystemExit('Refused: staging database password is empty')
host = parts.hostname + (f':{parts.port}' if parts.port else '')
netloc = f'{quote(username, safe="")}:{quote(password, safe="")}@{host}'
dsn = urlunsplit((parts.scheme, netloc, parts.path, parts.query, parts.fragment))
environment = os.environ.copy()
environment.update({
    'NODE_ENV': 'development',
    'DATABASE_URL': dsn,
    'SUPABASE_URL': '',
    'SUPABASE_SERVICE_ROLE_KEY': '',
    'MQ_STAGING_REF': ref,
    'MQ_STAGING_STORAGE_TEST': '1',
})
def run_redacted(command, secrets):
    result = subprocess.run(command, cwd=repo_root, env=environment,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            text=True, errors='replace')
    output = result.stdout
    for secret in secrets:
        if secret:
            output = output.replace(secret, '[redacted]')
    print(output, end='' if output.endswith('\n') else '\n')
    return result.returncode

print('Staging URL guard passed. Applying 001–057 only to the named staging project...')
status = run_redacted(['npm', '--workspace=packages/backend', 'run', 'db:migrate'], [dsn, password])
if status:
    raise SystemExit(status)

key = getpass.getpass('Staging LEGACY service_role key (hidden): ')
if not key:
    raise SystemExit('Refused: staging service_role key is empty')
try:
    payload = key.split('.')[1]
    claims = json.loads(base64.urlsafe_b64decode(payload + '=' * (-len(payload) % 4)))
except (IndexError, ValueError, json.JSONDecodeError):
    raise SystemExit('Refused: use the staging Legacy API Keys > service_role key')
if claims.get('role') != 'service_role' or claims.get('ref') != ref:
    raise SystemExit('Refused: key is not the service_role key for this staging project')
environment['SUPABASE_URL'] = f'https://{ref}.supabase.co'
environment['SUPABASE_SERVICE_ROLE_KEY'] = key
environment['MQ_STAGING_SERVICE_ROLE_KEY'] = key
print('Testing Storage with temporary fictional schools and files; cleanup runs after the test...')
status = run_redacted(['node', '--import', 'tsx', 'packages/backend/tests/release-staging-storage-provider.ts'], [dsn, password, key])
raise SystemExit(status)
PY
