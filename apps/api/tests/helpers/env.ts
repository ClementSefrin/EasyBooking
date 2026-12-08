import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';

config({ path: fileURLToPath(new URL('../../.env.test', import.meta.url)) });

// Fallbacks so CI only needs DATABASE_URL
process.env.JWT_SECRET ??= 'test-secret-test-secret-test-secret-123456';
process.env.LOGIN_RATE_LIMIT ??= '1000';

// Safety net: tests TRUNCATE tables, so they must never touch a real database
export function assertTestDatabase() {
  const url = process.env.DATABASE_URL;
  if (!url)
    throw new Error('DATABASE_URL is not set (copy apps/api/.env.test.example to .env.test)');

  const dbName = new URL(url).pathname.slice(1);
  if (!dbName.endsWith('_test')) {
    throw new Error(
      `Refusing to run tests on database "${dbName}": its name must end with "_test"`,
    );
  }
}
