import { Router } from 'express';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  res.json({ status: 'ok', message: 'Hello from Express!', time: new Date().toISOString() });
});
