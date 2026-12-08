import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { closeDb, createRoom, resetDb } from '../helpers/db.js';

const app = createApp();

describe('SETUP: integration environment', () => {
  beforeEach(resetDb);
  afterAll(closeDb);

  it('SETUP-01 the app answers without starting a server', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('SETUP-02 the test database is reachable and reset between tests', async () => {
    const room = await createRoom('Chambre Test', 2);
    expect(room.id).toBe(1); // identity restarted by resetDb
  });
});
