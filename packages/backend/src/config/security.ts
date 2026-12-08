/** Pure validation: never include configuration values in errors. */
export function validateSecurityConfig(config: { NODE_ENV: string; JWT_SECRET: string; CORS_ORIGIN: string }) {
  if (!['development', 'test', 'production', 'demo'].includes(config.NODE_ENV)) {
    throw new Error('Unsupported NODE_ENV');
  }
  if (config.NODE_ENV !== 'production') return;
  if (config.JWT_SECRET.length < 32 || /replace|super-secret|your.secret|example/i.test(config.JWT_SECRET)) {
    throw new Error('Production requires a strong, explicitly configured JWT_SECRET');
  }
  const origins = config.CORS_ORIGIN.split(',').map(value => value.trim());
  if (!origins.length || origins.some(origin => {
    try { const url = new URL(origin); return url.protocol !== 'https:' || url.origin !== origin; }
    catch { return true; }
  })) throw new Error('Production requires explicit HTTPS CORS origins');
}

export function isOriginAllowed(origin: string | undefined, configured: string): boolean {
  // Non-browser clients authenticate with bearer tokens, not Origin.
  return !origin || configured.split(',').map(value => value.trim()).includes(origin);
}
