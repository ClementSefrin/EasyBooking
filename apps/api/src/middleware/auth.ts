import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: number };
    }
  }
}

export function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be set and at least 32 characters long');
  }
  return secret;
}

export function signToken(userId: number, ttlSeconds: number): string {
  return jwt.sign({}, jwtSecret(), {
    algorithm: 'HS256',
    subject: String(userId),
    expiresIn: ttlSeconds,
  });
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing token' });
  }

  try {
    const payload = jwt.verify(header.slice(7), jwtSecret(), { algorithms: ['HS256'] });
    const userId = typeof payload === 'object' ? Number(payload.sub) : NaN;
    if (!Number.isInteger(userId)) throw new Error('Invalid subject');

    req.auth = { userId };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// Use after requireAuth on /:id routes so users can only touch their own account
export function requireSelf(req: Request, res: Response, next: NextFunction) {
  if (Number(req.params.id) !== req.auth?.userId) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
}
