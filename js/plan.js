// Lee el plan de la campaña y enlaza cada renglón con la base de soportes.
import { norm, limpio, nombrePpt, esNumero, medidasArte, medidasTexto, cercanos, estadoClave } from './base.js';
import { parecido } from './fotos.js';

const ALIAS = {
  no: ['NO', 'NUM', 'NUMERO', 'SLIDE'], edo: ['ESTADO', 'STATE'], cd: ['CIUDAD', 'CITY', 'PLAZA'], prov: ['MO', 'MEDIAOWNER', 'PROVEEDOR', 'OWNERDEVICE'],
  id: ['ID', 'IDDEVICE', 'DEVICEID'], nom: ['NAME', 'NOMBRE', 'NOMBRECRUDOS', 'UBICACION'], dir: ['DIRECCION', 'ADDRESS'], px: ['SPECSPX', 'SPECS', 'MEDIDAS', 'MEDIDA', 'RESOLUTION', 'RESOLUCION'],
  fmt: ['FORMATO', 'FORMATOS', 'FORMATS'], lat: ['LATITUD', 'LATITUDE', 'LAT'], lng: ['LONGITUD', 'LONGITUDE', 'LONG', 'LNG', 'LON'],
};
function encabezado(row) {
  const H = Array.from(row, norm), c = {};
  for (const [k, al] of Object.entries(ALIAS)) for (const a of al) { const i = H.indexOf(a); if (i >= 0) { c[k] = i; break; } }
  c.per = H.findIndex(h => /^PERIODO/.test(h));
  if (c.nom == null && c.dir == null) return null;
  if ([c.edo, c.cd, c.id, c.px, c.lat, c.prov].filter(x => x != null).length < 2) return null;
  // El plan de Uber pone el nombre bajo "DIRECCIÓN" y la dirección en la columna siguiente, sin título.
  if (c.nom == null) { c.nom = c.dir; c.dir = undefined; }
  if (c.dir == null && !H[c.nom + 1]) c.dir = c.nom + 1;
  return c;
}
// Un plan puede traer varias tablas en la misma hoja (soportes y metro): cada encabezado empieza otra.
export function leerPlan(rows) {
  const out = []; let c = null, seccion = '';
  for (const r of rows) {
    const h = encabezado(r); if (h) { c = h; seccion = ''; continue; }
    if (!c) continue;
    const g = k => c[k] == null || c[k] < 0 ? '' : limpio(r[c[k]]);
    const llenas = Array.from(r).filter(x => limpio(x));
    if (llenas.length && !g('px') && !g('id') && !g('edo')) { const t = llenas[0]; if (llenas.length <= 2 && !/^[\d.,]+$/.test(t)) seccion = limpio(t); continue; }
    if (!g('nom') && !g('id')) continue;
    out.push({ no: g('no'), id: g('id').replace(/\.0+$/, ''), nom: g('nom'), dir: g('dir'), edo: g('edo'), cd: g('cd'), prov: g('prov'), px: g('px'), fmt: g('fmt'), lat: g('lat'), lng: g('lng'), per: g('per'), seccion });
  }
  return out;
}
export async function planDeHojas(hojas) {
  for (const h of [...hojas.filter(x => !x.hidden), ...hojas.filter(x => x.hidden)]) { const filas = leerPlan(await h.rows()); if (filas.length) return { hoja: h.name, filas }; }
  throw new Error('No encontré los soportes en el plan. Necesito un encabezado con Ubicación, Dirección o Name y al menos Estado, ID, Specs PX o coordenadas.');
}

// Enlace con la base, de lo más seguro a lo menos: ID → nombre idéntico → coordenadas. Nunca adivina:
// si hay empate o nada claro, el renglón queda "sin enlazar" para elegirlo a mano.
export function enlazar(f, base) {
  if (!base) return null;
  if (f.id && base.porId.has(f.id)) return { d: base.porId.get(f.id), por: 'id' };
  let c = base.porNombre.get(norm(f.nom)) || [];
  if (c.length > 1 && f.edo) { const e = c.filter(d => estadoClave(d.edo) === estadoClave(f.edo)); if (e.length) c = e; }
  if (c.length > 1 && +f.lat) { const near = new Set(cercanos(base, +f.lat, +f.lng, 60).map(x => x.d)), e = c.filter(d => near.has(d)); if (e.length) c = e; }
  if (c.length === 1) return { d: c[0], por: 'nombre' };
  // Puede haber dos soportes en el mismo punto (el "VV 656" está con dos proveedores): decide también la medida del plan.
  const pide = medidasArte(f.px, ''), cabe = d => medidasArte(d.px, d.nota).some(m => pide.some(p => p.w === m.w && p.h === m.h));
  const parecidos = cercanos(base, +f.lat, +f.lng, 25).map(x => ({ ...x, s: Math.max(parecido(f.nom, x.d.nom), parecido(f.nom, x.d.dir)) + (x.m < 3 ? 0.2 : 0) }))
    .filter(x => x.s >= 0.5 && (!pide.length || cabe(x.d))).sort((a, b) => b.s - a.s);
  if (parecidos.length === 1 || (parecidos.length > 1 && parecidos[0].s - parecidos[1].s >= 0.15)) return { d: parecidos[0].d, por: 'coordenadas' };
  return null;
}
const corto = p => limpio(p).replace(/\s*\bDEVICES?\b\s*$/i, '');
// Renglón del plan + soporte de la base = sitio de la campaña.
export function sitio(f, enlace) {
  const d = enlace?.d, nombre = limpio(d?.nom || f.nom), dir = limpio(d?.dir || f.dir);
  const medidas = medidasArte(d?.px || f.px, d?.nota), avisos = [];
  const planM = medidasArte(f.px, ''), distinta = d && planM.length && planM.some(m => !medidas.some(x => x.w === m.w && x.h === m.h));
  if (!d) avisos.push('No está enlazado con la base; se usan los datos del plan.');
  if (distinta) avisos.push(`El plan pide ${medidasTexto(planM)} y la base dice ${medidasTexto(medidas) || 'sin medida'}. Se usa la de la base.`);
  if (esNumero(nombre) && !dir) avisos.push('El nombre es solo un número y no hay dirección: escribe el nombre para la PPT.');
  if (!medidas.length) avisos.push('Sin medida de arte.');
  return { id: d?.id || '', por: enlace?.por || '', nombre, ppt: nombrePpt(nombre, dir), dir, edo: limpio(d?.edo || f.edo), cd: limpio(d?.cd || f.cd), prov: corto(d?.prov || f.prov || f.seccion), cod: d?.cod || '', esp: limpio(d?.venue),
    px: d?.px || f.px, medidas, fmt: limpio(d?.fmt || f.fmt), seg: +d?.seg || 0, nota: String(d?.nota || '').trim(), lat: d?.lat || f.lat, lng: d?.lng || f.lng, per: f.per, planNom: f.nom, avisos };
}
export function armarSitios(filas, base) {
  const usados = new Map();
  return filas.map((f, i) => {
    const s = sitio(f, enlazar(f, base));
    // Clave estable: al volver a subir el plan se conservan las fotos ya elegidas.
    let k = s.id ? 'b' + s.id : 'p' + (norm(f.nom) || norm(f.dir)).slice(0, 80);
    const n = (usados.get(k) || 0) + 1; usados.set(k, n); if (n > 1) k += '~' + n;
    return { k, n: i + 1, ...s };
  });
}
export const mapa = s => +s.lat && +s.lng ? `https://www.google.com/maps?q=${+s.lat},${+s.lng}` : '';

// Plan para el Validador: una medida por proveedor + formato + duración, con sus ubicaciones.
export function planValidador(nombre, sitios) {
  const m = new Map(); let sinMedida = 0, multi = 0;
  for (const s of sitios) {
    if (!s.medidas?.length) { sinMedida++; continue; }
    if (s.medidas.length > 1) multi++;
    for (const [i, d] of s.medidas.entries()) {
      const k = [s.prov, d.w, d.h, s.fmt, s.seg].join('|');
      if (!m.has(k)) m.set(k, { id: 'plan-' + m.size, plan: true, proveedor: s.prov || 'Sin proveedor', nombre: `${d.w}×${d.h} px`, tipo: 'digital', ancho: d.w, alto: d.h, unidad: 'px', escala: 100, formatos: s.fmt, duracionSeg: s.seg || null, tolerancia: 1, notas: '', ubicaciones: [] });
      const q = m.get(k), pieza = s.medidas.length > 1 ? d.et || `medida ${i + 1} de ${s.medidas.length}` : '';
      q.ubicaciones.push({ ubi: s.ppt + (pieza ? ` (${pieza})` : ''), ciudad: s.cd, venue: '', pieza });
      const nota = notaArte(s.nota); if (nota && !q.notas.includes(nota)) q.notas += (q.notas ? ' · ' : '') + nota;
    }
  }
  const reqs = [...m.values()].sort((a, b) => a.proveedor.localeCompare(b.proveedor, 'es') || b.ancho * b.alto - a.ancho * a.alto);
  return { nombre, archivo: 'medidas de la base', filas: sitios.length - sinMedida, sinMedida, multi, reqs };
}
// Del comentario solo interesa al validador lo que habla del arte (no compras mínimas ni códigos).
export const notaArte = t => String(t || '').split(/\n|(?<=\.)\s{1,}(?=[A-ZÁÉÍÓÚ])/).map(limpio).filter(x => medidasEnLinea(x) || /\barte|video|\bjpe?g|\bmp4|dpi|interac|resoluci|invertid|material/i.test(x)).join(' ');
const medidasEnLinea = x => /\d{2,5}\s*(?:px)?\s*[x×]\s*\d{2,5}/i.test(x);
