import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { describe, expect, it, vi } from 'vitest';
import { jwtSecret, requireAuth, requireSelf, signToken } from '../../src/middleware/auth.js';

// Runs a middleware against a fake request and returns what it did
function run(
  middleware: (req: Request, res: Response, next: NextFunction) => unknown,
  req: Partial<Request>,
) {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  const next = vi.fn();
  middleware(req as Request, res as unknown as Response, next);
  return { res, next };
}

const withToken = (token: string): Partial<Request> => ({
  headers: { authorization: `Bearer ${token}` },
});

describe('Auth middleware', () => {
  it('UT-06 requireAuth accepts a valid token and sets req.auth', () => {
    const req = withToken(signToken(42, 3600));
    const { res, next } = run(requireAuth, req);

    expect(next).toHaveBeenCalledOnce();
    expect(req.auth).toEqual({ userId: 42 });
    expect(res.status).not.toHaveBeenCalled();
  });

  it('UT-07 requireAuth rejects missing, malformed, expired and forged tokens with 401', () => {
    const secret = jwtSecret();
    const expired = jwt.sign({ exp: Math.floor(Date.now() / 1000) - 60 }, secret, {
      algorithm: 'HS256',
      subject: '1',
    });
    const wrongSecret = jwt.sign({}, 'x'.repeat(40), {
      algorithm: 'HS256',
      subject: '1',
      expiresIn: 3600,
    });
    const noSubject = jwt.sign({}, secret, { algorithm: 'HS256', expiresIn: 3600 });

    const cases: [string, Partial<Request>][] = [
      ['no header', { headers: {} }],
      ['wrong scheme', { headers: { authorization: 'Basic abc' } }],
      ['garbage token', withToken('not.a.jwt')],
      ['expired token', withToken(expired)],
      ['signed with another secret', withToken(wrongSecret)],
      ['token without subject', withToken(noSubject)],
    ];

    for (const [label, req] of cases) {
      const { res, next } = run(requireAuth, req);
      expect(res.status, label).toHaveBeenCalledWith(401);
      expect(next, label).not.toHaveBeenCalled();
    }
  });

  it('UT-08 requireSelf only lets a user act on their own id', () => {
    const own = run(requireSelf, { params: { id: '5' }, auth: { userId: 5 } });
    expect(own.next).toHaveBeenCalledOnce();

    const other = run(requireSelf, { params: { id: '6' }, auth: { userId: 5 } });
    expect(other.res.status).toHaveBeenCalledWith(403);
    expect(other.next).not.toHaveBeenCalled();

    const anonymous = run(requireSelf, { params: { id: '5' } });
    expect(anonymous.res.status).toHaveBeenCalledWith(403);
  });
});
