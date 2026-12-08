"""Run the isolated RBAC integration test without exposing its credential."""
import os
from pathlib import Path
import subprocess
from urllib.parse import urlparse

connection = Path('/private/tmp/madrasaqu-pg17/rbac-test-url').read_text().strip()
parsed = urlparse(connection)
if (parsed.hostname, parsed.port, parsed.path) != ('127.0.0.1', 55432, '/madrasaqu_rbac_test'):
    raise SystemExit('Refusing a non-local RBAC database')
environment = dict(os.environ)
environment.update(NODE_ENV='test', MADRASAQU_LOCAL_PG_TEST='1', DATABASE_URL=connection)
raise SystemExit(subprocess.run(
    ['node', '--import', 'tsx', '--test', 'tests/rbac-postgres.integration.ts'],
    cwd=Path(__file__).resolve().parents[1], env=environment, check=False,
).returncode)
