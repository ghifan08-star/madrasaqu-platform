// ========================================================================
// Express Application Assembly
// Production Multi-Tenant School Management System SaaS
// ========================================================================

import express from 'express';
import cors from 'cors';
import { isOriginAllowed } from './config/security.js';
import { env, isDatabaseConfigured } from './config/env.js';
import { errorMiddleware } from './middleware/error.middleware.js';
import { requirePermission } from './middleware/authorize.middleware.js';
import { authMiddleware } from './middleware/auth.middleware.js';
import { requireEntitlement } from './middleware/entitlement.middleware.js';
import { seedInMemoryDatabase } from './db/seed.js';

import { authRouter } from './routes/auth.routes.js';
import { schoolsRouter } from './routes/schools.routes.js';
import { saasRouter } from './routes/saas.routes.js';
import { locationsRouter } from './routes/locations.routes.js';
import { usersRouter } from './routes/users.routes.js';
import { rolesRouter } from './routes/roles.routes.js';
import { permissionsRouter } from './routes/permissions.routes.js';
import { configRouter } from './routes/config.routes.js';
import { auditRouter } from './routes/audit.routes.js';
import { smartImportRouter } from './routes/smart-import.routes.js';
import { peopleRouter } from './routes/people.routes.js';
import academicRouter from './routes/academic.routes.js';
import timetableRouter from './routes/timetable.routes.js';
import attendanceRouter from './routes/attendance.routes.js';
import feesRouter from './routes/fees.routes.js';
import examsRouter from './routes/exams.routes.js';
import communicationRouter from './routes/communication.routes.js';
import { transportRouter } from './routes/transport.routes.js';
import { inventoryRouter } from './routes/inventory.routes.js';
import { assetRouter } from './routes/asset.routes.js';
import { libraryRouter } from './routes/library.routes.js';
import { admissionsRouter } from './routes/admissions.routes.js';

import { getDatabaseClient, PostgresDatabaseClient, SupabaseDatabaseClient, isCloudDatabaseActive } from './db/client.js';

export function createApp() {
  const app = express();

  // Always seed in-memory DB as a reliable fallback/cache
  seedInMemoryDatabase();

  // Global Middleware
  app.use(cors({
    origin: (origin, callback) => callback(null, isOriginAllowed(origin, env.CORS_ORIGIN)),
    credentials: true,
  }));
  app.use('/api/v1/people/students/import/parse', express.json({ limit: '7mb' }));
  app.use('/api/v1/smart-import/:kind/parse', express.json({ limit: '7mb' }));
  app.use('/api/v1/people/students/import', express.json({ limit: '1mb' }));
  app.use('/api/v1/smart-import', express.json({ limit: '1mb' }));
  // A 10 MiB document expands to ~13.34 MiB in base64. Authenticate before
  // buffering it. The people router still checks tenant, permission and decoded size.
  app.post('/api/v1/people/upload', authMiddleware, requirePermission('users.create'), express.json({ limit: '14mb' }));
  app.use(express.json());

  // Health check
  app.get('/health', async (_req, res) => {
    let dbMode = 'in-memory';
    let dbStatus = 'connected';
    let dbDetails: string | null = 'In-Memory Relational Engine';
    if (isCloudDatabaseActive()) {
      const client = getDatabaseClient();
      if (client instanceof PostgresDatabaseClient || client instanceof SupabaseDatabaseClient) {
        dbMode = client instanceof PostgresDatabaseClient ? 'postgresql' : 'supabase';
        const test = await client.testConnection();
        dbStatus = test.ok ? 'connected' : 'error';
        dbDetails = test.ok ? (test.message || 'ok') : (test.error || 'error');
      }
    }
    res.json({
      status: 'ok',
      database: {
        mode: dbMode,
        status: dbStatus,
        details: env.NODE_ENV === 'production' ? null : dbDetails,
      },
      timestamp: new Date().toISOString(),
    });
  });

  // REST API v1 Routes
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/schools', schoolsRouter);
  app.use('/api/v1/saas', saasRouter);
  app.use('/api/v1/locations', locationsRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/roles', rolesRouter);
  app.use('/api/v1/permissions', permissionsRouter);
  app.use('/api/v1/config', configRouter);
  app.use('/api/v1/audit', auditRouter);
  // Entitlement is evaluated from the authenticated tenant before domain RBAC and scope guards.
  const gatedDomains: Array<[string, string]> = [
    ['/api/v1/people/students', 'students'], ['/api/v1/people/staff', 'staff'],
    ['/api/v1/academics', 'academics'], ['/api/v1/timetables', 'academics'],
    ['/api/v1/attendance', 'attendance'], ['/api/v1/fees', 'fees'],
    ['/api/v1/exams', 'academics'], ['/api/v1/communication', 'communication'],
    ['/api/v1/transport', 'transport'], ['/api/v1/inventory', 'assets'],
    ['/api/v1/assets', 'assets'], ['/api/v1/library', 'library'],
    ['/api/v1/admissions', 'admissions'],
  ];
  for (const [path, feature] of gatedDomains) app.use(path, authMiddleware, requireEntitlement(feature));
  app.use('/api/v1/smart-import', smartImportRouter);
  app.use('/api/v1/people', peopleRouter);
  app.use('/api/v1/academics', academicRouter);
  app.use('/api/v1/timetables', timetableRouter);
  app.use('/api/v1/attendance', attendanceRouter);
  app.use('/api/v1/fees', feesRouter);
  app.use('/api/v1/exams', examsRouter);
  app.use('/api/v1/communication', communicationRouter);
  app.use('/api/v1/transport', transportRouter);
  app.use('/api/v1/inventory', inventoryRouter);
  app.use('/api/v1/assets', assetRouter);
  app.use('/api/v1/library', libraryRouter);
  app.use('/api/v1/admissions', admissionsRouter);

  // Error Handler
  app.use(errorMiddleware);

  return app;
}
