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

export function asignar(sitios, grupos, equivalencias = {}) {
  const ix = sitios.map(s => ({ s, a: alias(s) })), porK = new Map(sitios.map(s => [s.k, s]));
  const fotos = new Map(sitios.map(s => [s.k, []])), carpetas = new Map(sitios.map(s => [s.k, []])), pendientes = [], ignorados = [];
  const poner = (k, g) => { const ya = new Set(fotos.get(k).map(f => f.id)); for (const f of g.fotos) if (!ya.has(f.id)) fotos.get(k).push(f); carpetas.get(k).push(g); };
  for (const g of grupos) {
    const eq = equivalencias[g.key];
    if (eq === '-') { ignorados.push(g); continue; }
    if (eq && porK.has(eq)) { poner(eq, g); continue; }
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
  return { fotos, carpetas, pendientes, ignorados };
}

// ---------------------------------------------------------------- estado de cada sitio
export const ESTADOS = ['Sin foto', 'Por revisar', 'Incompleta', 'Completa', 'Regresar', 'No hay'];
// Los cuatro estatus que se muestran en Avance, Control y Fotos.
export const ESTATUS = { Completa: 'Comprobado', 'Por revisar': 'En revisión', Incompleta: 'En revisión', Regresar: 'Con observaciones', 'No hay': 'Con observaciones', 'Sin foto': 'Pendiente' };
export function estadoSitio(sel, nFotos, meta) {
  if (sel?.marca === 'nohay') return 'No hay';
  if (sel?.marca === 'regresar') return 'Regresar';
  const n = sel?.fotos?.length || 0;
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
