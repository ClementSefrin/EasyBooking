import pg from 'pg';

// Keep DATE columns as 'YYYY-MM-DD' strings (avoids timezone shifts)
pg.types.setTypeParser(pg.types.builtins.DATE, (value: string) => value);

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.PG_POOL_MAX ?? 10),
});

pool.on('error', (err) => {
  console.error('Unexpected PG pool error', err);
});

export const query = <T extends pg.QueryResultRow = any>(text: string, params?: unknown[]) =>
  pool.query<T>(text, params);
