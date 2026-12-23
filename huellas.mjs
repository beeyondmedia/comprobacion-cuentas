// Pone en index.html la huella de cada archivo, para que el navegador nunca mezcle una versión guardada con la nueva.
// Se corre antes de publicar: npm run huellas  (npm test avisa si falta).
import fs from 'node:fs'; import { createHash } from 'node:crypto';
const R = new URL('./', import.meta.url), v = f => createHash('sha256').update(fs.readFileSync(new URL(f, R))).digest('hex').slice(0, 8);
export function conVersion() {
  const js = fs.readdirSync(new URL('js/', R)).filter(f => f.endsWith('.js')).sort();
  let s = fs.readFileSync(new URL('index.html', R), 'utf8');
  s = s.replace(/<script type="importmap">[\s\S]*?<\/script>/, () => `<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(js.map(f => [`./js/${f}`, `./js/${f}?v=${v('js/' + f)}`])) })}</script>`);
  return s.replace(/(css\/[\w-]+\.css|js\/main\.js)(\?v=\w+)?"/g, (_, f) => `${f}?v=${v(f)}"`);
}
if (process.argv[1]?.endsWith('huellas.mjs')) fs.writeFileSync(new URL('index.html', R), conVersion());
