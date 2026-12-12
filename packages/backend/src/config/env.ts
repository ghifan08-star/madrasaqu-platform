import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { randomBytes } from 'node:crypto';
import { validateSecurityConfig } from './security.js';

const currentDir = typeof __dirname !== 'undefined' ? __dirname : process.cwd();

// Look for .env in current working dir, parent dirs, or project root
const candidatePaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../../.env'),
  path.resolve(currentDir, '../../../.env'),
];

for (const p of process.env.NODE_ENV === 'test' ? [] : candidatePaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p });
    break;
  }
}

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '4000', 10),
  HOST: process.env.HOST || '0.0.0.0',
  JWT_SECRET: process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : randomBytes(48).toString('hex')),
  
  // Database Configuration
  DATABASE_URL: process.env.DATABASE_URL || '',
  
  // Supabase Configuration
  SUPABASE_URL: process.env.SUPABASE_URL || '',
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || '',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || '',

  // CORS
  CORS_ORIGIN: process.env.CORS_ORIGIN || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173'),

  // Smart Import Resource Limits (configurable for Render Free vs VPS)
  IMPORT_MAX_BYTES: parseInt(process.env.IMPORT_MAX_BYTES || String(5 * 1024 * 1024), 10),
  IMPORT_MAX_ROWS: parseInt(process.env.IMPORT_MAX_ROWS || '2000', 10),
  IMPORT_MAX_COLUMNS: parseInt(process.env.IMPORT_MAX_COLUMNS || '60', 10),
  IMPORT_MAX_CELL: parseInt(process.env.IMPORT_MAX_CELL || '2000', 10),
  IMPORT_MAX_BATCH_ROWS: parseInt(process.env.IMPORT_MAX_BATCH_ROWS || '100', 10),
  IMPORT_MAX_CONCURRENT_OPS: parseInt(process.env.IMPORT_MAX_CONCURRENT_OPS || '1', 10),
  IMPORT_QUEUE_MAX: parseInt(process.env.IMPORT_QUEUE_MAX || '4', 10),
  IMPORT_QUEUE_TIMEOUT_MS: parseInt(process.env.IMPORT_QUEUE_TIMEOUT_MS || '10000', 10),
};

export const isDatabaseConfigured = (): boolean => {
  const url = env.DATABASE_URL?.trim();
  if (!url) return false;
  if (
    url.includes('postgres.xxx') ||
    url.includes('your-project') ||
    url.includes('YOUR_DB_PASSWORD') ||
    url.includes('YOUR_PASSWORD') ||
    url.includes(':password@')
  ) {
    return false;
  }
  try {
    const parsed = new URL(url);
    if (!parsed.protocol.startsWith('postgres')) return false;
  } catch {
    return false;
  }
  if (process.env.NODE_ENV === 'test') {
    const parsed = new URL(url);
    if (process.env.MADRASAQU_UAT_PG_TEST === '1') {
      return parsed.hostname === '127.0.0.1' && parsed.port === '55435' && parsed.pathname === '/madrasaqu_uat_handover_46';
    }
    if (process.env.MADRASAQU_LOCAL_PG_TEST !== '1') return false;
    return parsed.hostname === '127.0.0.1' && (
      (parsed.port === '55432' && /^\/madrasaqu_(rbac|04b)_test$/.test(parsed.pathname)) ||
      (parsed.port === '55433' && /^\/madrasaqu_06_(test|acl_test)$/.test(parsed.pathname)) ||
      (parsed.port === '55439' && /^\/(?:madrasaqu_audit|madrasaqu_corrective_(?:clean|051_clean|057_clean)|madrasaqu_release_production_clone_047)$/.test(parsed.pathname))
    );
  }
  return true;
};


validateSecurityConfig(env);

if (env.NODE_ENV === 'production' && !isDatabaseConfigured() && !(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY && !env.SUPABASE_URL.includes('your-project'))) {
  throw new Error('Production requires a configured persistent database');
}
