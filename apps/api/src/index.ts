import 'dotenv/config';
import { createApp } from './app.js';
import { pool } from './db.js';
import { jwtSecret } from './middleware/auth.js';

jwtSecret(); // throws immediately if JWT_SECRET is missing or too short

const port = Number(process.env.PORT ?? 4000);

createApp().listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});

await pool.query('SELECT 1');
console.log('Connected to PostgreSQL');
