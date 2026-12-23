// Almacén del navegador (IndexedDB): copia de la base y, en modo demostración, todos los datos.
let db;
const abrir = () => db ||= new Promise((ok, no) => { const r = indexedDB.open('bc-cuentas', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const op = async (modo, fn) => { const t = (await abrir()).transaction('kv', modo), r = fn(t.objectStore('kv')); return new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
export const lee = k => op('readonly', s => s.get(k));
export const pon = (k, v) => op('readwrite', s => s.put(v, k));
export const quita = k => op('readwrite', s => s.delete(k));
