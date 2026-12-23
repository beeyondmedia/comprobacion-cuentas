// Modo demostración: mismas funciones que backend-firebase.js, todo guardado en este navegador.
import * as L from './local.js';
import { campanaDemo, baseDemo } from './demo.js';
import { comprimir, partir } from './base.js';
export const demo = true;
let D; const oyentes = new Set(), clon = x => x == null ? null : structuredClone(x);
let cola = Promise.resolve();
const avisar = () => { cola = cola.then(() => L.pon('demo', D)).catch(() => {}); for (const o of oyentes) o(); };
export async function init(cb) {
  D = await L.lee('demo').catch(() => null);
  if (!D) {
    D = { 'usuarios/demo@beeyondmedia.com': { nombre: 'Demostración', rol: 'admin', activo: true }, 'cuentas/uber': { nombre: 'Uber Eats', titulo: 'TESTIGOS DE CAMPAÑA UBER EATS' } };
    const filas = baseDemo(); D['campanas/demo'] = campanaDemo(filas);
    await guardarBase({ version: 'demo', total: filas.length, archivo: 'Base de ejemplo', en: new Date().toISOString(), por: 'demo', partes: 1 }, partir(await comprimir(filas)));
  }
  cb({ uid: 'demo', email: 'demo@beeyondmedia.com', nombre: 'Demostración' });
}
export const entrar = async () => {}, salir = async () => { await L.quita('demo'); await L.quita('base'); location.hash = ''; location.reload(); };
export const tokenDrive = () => null, olvidarDrive = () => {};
export const conectarDrive = async () => { throw new Error('En la demostración no hay conexión a Drive: usa las fotos de ejemplo o sube un ZIP. Drive se activa al configurar Firebase.'); };
export const leer = async p => clon(D[p]);
export const vigilar = (p, cb) => { const f = () => cb(clon(D[p])); oyentes.add(f); f(); return () => oyentes.delete(f); };
export const vigilarCol = (c, cb) => { const f = () => cb(Object.entries(D).filter(([k]) => k.startsWith(c + '/')).map(([k, v]) => ({ id: k.slice(c.length + 1), ...clon(v) }))); oyentes.add(f); f(); return () => oyentes.delete(f); };
export const guardar = async (p, d) => { D[p] = clon(d); avisar(); };
export const cambiar = async (p, campos) => { for (const [s, v] of campos) { let o = D[p]; for (const k of s.slice(0, -1)) o = o[k] ||= {}; if (v === undefined) delete o[s.at(-1)]; else o[s.at(-1)] = clon(v); } avisar(); };
export const borrar = async p => { delete D[p]; avisar(); };
export const nuevoId = () => 'c' + Date.now().toString(36);
export const primerAdmin = async () => {};
export async function guardarBase(meta, partes) { D['base/meta'] = meta; D['base/partes'] = partes; avisar(); }
export const leerBasePartes = async () => D['base/partes'];
