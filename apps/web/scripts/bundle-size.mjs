import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const dir = new URL('../dist/assets/', import.meta.url);
const LIMIT_KB = Number(process.env.BUNDLE_LIMIT_KB ?? 300);

const files = readdirSync(dir)
  .filter((f) => /\.(js|css)$/.test(f))
  .map((file) => {
    const bytes = readFileSync(new URL(file, dir));
    return { file, kb: bytes.length / 1024, gzipKb: gzipSync(bytes).length / 1024 };
  });

console.table(
  files.map((f) => ({
    file: f.file,
    'size (KB)': f.kb.toFixed(1),
    'gzipped (KB)': f.gzipKb.toFixed(1),
  })),
);

const jsGzip = files.filter((f) => f.file.endsWith('.js')).reduce((sum, f) => sum + f.gzipKb, 0);
console.log(`Total JavaScript, gzipped: ${jsGzip.toFixed(1)} KB (limit ${LIMIT_KB} KB)`);

if (jsGzip > LIMIT_KB) {
  console.error('FAIL: the JavaScript bundle is over the limit');
  process.exit(1);
}
console.log('PASS');
