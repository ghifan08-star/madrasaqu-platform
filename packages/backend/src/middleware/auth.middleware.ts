// ========================================================================
// Auth Middleware
// Validates token and builds security user context
// ========================================================================

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { credentialsRepository } from '../repositories/credentials.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { authService } from '../services/auth.service.js';
import { UserContext } from '../types/index.js';

// Extend Express Request to include user context
declare global {
  namespace Express {
    interface Request {
      userContext?: UserContext;
    }
  }
}

export async function authMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (req.userContext) { next(); return; }
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication token is required',
        },
      });
      return;
    }

    const token = authHeader.split(' ')[1];
    let decoded: any;

    try {
      decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch (err) {
      res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_TOKEN',
          message: 'Authentication token is invalid or expired',
        },
      });
      return;
    }

    if (!decoded || typeof decoded !== 'object' || typeof decoded.userId !== 'string') {
      res.status(401).json({ success: false, error: { code: 'INVALID_TOKEN', message: 'Invalid session identity' } });
      return;
    }

    const user = await userRepository.findAuthIdentity(decoded.userId);
    if (!user || user.status !== 'ACTIVE') {
      res.status(401).json({
        success: false,
        error: {
          code: 'USER_INACTIVE',
          message: 'User account is not active or no longer exists',
        },
      });
      return;
    }

    const credentials = await credentialsRepository.findByUserId(user.id);
    const validCredential = credentials.find(c =>
      (!decoded.credentialId || c.id === decoded.credentialId) && c.login_status === 'ACTIVE' &&
      (!c.password_changed_at || (typeof decoded.iat === 'number' && decoded.iat >= Math.floor(new Date(c.password_changed_at).getTime() / 1000)))
    );
    if (!validCredential) {
      res.status(401).json({ success: false, error: { code: 'SESSION_REVOKED', message: 'Please sign in again' } });
      return;
    }

    // Optional active branch header passed by client
    const headerBranchId = req.headers['x-branch-id'];
    if (headerBranchId !== undefined && (typeof headerBranchId !== 'string' || !/^[0-9a-f-]{36}$/i.test(headerBranchId))) {
      res.status(403).json({ success: false, error: { code: 'BRANCH_ACCESS_DENIED', message: 'Invalid branch header' } });
      return;
    }

    // Build context
    req.userContext = await authService.buildUserContext(user, headerBranchId, validCredential);
    next();
  } catch (error: any) {
    res.status(error.status === 403 ? 403 : 500).json({
      success: false,
      error: {
        code: error.status === 403 ? 'BRANCH_ACCESS_DENIED' : 'AUTH_ERROR',
        message: 'Internal error validating session',
      },
    });
  }
}
