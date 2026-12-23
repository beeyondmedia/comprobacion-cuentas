// Piezas comunes de la interfaz: plantillas seguras, estado y formatos.
export const $ = (s, r = document) => r.querySelector(s);
// Plantilla segura: todo valor se escapa salvo lo que ya salió de otra plantilla.
export class Raw { constructor(s) { this.s = s; } }
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const pinta = v => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(pinta).join('') : v === false || v == null ? '' : esc(v);
export const h = (t, ...v) => new Raw(t.reduce((a, s, i) => a + s + (i < v.length ? pinta(v[i]) : ''), ''));
export const poner = (el, x) => { if (el) el.innerHTML = pinta(x); };
export const nf = n => Number(n || 0).toLocaleString('es-MX'), plural = (n, a, b = a + 's') => `${nf(n)} ${n === 1 ? a : b}`;
export const ubis = n => plural(n, 'ubicación', 'ubicaciones');
export const fecha = iso => iso ? new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const F0 = () => ({ camp: '', per: '', edo: '', prov: '', esp: '', st: '', desde: '', hasta: '', q: '' });
export const S = { user: null, yo: null, cuentas: [], camps: [], usuarios: [], cuenta: '', base: null, meta: undefined, fuentes: {}, ppts: {}, ent: { edo: '', sinFoto: true, verMapa: false }, filtro: { edo: '', est: '', q: '' }, F: F0(), ocupado: '' };
export const editor = () => ['editor', 'admin'].includes(S.yo?.rol), admin = () => S.yo?.rol === 'admin';
export const camp = id => S.camps.find(c => c.id === id);
export const deCuenta = (archivadas = false) => S.camps.filter(c => c.cuenta === S.cuenta && (archivadas || c.activo !== false));

const MES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
export const PERIODOS = ['Única', 'Previa', 'Durante'];
export function fechasTxt(c) {
  const p = v => (/^\d{4}-\d\d-\d\d$/.test(v || '') ? v.split('-').map(Number) : null), a = p(c.ini), b = p(c.fin);
  if (!a && !b) return ''; if (!a || !b) { const x = a || b; return `${a ? 'Desde el' : 'Hasta el'} ${x[2]} de ${MES[x[1] - 1]}`; }
  if (c.ini === c.fin) return `${a[2]} de ${MES[a[1] - 1]}`;
  return a[0] !== b[0] ? `${a[2]} de ${MES[a[1] - 1]} ${a[0]} al ${b[2]} de ${MES[b[1] - 1]} ${b[0]}` : a[1] === b[1] ? `${a[2]} al ${b[2]} de ${MES[b[1] - 1]}` : `${a[2]} de ${MES[a[1] - 1]} al ${b[2]} de ${MES[b[1] - 1]}`;
}
// "14/12/26 - 28/02/27" del plan → { ini, fin }
export function fechasDe(txt) {
  const l = [...String(txt || '').matchAll(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/g)].map(m => +m[2] >= 1 && +m[2] <= 12 && +m[1] <= 31 ? `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '').filter(Boolean).sort();
  return { ini: l[0] || '', fin: l.at(-1) || '' };
}
