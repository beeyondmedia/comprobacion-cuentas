// Google Drive (API v3): recorre la carpeta de la campaña (Estado / Ubicación / fotos), a cualquier profundidad.
// Solo lee; lo único que crea es la presentación de Slides cuando se pide.
import { esEstado } from './fotos.js';
const API = 'https://www.googleapis.com/drive/v3/files', DIR = 'application/vnd.google-apps.folder', ATAJO = 'application/vnd.google-apps.shortcut';
export const SCOPES = ['https://www.googleapis.com/auth/drive.readonly', 'https://www.googleapis.com/auth/drive.file'];

export class ErrorDrive extends Error { constructor(m, status) { super(m); this.status = status; } }
export function idCarpeta(txt) {
  const t = String(txt || '').trim(), m = t.match(/\/folders\/([\w-]{10,})/) || t.match(/[?&]id=([\w-]{10,})/) || t.match(/^([\w-]{15,})$/);
  return m ? m[1] : '';
}
async function pedir(url, token, opt = {}, intento = 0) {
  let r;
  try { r = await fetch(url, { ...opt, headers: { ...opt.headers, Authorization: 'Bearer ' + token } }); }
  catch (e) { if (intento < 3) { await espera(intento); return pedir(url, token, opt, intento + 1); } throw new ErrorDrive('No hay conexión con Google Drive.', 0); }
  if (r.ok) return r;
  let msg = '', razon = ''; try { const j = await r.json(); msg = j.error?.message || ''; razon = j.error?.errors?.[0]?.reason || ''; } catch { /* sin detalle */ }
  if ((r.status === 429 || r.status >= 500 || /rateLimit/i.test(razon)) && intento < 4) { await espera(intento); return pedir(url, token, opt, intento + 1); }
  throw new ErrorDrive(r.status === 401 ? 'La conexión con Drive caducó. Vuelve a conectarte.' : r.status === 404 ? 'No encontré esa carpeta o tu cuenta no tiene acceso.'
    : /has not been used|disabled|accessNotConfigured/i.test(msg + razon) ? 'Falta habilitar la API de Google Drive en el proyecto (ver README, paso 3).' : `Drive respondió ${r.status}: ${msg}`, r.status);
}
const espera = n => new Promise(r => setTimeout(r, 400 * 2 ** n + Math.random() * 200));
const TODOS = 'supportsAllDrives=true';

async function hijos(ids, token) {
  const out = [];
  let page = '';
  do {
    const q = `(${ids.map(i => `'${i}' in parents`).join(' or ')}) and trashed = false`;
    const p = new URLSearchParams({ q, pageSize: '1000', orderBy: 'name_natural', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
      fields: 'nextPageToken,files(id,name,mimeType,parents,thumbnailLink,createdTime,shortcutDetails)', ...(page ? { pageToken: page } : {}) });
    const j = await (await pedir(API + '?' + p, token)).json();
    out.push(...(j.files || [])); page = j.nextPageToken || '';
  } while (page);
  return out;
}

export async function leerCarpeta(id, token, onProgress) {
  const raiz = await (await pedir(`${API}/${id}?fields=id,name,mimeType&${TODOS}`, token)).json();
  if (raiz.mimeType !== DIR) throw new ErrorDrive('Ese link es de un archivo; necesito el link de la carpeta.', 400);
  const nodos = new Map([[id, { nombre: raiz.name, ruta: [] }]]), grupos = new Map();
  let nivel = [id], nFotos = 0;
  while (nivel.length) {
    const lotes = []; for (let i = 0; i < nivel.length; i += 20) lotes.push(nivel.slice(i, i + 20));
    const sig = [];
    for (let i = 0; i < lotes.length; i += 4) await Promise.all(lotes.slice(i, i + 4).map(async lote => {
      // Con una sola carpeta el padre es seguro; con varias se toma de "parents".
      for (const f of await hijos(lote, token)) {
        const padre = lote.length === 1 ? lote[0] : (f.parents || []).find(p => lote.includes(p)); if (!padre) continue;
        const mime = f.mimeType === ATAJO ? f.shortcutDetails?.targetMimeType : f.mimeType, fid = f.mimeType === ATAJO ? f.shortcutDetails?.targetId : f.id;
        const p = nodos.get(padre);
        if (mime === DIR) { if (!nodos.has(fid)) { nodos.set(fid, { nombre: f.name, ruta: [...p.ruta, f.name] }); sig.push(fid); } continue; }
        const img = /^image\/(jpeg|png|webp)$/.test(mime || ''); if (!img && !/^(image|video)\//.test(mime || '')) continue;
        if (!grupos.has(padre)) grupos.set(padre, { key: 'd:' + padre, nombre: p.nombre, ruta: p.ruta, estado: p.ruta.slice(0, -1).reverse().find(esEstado) || '', url: 'https://drive.google.com/drive/folders/' + padre, otros: 0, fotos: [] });
        const g = grupos.get(padre);
        if (img) { g.fotos.push({ id: 'd:' + fid, nombre: f.name, thumb: f.thumbnailLink || '', fecha: f.createdTime || '' }); nFotos++; } else g.otros++;
      }
      onProgress?.({ carpetas: nodos.size - 1, fotos: nFotos });
    }));
    nivel = sig;
  }
  return { nombre: raiz.name, grupos: [...grupos.values()], fotos: nFotos };
}
export const bajar = async (fotoId, token) => (await pedir(`${API}/${fotoId.replace(/^d:/, '')}?alt=media&${TODOS}`, token)).blob();

// Sube la PPT y Google la convierte a Slides (máximo 100 MB por conversión).
export const MAX_SLIDES = 100 * 1024 * 1024;
export async function crearSlides(blob, nombre, token) {
  if (blob.size > MAX_SLIDES) throw new ErrorDrive(`La PPT pesa ${Math.round(blob.size / 1048576)} MB y Google Slides convierte hasta 100 MB. Usa fotos en calidad Ligera.`, 413);
  const tipo = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  const r = await pedir('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink&' + TODOS, token, { method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': tipo }, body: JSON.stringify({ name: nombre, mimeType: 'application/vnd.google-apps.presentation' }) });
  const sesion = r.headers.get('Location'); if (!sesion) throw new ErrorDrive('Drive no aceptó iniciar la subida.', 0);
  return (await pedir(sesion, token, { method: 'PUT', headers: { 'Content-Type': tipo }, body: blob })).json();
}
