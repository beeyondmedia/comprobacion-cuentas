// Lector de Excel sin dependencias, pensado para archivos grandes (la base trae ~44 mil renglones):
// recorre el XML como texto en lugar de armar un DOM, y suelta el hilo para no congelar la página.
import { openZip, readEntry } from './zip.js';

const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
export const unesc = s => s.includes('&') ? s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m) : s;
const attr = (tag, name) => { const m = tag.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`)); return m ? unesc(m[1]) : ''; };
const texts = xml => { let s = ''; for (const m of xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)) s += m[1]; return unesc(s); };
const colIndex = ref => { let n = 0; for (let i = 0; i < ref.length; i++) { const c = ref.charCodeAt(i); if (c < 65) break; n = n * 26 + c - 64; } return n - 1; };
const pausa = () => new Promise(r => setTimeout(r));

// Devuelve [{ name, hidden, rows: async () => [[celda, …], …] }]. Los renglones vacíos salen como [].
export async function readXlsx(file, onProgress) {
  let zip;
  try { zip = await openZip(file); } catch { throw new Error(`"${file.name}" no es un archivo .xlsx válido. Si es .xls, ábrelo en Excel y guárdalo como .xlsx.`); }
  const byName = new Map(zip.entries.map(e => [e.name, e]));
  const text = async n => byName.has(n) ? (await readEntry(zip, byName.get(n))).text() : '';
  const strings = [];
  {
    const xml = await text('xl/sharedStrings.xml'); let k = 0;
    for (const m of xml.matchAll(/<(?:\w+:)?si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g)) { strings.push(m[1] ? texts(m[1]) : ''); if (++k % 20000 === 0) await pausa(); }
  }
  const wb = await text('xl/workbook.xml'), rels = await text('xl/_rels/workbook.xml.rels');
  const target = new Map([...rels.matchAll(/<(?:\w+:)?Relationship\s[^>]*>/g)].map(m => [attr(m[0], 'Id'), attr(m[0], 'Target')]));
  const sheets = [];
  for (const m of wb.matchAll(/<(?:\w+:)?sheet\s[^>]*>/g)) {
    let t = target.get(attr(m[0], 'r:id')); if (!t) continue;
    t = t.startsWith('/') ? t.slice(1) : 'xl/' + t;
    sheets.push({ name: attr(m[0], 'name'), hidden: /hidden/i.test(attr(m[0], 'state')), rows: async () => {
      const xml = await text(t), out = []; let k = 0;
      for (const r of xml.matchAll(/<(?:\w+:)?row(?:\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
        const row = []; let c = 0;
        for (const m2 of (r[1] || '').matchAll(/<(?:\w+:)?c((?:\s[^>]*?)?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
          const ref = (m2[1].match(/\sr="([A-Z]+)/) || [])[1]; if (ref) c = colIndex(ref);
          const body = m2[2];
          if (body) {
            const v = body.match(/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/);
            const s = /\st="s"/.test(m2[1]) ? strings[+v?.[1]] ?? '' : v ? unesc(v[1]) : texts(body);
            if (s !== '') row[c] = s;
          }
          c++;
        }
        out.push(row);
        if (++k % 3000 === 0) { onProgress?.(k); await pausa(); }
      }
      return out;
    } });
  }
  if (!sheets.length) throw new Error(`"${file.name}" no tiene hojas.`);
  return sheets;
}
