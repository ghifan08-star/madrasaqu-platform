import { Request, Response, NextFunction } from 'express';

// Process-local protection; production multi-instance quotas require a shared store.
export function createLoginRateLimiter(maxRequests = 30, windowMs = 60_000) {
  const attempts = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    for (const [key, value] of attempts) if (value.resetAt <= now) attempts.delete(key);
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const entry = attempts.get(key) || { count: 0, resetAt: now + windowMs };
    // Bound memory without evicting an active attacker's quota.
    if ((!attempts.has(key) && attempts.size >= 10_000) || entry.count >= maxRequests) {
      res.setHeader('Retry-After', Math.max(1, Math.ceil((entry.resetAt - now) / 1000)));
      res.status(429).json({ success: false, error: { code: 'RATE_LIMIT_EXCEEDED', message: 'Too many login requests. Please try again later.' } });
      return;
    }
    entry.count++;
    attempts.set(key, entry);
    next();
  };
}
