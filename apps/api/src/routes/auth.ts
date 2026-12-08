import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, signToken } from '../middleware/auth.js';

export const authRouter = Router();

const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

// Compared against when the email doesn't exist, so response time doesn't reveal valid emails
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(72),
});

// Brute-force protection: 10 attempts per 15 minutes per IP
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.LOGIN_RATE_LIMIT ?? 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts, try again later' },
});

// POST /api/auth/login
authRouter.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid email or password' });

    const { email, password } = parsed.data;
    const { rows } = await query<{ id: number; username: string; email: string; password: string }>(
      'SELECT id, username, email, password FROM users WHERE email = $1',
      [email],
    );
    const user = rows[0];

    const ok = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
    if (!user || !ok) return res.status(401).json({ error: 'Invalid email or password' });

    res.json({
      token: signToken(user.id, TOKEN_TTL_SECONDS),
      user: { id: user.id, username: user.username, email: user.email },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me  (who am I, based on the token)
authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await query('SELECT id, username, email FROM users WHERE id = $1', [
      req.auth!.userId,
    ]);
    if (rows.length === 0) return res.status(401).json({ error: 'User no longer exists' });

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});
