import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { healthRouter } from './routes/health.js';
import { usersRouter } from './routes/users.js';
import { roomsRouter } from './routes/rooms.js';
import { bookingsRouter } from './routes/bookings.js';
import { authRouter } from './routes/auth.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173' }));
  app.use(express.json());

  // Routes: these must come BEFORE the 404 handler
  app.use('/api/auth', authRouter);
  app.use('/api/health', healthRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/rooms', roomsRouter);
  app.use('/api/bookings', bookingsRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use(
    (
      err: Error & { status?: number; statusCode?: number; type?: string },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      // Errors raised by Express itself (malformed JSON, oversized body...) carry a 4xx status
      const status = err.status ?? err.statusCode;
      if (status && status >= 400 && status < 500) {
        return res
          .status(status)
          .json({ error: err.type === 'entity.parse.failed' ? 'Malformed JSON' : 'Bad request' });
      }

      console.error(err);
      res.status(500).json({ error: 'Internal server error' });
    },
  );

  return app;
}
