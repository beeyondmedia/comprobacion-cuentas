// Relaciona grupos de fotos (carpetas de Drive, carpetas de un ZIP o renglones del reporte) con los sitios.
// Grupo: { key, nombre, estado, ruta, url, otros, fotos: [{ id, nombre, blob(), thumb?, src? }] }
import { norm, limpio, zona, esNumero } from './base.js';

const VACIAS = new Set('AV AVE AVENIDA BLVD BLVRD BOULEVARD CALLE CALZ CALZADA COL COLONIA DE DEL LA LAS LOS EL Y E EN A CON ESQ ESQUINA FTE FRENTE NO NUM PANEL VIDEOWALL PANTALLA DIGITAL CDMX MEXICO CIUDAD R'.split(' '));
const palabras = v => new Set(String(v ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter(w => w && !VACIAS.has(w)));
const NUMS = w => /\d/.test(w);
// 0…1. Los números de la dirección pesan: si ambos traen y ninguno coincide, casi seguro es otro sitio.
export function parecido(a, b) {
  const A = palabras(a), B = palabras(b); if (!A.size || !B.size) return 0;
  const inter = [...A].filter(w => B.has(w)); if (!inter.length) return 0;
  let s = 0.6 * inter.length / Math.min(A.size, B.size) + 0.4 * inter.length / new Set([...A, ...B]).size;
  const na = [...A].filter(NUMS), nb = [...B].filter(NUMS);
  if (na.length && nb.length) s = na.some(n => nb.includes(n)) ? s + 0.12 : s * 0.5;
  if (inter.length === 1 && !NUMS(inter[0]) && Math.min(A.size, B.size) === 1 && Math.max(A.size, B.size) > 2) s *= 0.8;
  return Math.min(1, s);
}
const vv = n => (String(n).match(/\d+/) || [''])[0].replace(/^0+/, '');
const alias = s => { const a = new Set([s.nombre, s.ppt, s.planNom, s.dir].map(norm).filter(Boolean)); if (esNumero(s.nombre)) { const n = vv(s.nombre); a.add(n); a.add('VV' + n); a.add('VIAVERDE' + n); } return a; };

// ---------------------------------------------------------------- fotos sueltas: el sitio viene en el nombre del archivo
// "Reforma 222_01.jpg", "Reforma 222 (2).jpg", "3. Reforma 222 noche.jpg", "CDMX - Reforma 222 - 1.jpg"…
const CAMARA = /^(?:(?:IMG|DSCN?|DSCF|PXL|MVIMG|DJI|GOPR|P|PHOTO|FOTO|IMAGE|IMAGEN|IMAGES|SCREENSHOT|CAPTURA|SAVE|WHATSAPP|WA|SNAPCHAT|SIGNAL|VID|CAMARA|CAM|COPIA|COPY|DE|OF|AT|LAS|AM|PM|DIA|NOCHE|SIN|TITULO|UNTITLED|HDR|EDIT|EDITED)|\d|[^A-Z0-9])*$/;
const COLA = [/\s*\(\d{1,3}\)$/, /\s*[-_–]+\s*\d{1,2}$/, /[\s_-]+(?:foto|photo|img|imagen|toma|pic)[\s_.#-]*\d{0,5}$/i, /[\s_-]+(?:IMG|DSCN?|DSCF|PXL|DJI|WA)[\s_-]?\d+(?:[\s_-]\w+)?$/i,
  /[\s_-]+20\d{2}[-_. ]?\d{2}[-_. ]?\d{2}(?:[\s_-]+\d{4,9})?$/, /[\s_-]+\d{1,2}[-_.]\d{1,2}[-_.](?:20)?\d{2}$/, /[\s_-]+(?:d[ií]a|noche|diurna|nocturna|corta|media|larga|panor[aá]mica|detalle|frente|copia|copy|final|editada)[\s_.-]*\d{0,2}$/i, /\s*[-_–]+$/];
const sinCola = t => { for (const r of COLA) { const x = t.replace(r, '').trim(); if (x !== t && x) return x; } return ''; };
const partes = nombre => {
  let t = limpio(nombre.replace(/\.[a-z0-9]{2,5}$/i, '')).replace(/^(?:copia de|copy of)\s+/i, ''), estado = '';
  const m = t.match(/^([^-_–]+?)\s*[-_–]+\s*(.+)$/); if (m && esEstado(m[1])) { estado = limpio(m[1]); return { t: m[2], estado, entero: t }; }
  return { t, estado };
};
// Como norm, pero "22-2" y "222" siguen siendo distintos.
export const clave = t => norm(String(t ?? '').replace(/(\d)[^\p{L}\d]+(?=\d)/gu, '$1QZQ'));
const hechos = new WeakMap();
/** Separa por sitio las fotos que están sueltas en la carpeta de la campaña, en la de un estado o en una carpeta general.
 *  Las carpetas que ya son de una ubicación se quedan igual, y las fotos sin nombre de sitio ("IMG_2034") en su grupo. */
export function porNombre(sitios, grupos, equivalencias = {}) {
  const firma = sitios.map(s => [s.k, s.ppt, s.nombre, s.planNom, s.dir, s.id, s.edo].join('|')).join('~'), idx = new Map(); let lista = null;
  const indice = () => { if (lista) return; lista = sitios.map(s => ({ s, a: alias(s) })); for (const { s, a } of lista) for (const x of new Set([...[s.nombre, s.ppt, s.planNom, s.dir].map(clave).filter(Boolean), ...(esNumero(s.nombre) ? a : []), ...(norm(s.id).length >= 4 ? [norm(s.id)] : [])])) (idx.get(x) || idx.set(x, []).get(x)).push(s); };
  return grupos.flatMap(g => {
    if (g.key.startsWith('r:') || !g.fotos.length || equivalencias[g.key]) return [g];
    const ya = hechos.get(g); if (ya?.firma === firma) return ya.r;
    indice(); const r = separa(g); hechos.set(g, { firma, r }); return r;
  });
  function separa(g) {
    const ruta = g.ruta || [], ultima = ruta.at(-1) || '', suelta = !ruta.length || esEstado(ultima), aca = esEstado(ultima) ? ultima : g.estado;
    const busca = (t, edo) => { const l = idx.get(clave(t)) || []; return /^\d{1,2}$/.test(t) ? [] : l.filter(s => !edo || !s.edo || zona(edo) === zona(s.edo)); };
    if (!suelta) for (const x of [...ruta].reverse()) { if (esEstado(x)) break; if (busca(x, aca).length) return [g]; }
    const P = g.fotos.map(f => { const { t, estado, entero } = partes(f.nombre); return { f, t, edo: estado || aca, entero }; });
    const bases = new Set(P.map(p => clave(p.t))), camino = p => {
      const L = []; for (const t0 of [p.t, p.t.replace(/^\d{1,3}\s*[.)_-]\s*/, '')]) for (let t = t0, i = 0; t && i < 6; i++) {
        if (!L.includes(t)) L.push(t);
        const m = t.match(/^(.*\S)\s+(\d{1,2})$/);   // "Reforma 2": solo es consecutivo si existe "Reforma 1" o "Reforma"
        t = sinCola(t) || (m && (idx.has(clave(m[1])) || ['', ' 1', ' 01'].some(x => bases.has(clave(m[1] + x)))) ? m[1].trim() : '');
      } return L; };
    const m = new Map(), quedan = []; let exactos = 0, buenos = 0;
    for (const p of P) {
      // "México - Diagonal San José": lo que parece estado puede ser parte del nombre del sitio.
      if (p.entero && camino({ t: p.entero }).some(t => busca(t, aca).length)) { p.t = p.entero; p.edo = aca; }
      if (CAMARA.test(norm(p.t)) && !busca(p.t, p.edo).length && !camino(p).some(t => busca(t, p.edo).length)) { quedan.push(p.f); continue; }
      const L = camino(p); let nombre = '', k = '';
      for (const t of L) { const s = busca(t, p.edo); if (s.length) { nombre = s.length === 1 ? s[0].ppt : t; k = s.length === 1 ? s[0].k : ''; break; } }
      if (!nombre) { const corto = L.filter(t => !CAMARA.test(norm(t))); nombre = (p.t.match(/^\d{1,3}\s*[.)]\s/) ? corto.at(-1) : corto.filter(t => p.t.startsWith(t)).at(-1)) || p.t; }
      const c = k ? 's:' + k : norm(p.edo) + '/' + norm(nombre);
      if (!m.has(c)) { m.set(c, { key: `n:${g.key}|${c}`, nombre, estado: p.edo || '', ruta: [...ruta, nombre], url: g.url, otros: 0, fotos: [], porNombre: true, ...(k ? { sitio: k } : {}) }); if (k) exactos++; }
      m.get(c).fotos.push(p.f);
    }
    if (!suelta && exactos < 2) {
      // Carpeta con otro nombre: se separa solo si no se parece a ningún sitio y sus archivos sí, a varios.
      const pr = t => Math.max(0, ...lista.map(({ s }) => Math.max(parecido(t, s.nombre), parecido(t, s.ppt), parecido(t, s.dir) * 0.9)));
      if (pr(g.nombre) < 0.5) for (const x of m.values()) if (x.sitio || pr(x.nombre) >= 0.6) buenos++;
      if (buenos < 2) return [g];
    }
    if (!m.size) return [g];
    return [...m.values(), ...(quedan.length || g.otros ? [{ ...g, key: `n:${g.key}|?`, resto: true, nombre: 'Fotos sin nombre de sitio', estado: aca || '', fotos: quedan }] : [])];
  }
}

export function asignar(sitios, grupos, equivalencias = {}) {
  grupos = porNombre(sitios, grupos, equivalencias);
  const ix = sitios.map(s => ({ s, a: alias(s) })), porK = new Map(sitios.map(s => [s.k, s]));
  const fotos = new Map(sitios.map(s => [s.k, []])), carpetas = new Map(sitios.map(s => [s.k, []])), pendientes = [], ignorados = [];
  const poner = (k, g) => { const ya = new Set(fotos.get(k).map(f => f.id)); for (const f of g.fotos) if (!ya.has(f.id)) fotos.get(k).push(f); carpetas.get(k).push(g); };
  for (const g of grupos) {
    const eq = equivalencias[g.key];
    if (eq === '-') { ignorados.push(g); continue; }
    if (eq && porK.has(eq)) { poner(eq, g); continue; }
    if (g.sitio && porK.has(g.sitio)) { poner(g.sitio, g); continue; }
    if (g.resto && !g.fotos.length) continue;   // solo quedaron videos u otros archivos
    const mismaZona = s => !g.estado || !s.edo || zona(g.estado) === zona(s.edo);
    // Si las fotos están en una subcarpeta ("Noche") también cuenta el nombre de las carpetas que la contienen, hasta el estado.
    const nombres = [g.nombre]; if (!g.key.startsWith('r:')) for (const x of (g.ruta || []).slice(0, -1).reverse()) { if (esEstado(x)) break; nombres.push(x); }
    const n = norm(g.nombre), exactos = nombres.map(x => ix.filter(y => mismaZona(y.s) && y.a.has(norm(x)))).find(x => x.length) || [];
    if (exactos.length === 1) { poner(exactos[0].s.k, g); continue; }
    const cerca = g.estado ? nombres : [g.nombre];
    const sug = ix.filter(x => mismaZona(x.s)).map(({ s, a }) => ({ s, p: a.has(n) ? 1 : Math.max(...cerca.map(x => Math.max(parecido(x, s.nombre), parecido(x, s.ppt) * 0.98, parecido(x, s.dir) * 0.9))) }))
      .filter(x => x.p >= 0.2).sort((x, y) => y.p - x.p).slice(0, 5);
    pendientes.push({ g, sug, clara: !!sug[0] && sug[0].p >= 0.6 && sug[0].p - (sug[1]?.p || 0) >= 0.12 });
  }
  return { fotos, carpetas, pendientes, ignorados, sueltas: grupos.filter(g => g.porNombre).length };
}

// ---------------------------------------------------------------- estado de cada sitio
export const ESTADOS = ['Sin foto', 'Por revisar', 'Incompleta', 'Completa', 'Regresar', 'No hay'];
// Los cuatro estatus que se muestran en Avance, Control y Fotos.
export const ESTATUS = { Completa: 'Comprobado', 'Por revisar': 'En revisión', Incompleta: 'En revisión', Regresar: 'Con observaciones', 'No hay': 'Con observaciones', 'Sin foto': 'Pendiente' };
// Fotos de una ubicación: las elegidas en la app más las que se agregaron por fuera (sel.extra, se escribe en Control).
export const numFotos = sel => (sel?.fotos?.length || 0) + (sel?.extra || 0);
export function estadoSitio(sel, nFotos, meta) {
  if (sel?.marca === 'nohay') return 'No hay';
  if (sel?.marca === 'regresar') return 'Regresar';
  const n = numFotos(sel);
  if (sel?.marca === 'revision') return n ? 'Incompleta' : 'Por revisar';
  if (sel?.marca === 'completa' || (n && n >= meta)) return 'Completa';
  return n ? 'Incompleta' : nFotos ? 'Por revisar' : 'Sin foto';
}
export function avance(c) {
  const t = Object.fromEntries(ESTADOS.map(e => [e, 0]));
  for (const s of c.sitios || []) t[estadoSitio(c.seleccion?.[s.k], c.conteo?.[s.k] || 0, c.porSitio || 2)]++;
  const total = c.sitios?.length || 0;
  return { t, total, pct: total ? Math.floor(t.Completa / total * 100) : 0 };
}

// ---------------------------------------------------------------- ZIP
import { readEntry } from './zip.js';
const IMG = /\.(jpe?g|png|webp)$/i, OTRAS = /\.(heic|heif|tiff?|gif|bmp|mp4|mov|avi|dng)$/i;
const base = p => p.split('/').pop(), sinExt = n => n.replace(/\.[^.]+$/, '');
const tipo = n => /\.png$/i.test(n) ? 'image/png' : /\.webp$/i.test(n) ? 'image/webp' : 'image/jpeg';
const utiles = zip => zip.entries.filter(e => !e.dir && !e.name.startsWith('__MACOSX/') && !base(e.name).startsWith('._'));
const foto = (zip, e, id) => ({ id, nombre: base(e.name), src: { zip, entry: e }, blob: () => readEntry(zip, e, tipo(e.name)) });

// ZIP con la misma estructura de Drive: Estado / Ubicación / fotos (o Ubicación / fotos).
export function gruposDeZip(zip) {
  const m = new Map();
  for (const e of utiles(zip)) {
    const esFoto = IMG.test(e.name); if (!esFoto && !OTRAS.test(e.name)) continue;
    const dirs = e.name.split('/').slice(0, -1), ruta = dirs.join('/');
    if (!m.has(ruta)) m.set(ruta, { key: 'z:' + (norm(dirs.slice(-2).join('/')) || 'RAIZ'), nombre: dirs.at(-1) || 'Fotos sueltas', estado: '', ruta: dirs, otros: 0, fotos: [] });
    const g = m.get(ruta);
    if (esFoto) g.fotos.push(foto(zip, e, 'z:' + dirs.slice(-1).concat(base(e.name)).join('/'))); else g.otros++;
  }
  const out = [...m.values()];
  for (const g of out) g.estado = g.ruta.slice(0, -1).reverse().find(esEstado) || '';
  return out;
}
const CONOCIDOS = new Set('CDMX,AGUASCALIENTES,BAJACALIFORNIA,BAJACALIFORNIASUR,CAMPECHE,CHIAPAS,CHIHUAHUA,COAHUILA,COLIMA,DURANGO,GUANAJUATO,GUERRERO,HIDALGO,JALISCO,MICHOACAN,MORELOS,NAYARIT,NUEVOLEON,OAXACA,PUEBLA,QUERETARO,QUINTANAROO,SANLUISPOTOSI,SINALOA,SONORA,TABASCO,TAMAULIPAS,TLAXCALA,VERACRUZ,YUCATAN,ZACATECAS'.split(','));
export const esEstado = n => CONOCIDOS.has(zona(n));

// ZIP de Media Nitro + su reporte (columnas Dirección y FotoCódigos; el código es el nombre del archivo).
export function gruposDeReporte(zip, rows) {
  const hi = rows.findIndex(r => { const h = Array.from(r, norm); return h.includes('FOTOCODIGOS') && (h.includes('DIRECCION') || h.includes('UBICACION')); });
  if (hi < 0) return null;
  const H = Array.from(rows[hi], norm), col = (...n) => n.map(x => H.indexOf(x)).find(i => i >= 0) ?? -1;
  const c = { dir: col('DIRECCION', 'UBICACION'), cod: col('FOTOCODIGOS'), prov: col('PROVEEDOR', 'MEDIAOWNER'), edo: col('ESTADO'), com: col('ESTATUS') };
  const porCod = new Map(); for (const e of utiles(zip)) if (IMG.test(e.name)) porCod.set(sinExt(base(e.name)).toUpperCase(), e);
  const m = new Map(), faltan = new Set(), usados = new Set();
  for (const r of rows.slice(hi + 1)) {
    const dir = limpio(r[c.dir]); if (!dir) continue;
    const k = 'r:' + norm(r[c.prov]) + '|' + norm(dir);
    if (!m.has(k)) m.set(k, { key: k, nombre: dir, estado: esEstado(limpio(r[c.edo])) ? limpio(r[c.edo]) : '', ruta: ['Reporte', limpio(r[c.prov])].filter(Boolean), otros: 0, fotos: [], comentarios: [] });
    const g = m.get(k), com = limpio(r[c.com]); if (com && !/^sin problemas?$/i.test(com) && !g.comentarios.includes(com)) g.comentarios.push(com);
    for (const cod of String(r[c.cod] ?? '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean)) {
      const e = porCod.get(cod); if (!e) { faltan.add(cod); continue; }
      usados.add(cod); if (!g.fotos.some(f => f.id === 'z:' + cod)) g.fotos.push(foto(zip, e, 'z:' + cod));
    }
  }
  return { grupos: [...m.values()], faltan: [...faltan], sinReferencia: porCod.size - usados.size };
}
