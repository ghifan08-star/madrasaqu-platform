from pathlib import Path
from urllib.parse import urlparse
import os, subprocess
url=Path('/private/tmp/madrasaqu-pg17/rbac-test-url').read_text().strip()
p=urlparse(url)
if (p.hostname,p.port,p.path)!=('127.0.0.1',55432,'/madrasaqu_rbac_test'):
    raise SystemExit('Refusing non-local database')
env=dict(os.environ,NODE_ENV='test',MADRASAQU_LOCAL_PG_TEST='1',DATABASE_URL=url)
raise SystemExit(subprocess.run(['node','--import','tsx','--test','tests/fees-atomic-postgres.integration.ts'],cwd=Path(__file__).resolve().parents[1],env=env).returncode)
