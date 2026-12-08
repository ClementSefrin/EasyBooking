import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';

const app = createApp();

describe('HTTP hardening', () => {
  it('SC-09 security headers are set on every response (Helmet)', async () => {
    const responses = {
      'success (200)': await request(app).get('/api/health'),
      'auth error (401)': await request(app).get('/api/auth/me'),
      'unknown route (404)': await request(app).get('/api/nope'),
    };

    for (const [label, res] of Object.entries(responses)) {
      expect(res.headers['x-powered-by'], label).toBeUndefined();
      expect(res.headers['x-content-type-options'], label).toBe('nosniff');
      expect(res.headers['x-frame-options'], label).toBeDefined();
      expect(res.headers['strict-transport-security'], label).toMatch(/max-age=\d+/);
      expect(res.headers['content-security-policy'], label).toContain("default-src 'self'");
      expect(res.headers['referrer-policy'], label).toBeDefined();
      expect(res.headers['cross-origin-resource-policy'], label).toBeDefined();
    }
  });

  it('SC-10 CORS only authorises the configured front-end origin', async () => {
    const allowed = process.env.CLIENT_ORIGIN ?? 'http://localhost:5173';
    const evil = 'https://evil.example.com';

    const ok = await request(app).get('/api/health').set('Origin', allowed);
    expect(ok.headers['access-control-allow-origin']).toBe(allowed);

    // The server answers with its own allowed origin; the browser blocks the mismatch
    const bad = await request(app).get('/api/health').set('Origin', evil);
    expect(bad.headers['access-control-allow-origin']).not.toBe(evil);
    expect(bad.headers['access-control-allow-origin']).not.toBe('*');

    const preflight = (origin: string) =>
      request(app)
        .options('/api/bookings')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'authorization,content-type');

    const preflightOk = await preflight(allowed);
    expect(preflightOk.status).toBe(204);
    expect(preflightOk.headers['access-control-allow-origin']).toBe(allowed);
    expect(preflightOk.headers['access-control-allow-headers']).toMatch(/authorization/i);

    const preflightBad = await preflight(evil);
    expect(preflightBad.headers['access-control-allow-origin']).not.toBe(evil);
    expect(preflightBad.headers['access-control-allow-origin']).not.toBe('*');
  });
});
