// Firebase (plan gratuito): Google como inicio de sesión + Cloud Firestore.
// El mismo inicio de sesión da el permiso de Drive, así no hay que crear credenciales aparte.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import * as A from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import * as F from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { FIREBASE_CONFIG, DOMINIO } from './config.js';
import { SCOPES } from './drive.js';

const app = initializeApp(FIREBASE_CONFIG), auth = A.getAuth(app), db = F.getFirestore(app);
auth.languageCode = 'es';
const ref = p => F.doc(db, ...p.split('/'));
const proveedor = scopes => { const p = new A.GoogleAuthProvider(); p.setCustomParameters({ hd: DOMINIO, ...(auth.currentUser ? { login_hint: auth.currentUser.email } : { prompt: 'select_account' }) }); for (const s of scopes) p.addScope(s); return p; };
export const demo = false;
export const init = cb => A.onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, email: u.email.toLowerCase(), nombre: u.displayName || u.email } : null));
export const entrar = () => A.signInWithPopup(auth, proveedor([]));
export const salir = () => { token = null; return A.signOut(auth); };

let token = null;   // { t, exp }: solo en memoria; Google lo da por 1 hora
export const tokenDrive = () => token && token.exp > Date.now() ? token.t : null;
export async function conectarDrive() {
  const r = await A.reauthenticateWithPopup(auth.currentUser, proveedor(SCOPES)), t = A.GoogleAuthProvider.credentialFromResult(r)?.accessToken;
  if (!t) throw new Error('Google no dio acceso a Drive.');
  token = { t, exp: Date.now() + 55 * 60000 }; return t;
}
export const olvidarDrive = () => { token = null; };

export const leer = async p => { const s = await F.getDoc(ref(p)); return s.exists() ? s.data() : null; };
export const vigilar = (p, cb, err) => F.onSnapshot(ref(p), s => cb(s.exists() ? s.data() : null), err);
export const vigilarCol = (c, cb, err) => F.onSnapshot(F.collection(db, c), s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), err);
export const guardar = (p, data) => F.setDoc(ref(p), data);
// campos: [[['seleccion', k], valor], …]; valor undefined borra el campo. Cada campo se guarda por separado,
// así dos personas pueden elegir fotos de ubicaciones distintas al mismo tiempo sin encimarse.
export const cambiar = (p, campos) => { const [f, ...r] = campos.map(([s, v]) => [new F.FieldPath(...s), v === undefined ? F.deleteField() : v]); return F.updateDoc(ref(p), f[0], f[1], ...r.flat()); };
export const borrar = p => F.deleteDoc(ref(p));
export const nuevoId = () => F.doc(F.collection(db, 'campanas')).id;
// Primera persona del dominio: se da de alta como administradora (las reglas solo lo permiten una vez).
export async function primerAdmin(u) {
  const b = F.writeBatch(db); b.set(ref('config/inicio'), { por: u.email, en: new Date().toISOString() });
  b.set(ref('usuarios/' + u.email), { nombre: u.nombre, rol: 'admin', activo: true }); await b.commit();
}
export async function guardarBase(meta, partes) {
  const antes = await leer('base/meta');
  for (const [i, p] of partes.entries()) await F.setDoc(ref(`base/${meta.version}-${i}`), { d: F.Bytes.fromUint8Array(p) });
  await F.setDoc(ref('base/meta'), meta);
  if (antes) for (let i = 0; i < antes.partes; i++) await borrar(`base/${antes.version}-${i}`).catch(() => {});
}
export const leerBasePartes = meta => Promise.all(Array.from({ length: meta.partes }, async (_, i) => { const d = await leer(`base/${meta.version}-${i}`); if (!d) throw new Error('La base se está actualizando. Recarga en un momento.'); return d.d.toUint8Array(); }));
