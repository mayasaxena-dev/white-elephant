// Tags every script and stylesheet address with a hash of the contents, so a browser never mixes
// cached files from two releases. Run "npm run stamp" after changing any .js or .css file.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = f => new URL(f, import.meta.url);
const FILES = ['app.js', 'art.js', 'game.js', 'mail.js', 'ring.js', 'wrap.js', 'style.css'];
export const PAGES = ['index.html', 'wrap.html'];

export function stamped(page) {
  const hash = createHash('sha256');
  for (const f of FILES) hash.update(readFileSync(at(f)));
  const v = hash.digest('hex').slice(0, 10);
  return readFileSync(at(page), 'utf8').replace(/\.(js|css)\?v=\w*/g, `.$1?v=${v}`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const p of PAGES) writeFileSync(at(p), stamped(p));
