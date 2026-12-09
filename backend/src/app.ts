import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { env } from './config/env';
import { errorHandler, notFound } from './middleware/error';
import { globalLimiter } from './middleware/rateLimit';
import authRoutes from './routes/auth.routes';
import doctorRoutes from './routes/doctor.routes';
import patientsRoutes from './routes/patients.routes';
import publicRoutes from './routes/public.routes';
import queueRoutes from './routes/queue.routes';
import reportsRoutes from './routes/reports.routes';

export function createApp() {
  const app = express();

  // Render / Railway sit behind a proxy: needed so rate limiting sees the real client IP.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet());
  app.use(
    cors({
      origin(origin, cb) {
        // Allow our frontend(s); allow no-origin requests (health checks, curl).
        if (!origin || env.frontendUrls.includes(origin.replace(/\/+$/, ''))) return cb(null, true);
        return cb(new Error('Origin not allowed by CORS'));
      },
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      exposedHeaders: ['Content-Disposition'],
    })
  );
  app.use(express.json({ limit: '20kb' }));

  const health = (_req: express.Request, res: express.Response) => {
    const dbUp = mongoose.connection.readyState === 1;
    res.status(dbUp ? 200 : 503).json({ status: dbUp ? 'ok' : 'degraded', db: dbUp ? 'connected' : 'disconnected', time: new Date().toISOString() });
  };
  app.get('/health', health);
  app.get('/api/health', health);

  app.use('/api', globalLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api/doctor', doctorRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/queue', queueRoutes);
  app.use('/api/patients', patientsRoutes);
  app.use('/api/reports', reportsRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
