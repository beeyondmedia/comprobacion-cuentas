// Base de soportes ("Devices Full Data"): lectura, búsqueda, nombre para la PPT y medidas de arte.
export const norm = v => String(v ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const limpio = v => String(v ?? '').replace(/\s+/g, ' ').trim();

// Columnas que se conservan. Los precios y alcances NO se guardan: la app no los usa.
const COLS = { id: 'ID', prov: 'OWNERDEVICE', cod: 'CODE', nom: 'NAME', venue: 'VENUETYPE', px: 'RESOLUTION', vid: 'ACCEPTSVIDEOS', fmt: 'FORMATS', seg: 'SPOTSECONDS', nota: 'DESCRIPTIONDEVICE', edo: 'STATE', cd: 'CITY', dir: 'ADDRESS', lat: 'LATITUDE', lng: 'LONGITUDE' };
export const CAMPOS = Object.keys(COLS);

export function leerBase(rows) {
  const hi = rows.slice(0, 20).findIndex(r => { const h = new Set(Array.from(r, norm)); return h.has('ID') && h.has('NAME') && h.has('RESOLUTION'); });
  if (hi < 0) throw new Error('No parece la base de soportes: no encontré las columnas ID, Name y Resolution.');
  const H = Array.from(rows[hi], norm), ix = CAMPOS.map(k => H.indexOf(COLS[k]));
  const out = [], vistos = new Set();
  for (const r of rows.slice(hi + 1)) {
    const v = ix.map(i => i < 0 ? '' : String(r[i] ?? '').trim());
    if (!v[0] || vistos.has(v[0])) continue;
    vistos.add(v[0]); out.push(v);
  }
  if (!out.length) throw new Error('La base no trae soportes.');
  return out;     // arreglos compactos en el orden de CAMPOS
}
export const aObjeto = v => Object.fromEntries(CAMPOS.map((k, i) => [k, v[i]]));

export function indexar(filas) {
  const todos = filas.map(aObjeto), porId = new Map(), porNombre = new Map(), porCelda = new Map();
  for (const d of todos) {
    porId.set(d.id, d);
    const n = norm(d.nom); if (n) porNombre.has(n) ? porNombre.get(n).push(d) : porNombre.set(n, [d]);
    const c = celda(+d.lat, +d.lng); if (c) porCelda.has(c) ? porCelda.get(c).push(d) : porCelda.set(c, [d]);
  }
  return { todos, porId, porNombre, porCelda };
}
const celda = (lat, lng) => lat && lng ? Math.round(lat * 1000) + ',' + Math.round(lng * 1000) : '';
export function metros(a, b) {
  const R = 6371000, r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos((+a.lat + +b.lat) / 2 * r), y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * R;
}
export function cercanos(base, lat, lng, radio = 30) {
  if (!(+lat && +lng)) return [];
  const a = Math.round(lat * 1000), b = Math.round(lng * 1000), out = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const d of base.porCelda.get((a + i) + ',' + (b + j)) || []) {
    const m = metros({ lat, lng }, d); if (m <= radio) out.push({ d, m });
  }
  return out.sort((x, y) => x.m - y.m);
}

// ---------------------------------------------------------------- nombre para la PPT
// En la PPT va el Name de la base. Excepción: cuando el Name es solo un número (Vía Verde: "867",
// "VV 656 Col Tipo B…"), que al cliente no le dice nada, va la dirección.
export const esNumero = n => /^\s*(?:VV|V[IÍ]A\s*VERDE)?[\s_#.\-]*(?:COL(?:UMNA)?\s+)?\d+(?:\s+COL(?:UMNA)?\b.*)?\s*$/i.test(String(n ?? ''));
export const nombrePpt = (nombre, direccion) => limpio(esNumero(nombre) && limpio(direccion) ? direccion : nombre).replace(/\s+,/g, ',');

// ---------------------------------------------------------------- estados
const EDOS = { MEXICOCITY: 'CDMX', CIUDADDEMEXICO: 'CDMX', CDMX: 'CDMX', DISTRITOFEDERAL: 'CDMX', DF: 'CDMX', MEXICO: 'EDOMEX', ESTADODEMEXICO: 'EDOMEX', EDOMEX: 'EDOMEX', EDODEMEXICO: 'EDOMEX', MTY: 'NUEVOLEON', MONTERREY: 'NUEVOLEON', NL: 'NUEVOLEON', GDL: 'JALISCO', GUADALAJARA: 'JALISCO', TIJUANA: 'BAJACALIFORNIA', BC: 'BAJACALIFORNIA' };
export const estadoClave = e => { const n = norm(e); return EDOS[n] || n; };
// CDMX y Estado de México comparten zona: en Drive suelen venir en la misma carpeta.
export const zona = e => { const k = estadoClave(e); return k === 'EDOMEX' ? 'CDMX' : k; };
export const estadoTexto = e => ({ CDMX: 'Ciudad de México', EDOMEX: 'Estado de México' })[estadoClave(e)] || limpio(e);

// ---------------------------------------------------------------- medidas de arte
export function medidasEn(txt) {
  const t = String(txt || '').replace(/(\d),(\d{3})(?!\d)/g, '$1$2');
  const re = /(?<![\d.,])(\d{2,5})\s*(?:px)?\s*[x×*]\s*(?:altura\s*)?(\d{2,5})(?![\d]|[.,]\d|\s*(?:m|mts|cm|metros)\b)\s*(?:px)?/gi;
  const out = []; let m, prev = 0;
  while ((m = re.exec(t))) {
    const antes = t.slice(prev, m.index).split(/[\n/]/).pop();
    out.push({ w: +m[1], h: +m[2], antes, despues: t.slice(re.lastIndex, re.lastIndex + 14) });
    prev = re.lastIndex;
  }
  return out;
}
const etiqueta = s => { const t = limpio(s.replace(/\(BASE x ALTURA\)/i, '')).replace(/^[\s:;,.\-–)y]+|[\s:;,.\-–]+$/gi, ''); const u = limpio(t.replace(/\s*:?\s*\bbase$/i, '').replace(/^medidas?\b(?!\s*\d)[\s:]*/i, '').replace(/^especificaciones t[eé]cnicas$/i, '').replace(/\)+$/, x => t.includes('(') ? x : '')); return u.length <= 32 ? u : ''; };

// Qué artes pide un soporte. Combina la columna Resolution con lo que diga Description Device:
//  - si el comentario da una medida "total" (o de lienzo/final), se entrega esa y las caras son su desglose;
//  - "640x1728 por cara" es desglose si la Resolution ya es la suma de las caras;
//  - las demás medidas del comentario (Tipo A / Tipo B, laterales y copetes, cenefas…) son artes adicionales.
export function medidasArte(px, nota) {
  const res = medidasEn(px).map(({ w, h }) => ({ w, h, et: '' })), com = medidasEn(nota);
  if (!com.length) return res;
  const totales = com.filter(m => /total|canvas|lienzo|resoluci[oó]n final/i.test(m.antes));
  if (totales.length) return unicas(totales.map(m => ({ w: m.w, h: m.h, et: '' })));
  const extra = com.filter(m => !((/por cara/i.test(m.despues) || /(lados|caras)\s*(de|con)/i.test(m.antes)) && res.some(r => r.h === m.h && r.w % m.w === 0)));
  // Las etiquetas del comentario también nombran a la medida de la columna Resolution.
  return unicas([...res, ...extra.map(m => ({ w: m.w, h: m.h, et: etiqueta(m.antes.replace(/^.*(?=\b(?:Tipo|Cara|Copete|Laterales|Pantalla|Medida)\b)/i, '')) }))]);
}
function unicas(list) {
  const m = new Map();
  for (const x of list) { const k = x.w + 'x' + x.h, y = m.get(k); if (!y) m.set(k, { ...x }); else if (!y.et && x.et) y.et = x.et; }
  return [...m.values()];
}
export const medidasTexto = ms => (ms || []).map(m => `${m.w}x${m.h}${m.et ? ` (${m.et})` : ''}`).join(' / ');
export const leerMedidas = txt => unicas([...String(txt || '').matchAll(/(\d{2,5})\s*[x×*]\s*(\d{2,5})\s*(?:px)?\s*(?:\(([^)]*)\))?/gi)].map(m => ({ w: +m[1], h: +m[2], et: limpio(m[3]) })));

// ---------------------------------------------------------------- guardado compacto
export async function comprimir(filas) {
  const s = new Blob([JSON.stringify(filas)]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
export const descomprimir = async partes => JSON.parse(await new Response(new Blob(partes).stream().pipeThrough(new DecompressionStream('gzip'))).text());
export const partir = (bytes, n = 900000) => Array.from({ length: Math.ceil(bytes.length / n) }, (_, i) => bytes.slice(i * n, (i + 1) * n));
