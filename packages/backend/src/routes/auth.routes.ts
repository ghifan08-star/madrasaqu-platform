// ========================================================================
// Auth Routes
// ========================================================================

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { authService } from '../services/auth.service.js';
import { authMiddleware } from '../middleware/auth.middleware.js';

import { createLoginRateLimiter } from '../middleware/login-rate-limit.middleware.js';

export const authRouter = Router();

const loginSchema = z.object({
  schoolId: z.string().optional().default(''),
  userId: z.string().min(1, 'User ID is required'),
  password: z.string().min(1, 'Password is required'),
});

function publicAuthError(error: unknown): string {
  if (error instanceof z.ZodError) return 'Invalid authentication request';
  const message = error instanceof Error ? error.message : '';
  const expected = [
    'School ID is incorrect.', 'User ID not found for this School ID.', 'Password is incorrect.',
    'Too many unsuccessful login attempts. Please try again later.',
    'Login access for this user is disabled.', 'Unauthorized branch location',
    'Unauthorized: You do not have access to this branch location', 'Branch location not found',
  ];
  return expected.includes(message) ? message : 'Authentication temporarily unavailable';
}

const switchBranchSchema = z.object({
  locationId: z.string().uuid('Valid location ID required'),
});

authRouter.post('/login', createLoginRateLimiter(), async (req: Request, res: Response): Promise<void> => {
  try {
    const validated = loginSchema.parse(req.body);
    const ip = req.ip || req.socket.remoteAddress;
    const userAgent = req.headers['user-agent'];

    const result = await authService.login(
      validated.schoolId,
      validated.userId,
      validated.password,
      ip,
      userAgent
    );
    res.json({
      success: true,
      data: result,
    });
  } catch (err: any) {
    res.status(400).json({
      success: false,
      error: { code: 'AUTH_FAILED', message: publicAuthError(err) },
    });
  }
});

authRouter.get('/me', authMiddleware, async (req: Request, res: Response): Promise<void> => {
  res.json({
    success: true,
    data: req.userContext,
  });
});

authRouter.post('/switch-branch', authMiddleware, async (req: Request, res: Response): Promise<void> => {
  try {
    const validated = switchBranchSchema.parse(req.body);
    const updatedContext = await authService.switchBranch(req.userContext!, validated.locationId);
    res.json({
      success: true,
      data: updatedContext,
    });
  } catch (err: any) {
    res.status(400).json({
      success: false,
      error: { code: 'SWITCH_BRANCH_FAILED', message: publicAuthError(err) },
    });
  }
});
