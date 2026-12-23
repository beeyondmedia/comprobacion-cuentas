// Interfaz: rutas, pantallas y acciones. La lógica vive en base.js, plan.js, fotos.js, drive.js y ppt.js.
import { DEMO, DOMINIO } from './config.js';
import * as Bs from './base.js';
import * as Pl from './plan.js';
import * as Ft from './fotos.js';
import * as Dr from './drive.js';
import * as Pp from './ppt.js';
import * as Pb from './pptbase.js';
import * as Lo from './local.js';
import { readXlsx } from './xlsx.js';
import { openZip } from './zip.js';

const B = await import(DEMO ? './backend-demo.js' : './backend-firebase.js');
const $ = (s, r = document) => r.querySelector(s);
// Plantilla segura: todo valor se escapa salvo lo que ya salió de otra plantilla.
class Raw { constructor(s) { this.s = s; } }
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pinta = v => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(pinta).join('') : v === false || v == null ? '' : esc(v);
const h = (t, ...v) => new Raw(t.reduce((a, s, i) => a + s + (i < v.length ? pinta(v[i]) : ''), ''));
const poner = (el, x) => { if (el) el.innerHTML = pinta(x); };
const nf = n => Number(n || 0).toLocaleString('es-MX'), plural = (n, a, b = a + 's') => `${nf(n)} ${n === 1 ? a : b}`;
const fecha = iso => iso ? new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const ls = { get: k => { try { return localStorage.getItem('bc.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('bc.' + k, v); } catch { /* sin almacenamiento */ } } };
let tT; function toast(m, mal) { const t = $('#toast'); t.textContent = m; t.hidden = false; t.classList.toggle('err', !!mal); clearTimeout(tT); tT = setTimeout(() => t.hidden = true, mal ? 9000 : 3500); }
const falla = e => { if (/popup-closed|cancelled-popup/.test(e?.code || '')) return; console.error(e); toast(e?.code === 'permission-denied' ? 'Tu rol no permite hacer este cambio.' : e?.code === 'auth/popup-blocked' ? 'El navegador bloqueó la ventana de Google. Permite ventanas emergentes para esta página.' : e?.code === 'auth/user-mismatch' ? 'Elige la misma cuenta con la que entraste.' : e?.message || String(e), true); };

const S = { user: null, yo: null, cuentas: [], camps: [], usuarios: [], cuenta: ls.get('cuenta') || '', base: null, meta: undefined, fuentes: {}, ppts: {}, ent: { edo: '', sinFoto: true, verMapa: false }, filtro: { edo: '', est: '', q: '' }, ocupado: '' };
const LOGO = h`<svg class="logo" viewBox="0 0 210 58" role="img" aria-label="Beeyond"><path d="M3 38v15h14" fill="none" stroke="currentColor" stroke-width="5"/><text x="20" y="44" font-family="Rubik,Arial,sans-serif" font-weight="600" font-size="44" textLength="166" lengthAdjust="spacingAndGlyphs" fill="currentColor">Beeyond</text><path d="M193 5h14v15" fill="none" stroke="currentColor" stroke-width="5"/></svg>`;
const editor = () => ['editor', 'admin'].includes(S.yo?.rol), admin = () => S.yo?.rol === 'admin';
const camp = id => S.camps.find(c => c.id === id);
const ruta = () => { const p = location.hash.replace(/^#\/?/, '').split('/'); return { v: p[0] || 'campanas', id: p[1] || '', t: p[2] || 'plan' }; };
const actual = () => ruta().v === 'c' ? camp(ruta().id) : null;

// ---------------------------------------------------------------- sesión
let bajas = [];
function arranca() {
  B.init(async u => {
    bajas.forEach(f => f()); bajas = []; S.user = u; S.yo = null; S.camps = []; S.meta = undefined; S.fuentes = {};
    if (!u) return login();
    if (!DEMO && !u.email.endsWith('@' + DOMINIO)) return login(`Entra con tu cuenta @${DOMINIO}.`);
    try {
      let yo = await B.leer('usuarios/' + u.email);
      if (!yo && !(await B.leer('config/inicio')) && !DEMO) { await B.primerAdmin(u); yo = await B.leer('usuarios/' + u.email); }
      if (!yo?.activo) return login(`${u.email} todavía no tiene acceso. Pide a un administrador que te dé de alta en Usuarios.`);
      S.yo = yo;
    } catch (e) { console.error(e); return login('No se pudo entrar: ' + (e.message || e)); }
    marco();
    const err = e => falla(e);
    bajas = [
      B.vigilarCol('cuentas', c => { S.cuentas = c.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')); if (!c.some(x => x.id === S.cuenta)) S.cuenta = c[0]?.id || ''; lateral(); vistaSiCambia(); }, err),
      B.vigilarCol('campanas', c => { S.camps = c.sort((a, b) => (b.creado || '').localeCompare(a.creado || '')); S.listas = true; vistaSiCambia(); }, err),
      B.vigilar('base/meta', m => { const v = S.meta?.version; S.meta = m; if (m && m.version !== v) cargarBase(m).catch(falla); else vistaSiCambia(); }, err),
      B.vigilarCol('usuarios', u2 => { S.usuarios = u2; if (ruta().v === 'usuarios') vista(); }, err),
    ];
  });
}
function login(msg) {
  poner($('#app'), h`<div class="login">${LOGO}<form id="fLogin"><h1>Comprobación por cuenta</h1><p>Testigos fotográficos y validador de artes.</p>${msg && h`<div class="msg err">${msg}</div>`}<button class="btn primary">Entrar con Google</button>${S.user && h`<button type="button" class="btn" data-a="salir">Usar otra cuenta</button>`}</form></div>`);
}
async function cargarBase(meta) {
  S.base = null; S.cargandoBase = true; vistaSiCambia();
  try {
    const c = await Lo.lee('base').catch(() => null);
    let filas = c?.version === meta.version ? c.filas : null;
    if (!filas) { filas = await Bs.descomprimir(await B.leerBasePartes(meta)); Lo.pon('base', { version: meta.version, filas }).catch(() => {}); }
    if (S.meta?.version !== meta.version) return;
    S.base = Bs.indexar(filas);
  } finally { S.cargandoBase = false; vistaSiCambia(); }
}

// ---------------------------------------------------------------- marco
function marco() {
  poner($('#app'), h`<div class="shell"><aside class="side" id="side"></aside><div class="main">${DEMO && h`<div class="demo" style="margin:12px 0 0;border-radius:8px"><b>Modo demostración.</b> Todo se guarda solo en este navegador. <button class="btn small" data-a="salir">Reiniciar demostración</button></div>`}<div id="vista"></div><div id="val" hidden></div></div></div>`);
  lateral(); vista();
}
function lateral() {
  const v = ruta().v, item = (r, t, ok = true) => ok && h`<a href="#/${r}" ${(v === (r || 'campanas') || (v === 'c' && !r)) ? new Raw('aria-current="page"') : ''}>${t}</a>`;
  poner($('#side'), h`<div class="brand">${LOGO}<b>Comprobación por cuenta</b></div>
    <label class="cuenta"><span>Cuenta</span><select id="selCuenta">${S.cuentas.map(c => h`<option value="${c.id}" ${c.id === S.cuenta ? 'selected' : ''}>${c.nombre}</option>`)}</select></label>
    <nav class="navgroup" aria-label="Secciones">${item('', 'Campañas')}${item('validador', 'Validador de artes')}${item('base', 'Base de soportes')}</nav>
    ${admin() && h`<nav class="navgroup" aria-label="Administración"><span>Administración</span>${item('cuentas', 'Cuentas')}${item('usuarios', 'Usuarios')}</nav>`}
    <div class="me"><b>${S.user.nombre}</b><span class="note">${{ admin: 'Administrador', editor: 'Editor', consulta: 'Consulta' }[S.yo.rol]}</span><div class="row2"><button class="btn small" data-a="tema">Claro / oscuro</button>${!DEMO && h`<button class="btn small" data-a="salir">Salir</button>`}</div></div>`);
}
// Un cambio que llega de otra persona no debe borrar lo que se está escribiendo ni mover la pantalla.
function vistaSiCambia() {
  const a = document.activeElement; if (a && $('#vista')?.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName) && a.type !== 'checkbox') { S.sucia = true; return; }
  if (S.ocupado) { S.sucia = true; return; }
  const r = ruta(); if (r.v === 'c' && r.t === 'fotos' && S.pintada === location.hash && camp(r.id) && S.fuentes[r.id]) return refrescaFotos();
  vista();
}
document.addEventListener('focusout', () => setTimeout(() => { if (S.sucia) { S.sucia = false; vistaSiCambia(); } }, 150));

function vista() {
  const el = $('#vista'); if (!el) return;
  const r = ruta(), V = { campanas: vCampanas, c: vCampana, validador: vValidador, base: vBase, cuentas: vCuentas, usuarios: vUsuarios }[r.v] || vCampanas;
  S.pintada = location.hash; $('#val').hidden = r.v !== 'validador';
  poner(el, V(r)); observa(); if (r.v === 'validador') montaValidador();
}
window.addEventListener('hashchange', () => { if (!S.yo) return; if (ruta().id !== S.entDe) { S.entDe = ruta().id; S.ent.edo = ''; } lateral(); vista(); scrollTo(0, 0); });

// ---------------------------------------------------------------- campañas
const barra = a => h`<div class="bar" title="${a.pct}% completas"><span class="s-ok" style="width:${a.t.Completa / (a.total || 1) * 100}%"></span><span class="s-inc" style="width:${(a.t.Incompleta + a.t['Por revisar']) / (a.total || 1) * 100}%"></span><span class="s-obs" style="width:${a.t.Regresar / (a.total || 1) * 100}%"></span></div>`;
function vCampanas() {
  const cu = S.cuentas.find(c => c.id === S.cuenta), L = S.camps.filter(c => c.cuenta === S.cuenta);
  return h`<div class="pagehead"><h1>Campañas${cu && ` de ${cu.nombre}`}</h1></div>
  ${editor() && !S.cuentas.length ? h`<div class="panel"><p>Primero da de alta una cuenta (por ejemplo, Uber Eats).</p>${admin() && h`<a class="btn primary" href="#/cuentas" style="text-decoration:none">Ir a Cuentas</a>`}</div>` : ''}
  ${editor() && cu && h`<form class="panel" id="fNueva"><h3>Nueva campaña</h3>
    <div class="row"><label class="field" style="flex:1 1 220px"><span>Nombre</span><input type="text" name="nombre" required placeholder="Uber Eats diciembre"></label>
    <label class="field" style="flex:2 1 260px"><span>Plan de la campaña (Excel)</span><input type="file" name="plan" accept=".xlsx" required></label>
    <button class="btn primary" ${!S.base ? 'disabled' : ''}>Crear campaña</button></div>
    ${S.cargandoBase ? h`<p class="note">Cargando la base de soportes…</p>` : !S.meta && S.meta !== undefined ? h`<div class="msg warn">Primero sube la base de soportes en <a href="#/base">Base de soportes</a>: de ahí salen nombres, direcciones y medidas.</div>` : ''}</form>`}
  ${L.length ? h`<div class="camps">${L.map(c => { const a = Ft.avance(c); return h`<a href="#/c/${c.id}/fotos"><b>${c.nombre}</b><div class="big">${a.pct}%</div>${barra(a)}<span class="note">${a.t.Completa} de ${a.total} ubicaciones completas${a.t.Regresar ? ` · ${a.t.Regresar} por regresar` : ''}</span><span class="note">Creada el ${fecha(c.creado)}</span></a>`; })}</div>` : S.listas && h`<div class="empty">Todavía no hay campañas en esta cuenta.</div>`}`;
}
async function leePlan(file) { const { filas } = await Pl.planDeHojas(await readXlsx(file)); return Pl.armarSitios(filas, S.base); }

function vCampana(r) {
  const c = camp(r.id); if (!c) return h`<div class="empty">${S.listas ? 'Esta campaña ya no existe.' : 'Cargando…'}</div>`;
  const T = { plan: ['Plan y ubicaciones', tPlan], fotos: ['Fotos', tFotos], entrega: ['Entrega', tEntrega] }, t = T[r.t] ? r.t : 'fotos';
  return h`<div class="pagehead"><div class="tit"><a class="volver" href="#/">Campañas</a><h1>${c.nombre}</h1></div><a class="btn" style="text-decoration:none" href="#/validador/${c.id}">Validar artes de esta campaña</a></div>
  <nav class="tabs">${Object.entries(T).map(([k, [n]]) => h`<a href="#/c/${c.id}/${k}" ${k === t ? new Raw('aria-current="page"') : ''}>${n}</a>`)}</nav>${T[t][1](c)}`;
}
// ---------- plan
const POR = { id: ['ID', 'p-ok'], nombre: ['Nombre', 'p-ok'], coordenadas: ['Coordenadas', 'p-rev'], manual: ['A mano', 'p-ok'], '': ['Sin enlazar', 'p-bad'] };
function tPlan(c) {
  const E = editor(), sin = c.sitios.filter(s => !s.id).length, av = c.sitios.filter(s => s.avisos?.length).length, q = Bs.norm(S.filtro.q), L = c.sitios.filter(s => (!S.filtro.av || s.avisos?.length) && (!q || Bs.norm(s.ppt + s.dir + s.id + s.prov).includes(q)));
  return h`<div class="pasos"><form class="panel" id="fAjustes"><h3>Datos de la campaña</h3>
      <label class="field"><span>Nombre</span><input type="text" name="nombre" value="${c.nombre}" required ${!E ? 'disabled' : ''}></label>
      <label class="field"><span>Título en la PPT</span><input type="text" name="titulo" value="${c.titulo}" ${!E ? 'disabled' : ''}></label>
      <label class="field"><span>Fotos que se piden por ubicación</span><input type="number" name="porSitio" min="1" max="60" value="${c.porSitio}" ${!E ? 'disabled' : ''}></label>
      ${E && h`<div class="row"><button class="btn primary">Guardar</button>${admin() && h`<button type="button" class="btn danger" data-a="borraCamp">Eliminar campaña</button>`}</div>`}</form>
    <div class="panel"><h3>${plural(c.sitios.length, 'ubicación', 'ubicaciones')}</h3><p>${sin ? `${plural(sin, 'ubicación', 'ubicaciones')} sin enlazar con la base: escribe su ID en la tabla.` : 'Todas enlazadas con la base de soportes.'}${av ? ` ${plural(av, 'ubicación', 'ubicaciones')} con avisos.` : ''}</p>
      ${E && h`<label class="field"><span>Actualizar con otra versión del plan</span><input type="file" id="planNuevo" accept=".xlsx" ${!S.base ? 'disabled' : ''}></label><p class="note">Se conservan las fotos elegidas y los nombres corregidos de las ubicaciones que sigan en el plan.</p>`}</div></div>
  <div class="toolbar" style="margin-top:14px"><label class="grow">Buscar<input type="search" id="q" value="${S.filtro.q}"></label><div class="chips"><button data-a="soloAvisos" aria-pressed="${!!S.filtro.av}">Solo con avisos (${av})</button></div></div>
  <div class="tablebox"><table><thead><tr><th>Nº</th><th>Nombre en la PPT</th><th>Estado</th><th>Medidas de arte</th><th>ID en la base</th><th>Proveedor</th></tr></thead><tbody>${L.map(s => h`<tr data-k="${s.k}"><td class="num">${s.n}</td>
    <td>${E ? h`<input type="text" data-c="ppt" value="${s.ppt}" aria-label="Nombre en la PPT">` : s.ppt}${s.ppt !== s.nombre && h`<span class="sub">En la base: ${s.nombre}</span>`}${(s.avisos || []).map(a => h`<span class="aviso">${a}</span>`)}</td>
    <td>${Bs.estadoTexto(s.edo)}<span class="sub">${s.cd}</span></td><td class="med">${E ? h`<input type="text" data-c="medidas" value="${Bs.medidasTexto(s.medidas)}" aria-label="Medidas de arte">` : Bs.medidasTexto(s.medidas)}<span class="sub">${s.fmt}</span></td>
    <td>${E ? h`<input type="text" data-c="id" value="${s.id}" style="min-width:90px;width:100px" aria-label="ID en la base">` : s.id} <span class="pill ${(POR[s.por] || POR[''])[1]}">${(POR[s.por] || POR[''])[0]}</span></td><td>${s.prov}</td></tr>`)}</tbody></table></div>`;
}
async function editaSitio(c, k, campo, valor) {
  const sitios = structuredClone(c.sitios), i = sitios.findIndex(s => s.k === k), s = sitios[i];
  if (campo === 'ppt') { s.ppt = Bs.limpio(valor) || Bs.nombrePpt(s.nombre, s.dir); s.pptEdit = !!Bs.limpio(valor); }
  if (campo === 'medidas') { const m = Bs.leerMedidas(valor); if (valor.trim() && !m.length) throw new Error('Escribe las medidas así: 510x1550 / 510x1300'); s.medidas = m; s.medEdit = true; s.avisos = (s.avisos || []).filter(a => !/medida|plan pide/i.test(a)); }
  if (campo === 'id') {
    const id = valor.trim(); if (!S.base) throw new Error('La base todavía está cargando.');
    const d = id ? S.base.porId.get(id) : null; if (id && !d) throw new Error(`El ID ${id} no está en la base.`);
    const f = { id, nom: s.planNom, dir: d ? '' : s.dir, edo: s.edo, cd: s.cd, prov: s.prov, px: s.px, fmt: s.fmt, lat: s.lat, lng: s.lng, per: s.per };
    // La clave no cambia: así no se pierden las fotos que ya se habían elegido.
    sitios[i] = { k: s.k, n: s.n, ...Pl.sitio(f, d ? { d, por: 'manual' } : null) }; if (d) sitios[i].avisos = sitios[i].avisos.filter(a => !/plan pide/.test(a));
  }
  await B.cambiar('campanas/' + c.id, [[['sitios'], sitios]]);
}
async function planNuevo(c, file) {
  const nuevos = await leePlan(file), antes = new Map(c.sitios.map(s => [s.k, s]));
  for (const s of nuevos) { const a = antes.get(s.k); if (!a) continue; if (a.pptEdit) { s.ppt = a.ppt; s.pptEdit = true; } if (a.medEdit) { s.medidas = a.medidas; s.medEdit = true; } if (a.por === 'manual') { const { k, n } = s; Object.assign(s, a, { k, n }); } antes.delete(s.k); }
  const conFotos = [...antes.values()].filter(s => c.seleccion?.[s.k]?.fotos?.length).length;
  if (antes.size && !confirm(`${plural(antes.size, 'ubicación ya no viene', 'ubicaciones ya no vienen')} en este plan${conFotos ? ` (${conFotos} con fotos elegidas)` : ''}. ¿Reemplazar el plan?`)) return;
  await B.cambiar('campanas/' + c.id, [[['sitios'], nuevos]]); toast(`Plan actualizado: ${plural(nuevos.length, 'ubicación', 'ubicaciones')}.`);
}

// ---------- fotos
const asigna = c => { const f = S.fuentes[c.id]; return f && Ft.asignar(c.sitios, f.grupos, c.equivalencias || {}); };
function tFotos(c) {
  const f = S.fuentes[c.id], A = asigna(c), a = Ft.avance(c), E = editor();
  return h`<div class="pasos"><form class="panel" id="fDrive"><h3>Fotos en Google Drive</h3><p>Pega el link de la carpeta de la campaña. Adentro debe tener una carpeta por estado y, en cada una, una por ubicación.</p>
      <label class="field"><span>Link de la carpeta</span><input type="url" name="carpeta" value="${c.carpeta}" placeholder="https://drive.google.com/drive/folders/…" ${DEMO ? 'disabled' : ''}></label>
      <div class="row">${DEMO ? h`<button type="button" class="btn primary" data-a="fotosDemo">Usar fotos de ejemplo</button>` : h`<button class="btn primary">${f?.tipo === 'drive' ? 'Sincronizar' : 'Conectar y leer fotos'}</button>`}</div></form>
    <form class="panel" id="fZip"><h3>Fotos en un ZIP</h3><p>Sirve el ZIP con carpetas por ubicación (como lo descarga Drive) o el de Media Nitro junto con su reporte.</p>
      <label class="field"><span>ZIP de fotos</span><input type="file" name="zip" accept=".zip" required></label><label class="field"><span>Reporte en Excel (solo Media Nitro)</span><input type="file" name="rep" accept=".xlsx"></label><button class="btn">Leer ZIP</button></form></div>
  <div id="prog" class="note" role="status" style="margin-top:10px"></div>
  ${f && h`<p class="note">${plural(f.grupos.reduce((x, g) => x + g.fotos.length, 0), 'foto')} en ${plural(f.grupos.length, 'carpeta')} · ${f.nombre}${f.nota ? ' · ' + f.nota : ''}</p>`}
  <div id="pend">${A && pendientes(c, A)}</div>
  ${!f ? h`<div class="empty">Conecta las fotos para empezar a elegir. Avance guardado: ${a.t.Completa} de ${a.total} ubicaciones completas.</div>` : h`<div id="filtros">${filtros(c, A)}</div><div id="sitios">${lista(c, A)}</div>`}`;
}
function pendientes(c, A) {
  const P = A.pendientes, claras = P.filter(p => p.clara).length, E = editor();
  if (!P.length && !A.ignorados.length) return '';
  const ops = [...c.sitios].sort((a, b) => a.ppt.localeCompare(b.ppt, 'es'));
  return h`<div class="panel" style="margin-top:12px"><div class="row" style="align-items:center"><h3 style="margin:0;flex:1">${P.length ? `${plural(P.length, 'carpeta')} por confirmar` : 'Carpetas confirmadas'}</h3>${E && claras > 1 && h`<button class="btn primary" data-a="confClaras">Confirmar las ${claras} sugerencias claras</button>`}${E && A.ignorados.length > 0 && h`<button class="btn" data-a="recupera">Recuperar ${plural(A.ignorados.length, 'ignorada')}</button>`}</div>
    ${P.length > 0 && h`<p style="margin-top:6px">Su nombre no es idéntico al de ninguna ubicación del plan. Revisa la sugerencia; la respuesta queda guardada para la campaña.</p>`}
    ${P.map(p => h`<div class="pend" data-g="${p.g.key}"><div><b>${p.g.nombre}</b><span class="sub">${[p.g.estado, plural(p.g.fotos.length, 'foto')].filter(Boolean).join(' · ')}${p.g.url && h` · <a href="${p.g.url}" target="_blank" rel="noopener">Abrir</a>`}</span></div>
      <select class="${p.clara ? 'cl' : ''}" aria-label="Ubicación para ${p.g.nombre}" ${!E ? 'disabled' : ''}><option value="">Elegir ubicación…</option>${p.sug.length > 0 && h`<optgroup label="Parecidas">${p.sug.map((x, i) => h`<option value="${x.s.k}" ${p.clara && !i ? 'selected' : ''}>${x.s.n}. ${x.s.ppt}</option>`)}</optgroup>`}<optgroup label="Todas">${ops.map(s => h`<option value="${s.k}">${s.n}. ${s.ppt}</option>`)}</optgroup></select>
      ${E ? h`<div class="row"><button class="btn" data-a="confirma">Confirmar</button><button class="btn" data-a="ignora">No es de este plan</button></div>` : h`<span></span>`}</div>`)}</div>`;
}
const estadoDe = (c, A, s) => Ft.estadoSitio(c.seleccion?.[s.k], A.fotos.get(s.k)?.length || 0, c.porSitio);
const pasa = (c, A, s) => { const f = S.filtro, q = Bs.norm(f.q); return (!f.edo || Bs.estadoTexto(s.edo) === f.edo) && (!f.est || estadoDe(c, A, s) === f.est) && (!q || Bs.norm(s.ppt + s.nombre + s.dir + s.id).includes(q)); };
function filtros(c, A) {
  const n = {}; for (const s of c.sitios) { const e = estadoDe(c, A, s); n[e] = (n[e] || 0) + 1; }
  const edos = [...new Set(c.sitios.map(s => Bs.estadoTexto(s.edo)))].filter(Boolean).sort(), comp = n.Completa || 0;
  return h`<div class="toolbar" style="margin-top:14px"><div style="flex:1 1 100%"><b>${comp} de ${c.sitios.length} completas</b> <span class="note">Una ubicación se completa con ${plural(c.porSitio, 'foto elegida', 'fotos elegidas')}.</span></div>
    <label class="grow">Buscar<input type="search" id="q" value="${S.filtro.q}"></label><label>Estado<select id="fEdo"><option value="">Todos</option>${edos.map(e => h`<option ${e === S.filtro.edo ? 'selected' : ''}>${e}</option>`)}</select></label>
    <div class="chips"><button data-est="" aria-pressed="${!S.filtro.est}">Todas</button>${Ft.ESTADOS.filter(e => n[e]).map(e => h`<button data-est="${e}" aria-pressed="${S.filtro.est === e}">${e} (${n[e]})</button>`)}</div></div>`;
}
function lista(c, A) { const L = c.sitios.filter(s => pasa(c, A, s)); return L.length ? L.map(s => tarjeta(c, A, s)) : h`<div class="empty">Ninguna ubicación con estos filtros.</div>`; }
function tarjeta(c, A, s) {
  const F = A.fotos.get(s.k) || [], sel = c.seleccion?.[s.k] || {}, ids = (sel.fotos || []).map(f => f.id), e = estadoDe(c, A, s), E = editor(), G = A.carpetas.get(s.k) || [];
  const faltan = (sel.fotos || []).filter(f => !F.some(x => x.id === f.id)).length, otros = G.reduce((a, g) => a + g.otros, 0), com = G.flatMap(g => g.comentarios || []);
  return h`<section class="sitio" data-k="${s.k}"><header><div><h3>${s.n}. ${s.ppt}</h3><span class="sub">${[Bs.estadoTexto(s.edo), s.prov, s.ppt !== s.nombre ? 'Base: ' + s.nombre : ''].filter(Boolean).join(' · ')}${G.filter(g => g.url).map(g => h` · <a href="${g.url}" target="_blank" rel="noopener">Carpeta</a>`)}</span>
      ${com.map(t => h`<span class="aviso">Reporte: ${t}</span>`)}${faltan > 0 && h`<span class="aviso">${plural(faltan, 'foto elegida ya no está', 'fotos elegidas ya no están')} en las fotos cargadas.</span>`}${otros > 0 && h`<span class="aviso">${plural(otros, 'archivo')} en formato que no se puede usar (HEIC, video…).</span>`}</div>
    <div class="acc"><span class="pill p-${e.replace(/ /g, '-')}">${e}</span><span class="note">${ids.length} de ${c.porSitio}</span>
      ${E && F.length > 0 && h`<button class="btn small" data-a="todas">${ids.length ? 'Quitar todas' : 'Elegir todas'}</button>`}${E && e === 'Incompleta' && h`<button class="btn small" data-m="completa">Dar por completa</button>`}
      ${E && h`<button class="btn small" data-m="regresar" aria-pressed="${sel.marca === 'regresar'}">${sel.marca === 'regresar' ? 'Quitar "Regresar"' : 'Regresar'}</button>`}${E && !ids.length && h`<button class="btn small" data-m="nohay" aria-pressed="${sel.marca === 'nohay'}">${sel.marca === 'nohay' ? 'Quitar "No hay"' : 'No hay'}</button>`}</div></header>
    ${F.length > 0 && h`<div class="fotos">${F.map((f, i) => { const n = ids.indexOf(f.id) + 1; return h`<div class="foto" data-f="${f.id}"><img alt="${f.nombre}" data-min="${f.id}"><button class="ele" aria-pressed="${n > 0}" aria-label="Elegir ${f.nombre}" ${!E ? 'disabled' : ''}></button><span class="num">${n || ''}</span><button class="ver" data-v="${i}">Ver</button></div>`; })}</div>`}</section>`;
}
function refrescaFotos(soloK) {
  const c = actual(), A = c && asigna(c); if (!A) return vista();
  poner($('#pend'), pendientes(c, A)); poner($('#filtros'), filtros(c, A));
  const caja = $('#sitios'); if (!caja) return vista();
  if (soloK) { const s = c.sitios.find(x => x.k === soloK), el = caja.querySelector(`[data-k="${CSS.escape(soloK)}"]`); if (s && el) { const t = document.createElement('div'); poner(t, tarjeta(c, A, s)); cambia(el, t.firstElementChild); } }
  else {
    // Actualiza en su lugar para no perder la posición ni recargar miniaturas.
    const L = c.sitios.filter(s => pasa(c, A, s) || caja.querySelector(`[data-k="${CSS.escape(s.k)}"]`));
    const t = document.createElement('div'); poner(t, L.map(s => tarjeta(c, A, s)));
    const viejos = new Map([...caja.querySelectorAll('.sitio')].map(x => [x.dataset.k, x]));
    if (viejos.size === L.length) for (const n of [...t.children]) { const v = viejos.get(n.dataset.k); if (v && v.outerHTML !== n.outerHTML) cambia(v, n); } else caja.replaceChildren(...t.childNodes);
  }
  observa();
}
function cambia(v, n) { for (const i of n.querySelectorAll('img[data-min]')) { const a = v.querySelector(`img[data-min="${CSS.escape(i.dataset.min)}"]`); if (a?.src) i.replaceWith(a); } v.replaceWith(n); }

// Miniaturas: se piden solo al acercarse a la pantalla. En Drive primero la miniatura de Google y, si el
// navegador no la deja ver, la foto completa con permiso.
const minis = new Map(); let enCurso = 0; const espera = [];
const turno = fn => new Promise((ok, no) => { const va = async () => { enCurso++; try { ok(await fn()); } catch (e) { no(e); } finally { enCurso--; espera.shift()?.(); } }; enCurso < 4 ? va() : espera.push(va); });
const ojo = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { ojo.unobserve(e.target); mini(e.target); } }, { rootMargin: '500px' });
const observa = () => document.querySelectorAll('img[data-min]:not([src]):not([data-ya])').forEach(i => ojo.observe(i));
const fotoPorId = id => { for (const f of Object.values(S.fuentes)) for (const g of f.grupos) { const x = g.fotos.find(y => y.id === id); if (x) return x; } };
async function mini(img) {
  const id = img.dataset.min, f = fotoPorId(id); if (!f) return; img.dataset.ya = 1;
  const reducida = () => { if (!minis.has(id)) { const p = turno(async () => { const b = await createImageBitmap(await f.blob(), { imageOrientation: 'from-image', resizeWidth: 420, resizeQuality: 'medium' }), k = document.createElement('canvas'); k.width = b.width; k.height = b.height; k.getContext('2d').drawImage(b, 0, 0); b.close(); return URL.createObjectURL(await new Promise(r => k.toBlob(r, 'image/jpeg', 0.8))); }); p.catch(() => minis.delete(id)); minis.set(id, p); } return minis.get(id); };
  const plan2 = () => reducida().then(u => { img.onerror = null; img.src = u; }).catch(e => { if (img.parentElement && !img.parentElement.querySelector('.err')) img.insertAdjacentHTML('afterend', pinta(h`<span class="err">No se pudo mostrar. ${e.message}</span>`)); });
  if (f.thumb && !minis.has(id)) { img.referrerPolicy = 'no-referrer'; img.onerror = plan2; img.src = f.thumb.replace(/=s\d+$/, '=s480'); } else plan2();
}
async function guardaSel(c, k, sel) {
  const v = sel.fotos?.length || sel.marca ? { fotos: sel.fotos || [], marca: sel.marca || '', por: S.user.email, en: new Date().toISOString() } : undefined;
  c.seleccion = { ...c.seleccion, [k]: v }; if (!v) delete c.seleccion[k];
  refrescaFotos(k); await B.cambiar('campanas/' + c.id, [[['seleccion', k], v]]);
}
const alterna = (c, k, id) => { const s = c.seleccion?.[k] || {}, f = fotoPorId(id), ya = (s.fotos || []).some(x => x.id === id), fotos = ya ? s.fotos.filter(x => x.id !== id) : [...(s.fotos || []), { id, n: f.nombre }]; return guardaSel(c, k, { fotos, marca: s.marca === 'nohay' || (!fotos.length && s.marca === 'completa') ? '' : s.marca }); };
async function usarFuente(c, f) {
  // Al volver a leer se suelta la fuente anterior, pero las miniaturas ya hechas se aprovechan.
  S.fuentes[c.id] = f; vista(); const A = asigna(c), conteo = Object.fromEntries(c.sitios.map(s => [s.k, A.fotos.get(s.k).length]));
  if (editor() && JSON.stringify(conteo) !== JSON.stringify(Object.fromEntries(c.sitios.map(s => [s.k, c.conteo?.[s.k] || 0])))) await B.cambiar('campanas/' + c.id, [[['conteo'], conteo], ...(f.carpeta ? [[['carpeta'], f.carpeta]] : [])]);
  else if (editor() && f.carpeta && f.carpeta !== c.carpeta) await B.cambiar('campanas/' + c.id, [[['carpeta'], f.carpeta]]);
}
async function leerDrive(c, link) {
  const id = Dr.idCarpeta(link); if (!id) throw new Error('Ese no parece el link de una carpeta de Drive.');
  const token = B.tokenDrive() || await B.conectarDrive(), pr = $('#prog');
  try {
    const r = await Dr.leerCarpeta(id, token, p => { if (pr) pr.textContent = `Leyendo Drive: ${plural(p.carpetas, 'carpeta')}, ${plural(p.fotos, 'foto')}…`; });
    for (const g of r.grupos) for (const f of g.fotos) f.blob = () => { const t = B.tokenDrive(); if (!t) return Promise.reject(new Error('La conexión con Drive caducó: presiona Sincronizar.')); return Dr.bajar(f.id, t); };
    if (!r.fotos) throw new Error('Esa carpeta no tiene fotos JPG, PNG o WEBP.');
    await usarFuente(c, { tipo: 'drive', nombre: r.nombre, grupos: r.grupos, carpeta: link.trim() });
  } catch (e) { if (e.status === 401) B.olvidarDrive(); throw e; } finally { if (pr) pr.textContent = ''; }
}
async function leerZip(c, file, rep) {
  const zip = await openZip(file); let grupos, nota = '';
  if (rep) {
    let r = null; for (const hoja of await readXlsx(rep)) if ((r = Ft.gruposDeReporte(zip, await hoja.rows()))) break;
    if (!r) throw new Error('El reporte no tiene las columnas Dirección y FotoCódigos.');
    grupos = r.grupos.filter(g => g.fotos.length || g.comentarios.length); nota = [r.faltan.length && `${plural(r.faltan.length, 'código')} del reporte no vienen en el ZIP (${r.faltan.slice(0, 5).join(', ')}${r.faltan.length > 5 ? '…' : ''})`, r.sinReferencia && `${plural(r.sinReferencia, 'foto')} del ZIP no están en el reporte`].filter(Boolean).join(' · ');
  } else grupos = Ft.gruposDeZip(zip);
  if (!grupos.some(g => g.fotos.length)) throw new Error('No encontré fotos JPG, PNG o WEBP en el ZIP.');
  await usarFuente(c, { tipo: 'zip', nombre: file.name, grupos, nota });
}
const confirma = (c, pares) => { c.equivalencias = { ...c.equivalencias, ...Object.fromEntries(pares) }; refrescaFotos(); const A = asigna(c); return B.cambiar('campanas/' + c.id, [...pares.map(([g, k]) => [['equivalencias', g], k]), [['conteo'], Object.fromEntries(c.sitios.map(s => [s.k, A.fotos.get(s.k).length]))]]); };

// ---------- visor
let V = null;
async function visor() {
  const el = $('#visor'), { c, k, i } = V, A = asigna(c), F = A.fotos.get(k), f = F[i], s = c.sitios.find(x => x.k === k), n = (camp(c.id).seleccion?.[k]?.fotos || []).findIndex(x => x.id === f.id) + 1;
  el.hidden = false; if (V.url) { URL.revokeObjectURL(V.url); V.url = null; }
  poner(el, h`<div class="vb"><div><b>${s.n}. ${s.ppt}</b><small>${f.nombre} · ${i + 1} de ${F.length}</small></div>${editor() && h`<button class="btn ${n ? 'si' : ''}" data-w="elige">${n ? `Elegida (${n})` : 'Elegir'}</button>`}<button class="btn" data-w="-1">Anterior</button><button class="btn" data-w="1">Siguiente</button><button class="btn" data-w="x">Cerrar</button></div><div class="vi"><span>Cargando…</span></div>`);
  const mio = V; try { const u = URL.createObjectURL(await f.blob()); if (V !== mio || V.i !== i) return URL.revokeObjectURL(u); V.url = u; poner($('.vi', el), h`<img src="${u}" alt="${f.nombre}">`); } catch (e) { poner($('.vi', el), h`<span>No se pudo abrir la foto. ${e.message}</span>`); }
}
function mueve(a) {
  if (!V) return; if (a === 'x') { if (V.url) URL.revokeObjectURL(V.url); V = null; $('#visor').hidden = true; return; }
  if (a === 'elige') { const { c, k, i } = V, cc = camp(c.id); alterna(cc, k, asigna(cc).fotos.get(k)[i].id).catch(falla); V.c = cc; const n = (cc.seleccion?.[k]?.fotos || []).findIndex(x => x.id === asigna(cc).fotos.get(k)[i].id) + 1, b = $('[data-w=elige]'); b.textContent = n ? `Elegida (${n})` : 'Elegir'; b.classList.toggle('si', !!n); return; }
  const n = asigna(V.c).fotos.get(V.k).length; V.i = (V.i + +a + n) % n; visor();
}
$('#visor').addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b) mueve(b.dataset.w); else if (e.target.classList.contains('vi')) mueve('x'); });
document.addEventListener('keydown', e => { if (!V) return; const m = { Escape: 'x', ArrowLeft: -1, ArrowRight: 1, ' ': 'elige', Enter: 'elige' }[e.key]; if (m == null || (m === 'elige' && !editor())) return; e.preventDefault(); mueve(m); });

// ---------- entrega
function itemsDe(c, sinFoto, edo) {
  const A = asigna(c); let perdidas = 0;
  const items = c.sitios.filter(s => !edo || Bs.estadoTexto(s.edo) === edo).map(s => ({ s, fotos: (c.seleccion?.[s.k]?.fotos || []).map(x => { const f = (A?.fotos.get(s.k) || []).find(y => y.id === x.id); if (!f) perdidas++; return f; }).filter(Boolean) }));
  return { items: items.filter(i => i.fotos.length || sinFoto), perdidas };
}
function tEntrega(c) {
  const f = S.fuentes[c.id], n = Object.values(c.seleccion || {}).reduce((a, s) => a + (s.fotos?.length || 0), 0), con = c.sitios.filter(s => c.seleccion?.[s.k]?.fotos?.length).length, edos = [...new Set(c.sitios.map(s => Bs.estadoTexto(s.edo)))].filter(Boolean).sort();
  const cal = ls.get('calidad') === 'ligera' ? 'ligera' : ls.get('calidad') ? 'normal' : 'ligera', o = S.ent, d = c.porDiap || 2;
  return h`${!f && n > 0 && h`<div class="msg warn" style="margin-bottom:12px">Las fotos elegidas están guardadas, pero para armar la entrega hay que volver a cargarlas en <a href="#/c/${c.id}/fotos">Fotos</a>.</div>`}
  <div class="pasos"><form class="panel" id="fEntrega"><h3>Presentación</h3><p>${plural(n, 'foto elegida', 'fotos elegidas')} en ${con} de ${plural(c.sitios.length, 'ubicación', 'ubicaciones')}.</p>
    <label class="field"><span>Título</span><input type="text" name="titulo" value="${c.titulo}" required></label>
    <div class="grid2f"><label class="field"><span>Fotos por diapositiva</span><select name="porDiap">${[1, 2, 3, 4, 5, 6].map(x => h`<option ${x === d ? 'selected' : ''}>${x}</option>`)}</select></label>
    <label class="field"><span>Estado</span><select name="edo"><option value="">Todos</option>${edos.map(e => h`<option ${e === o.edo ? 'selected' : ''}>${e}</option>`)}</select></label></div>
    <fieldset class="calidad"><legend>Calidad de las fotos</legend>
      <label><input type="radio" name="calidad" value="ligera" ${cal === 'ligera' ? 'checked' : ''}> <b>Ligera</b><span>Fotos reducidas. Recomendada para Google Slides y para enviar por correo.</span></label>
      <label><input type="radio" name="calidad" value="normal" ${cal === 'normal' ? 'checked' : ''}> <b>Normal</b><span>Fotos con su resolución original. El archivo pesa mucho más.</span></label></fieldset>
    <label style="display:block;margin-bottom:8px"><input type="checkbox" name="sinFoto" ${o.sinFoto ? 'checked' : ''}> Incluir ubicaciones sin foto, con espacios vacíos</label>
    <label style="display:block;margin-bottom:12px"><input type="checkbox" name="verMapa" ${o.verMapa ? 'checked' : ''}> Mostrar el link "Ver en Google Maps"</label>
    <div class="row"><button class="btn primary" name="acc" value="ppt" id="bPpt">${S.ppts[c.id] ? 'Descargar PPT actualizada' : 'Descargar PPT'}</button>${!DEMO && h`<button class="btn" name="acc" value="slides">Crear en Google Slides</button>`}<button class="btn" name="acc" value="zip">Descargar fotos renombradas</button></div>
    <div id="prog" class="note" role="status" style="margin-top:10px"></div><div class="prog" id="bar" hidden><i></i></div></form>
  <div class="panel"><h3>Así queda cada ubicación</h3><div id="dia">${diapositiva(c, d)}</div><p class="note" style="margin-top:10px">Si una ubicación tiene más fotos, continúa en la diapositiva siguiente.</p></div></div>
  <div class="panel" id="pptBase" style="margin-top:14px">${panelPpt(c)}</div>`;
}
// PPT ya hecha: qué cambiará, qué hay que decidir y qué diapositivas no se reconocieron.
const itemsPpt = c => c.sitios.filter(s => !S.ent.edo || Bs.estadoTexto(s.edo) === S.ent.edo).map(s => ({ s, elegidas: c.seleccion?.[s.k]?.fotos || [] }));
function panelPpt(c) {
  const P = S.ppts[c.id];
  if (!P) return h`<h3>Usar una PPT ya hecha <span class="note">(opcional)</span></h3><p>La app le agrega las ubicaciones que falten, completa las pendientes y suma las fotos nuevas. Lo demás queda igual y tu archivo original no se modifica: descargas una copia. Si la tienes en Google Slides, primero descárgala como PowerPoint (.pptx).</p><label class="field"><span>Presentación (.pptx)</span><input type="file" id="fPpt" accept=".pptx"></label>`;
  const { de, dudas } = Pb.reconocer(P.base, c.sitios, P.manual), Q = itemsPpt(c).map(x => ({ ...x, q: Pb.decidir(de.get(x.s.k), x.elegidas, P.modos[x.s.k]), D: de.get(x.s.k) }));
  const falta = Q.filter(x => x.q.tipo === 'falta' && (x.elegidas.length || S.ent.sinFoto)).length, pend = Q.filter(x => x.q.tipo === 'pendiente' && x.elegidas.length).length, F = Q.filter(x => x.q.tipo === 'fotos'), toca = F.filter(x => x.q.modo === 'reemplazar' || (x.q.modo === 'agregar' && x.q.nuevas.length)).length;
  const ops = [...c.sitios].sort((a, b) => a.ppt.localeCompare(b.ppt, 'es')), num = D => (D.length > 1 ? 'Diapositivas ' : 'Diapositiva ') + D.map(d => d.i).join(', ');
  return h`<div class="row" style="align-items:center"><h3 style="margin:0;flex:1">PPT ya hecha: ${P.base.nombre}</h3><button type="button" class="btn" data-a="quitaPpt">Quitar y hacer una nueva</button></div>
    <p style="margin-top:6px">${plural(P.base.diaps.length, 'diapositiva')}; reconocí ${[...de.values()].filter(l => l.length).length} de ${plural(c.sitios.length, 'ubicación', 'ubicaciones')} del plan.</p>
    <div class="chips resumen"><span class="pill p-ok">${plural(falta, 'ubicación por agregar', 'ubicaciones por agregar')}</span><span class="pill p-ok">${plural(pend, 'pendiente por completar', 'pendientes por completar')}</span><span class="pill p-ok">${plural(toca, 'ubicación con cambio de fotos', 'ubicaciones con cambio de fotos')}</span></div>
    ${dudas.length > 0 && h`<h4>${plural(dudas.length, 'diapositiva')} sin reconocer</h4><p>Si alguna es de una ubicación del plan, indícalo para que no se repita. Si no, se queda como está.</p>${dudas.map(({ d, sug }) => h`<div class="pend"><div><b>Diapositiva ${d.i}</b><span class="sub">${d.textos.filter(t => Bs.norm(t) !== Bs.norm(c.titulo)).slice(0, 2).join(' · ').slice(0, 140) || 'Sin texto'} · ${plural(d.fotos.length + d.otras, 'foto')}</span></div><select data-dia="${d.path}" class="${sug.length ? 'cl' : ''}" aria-label="Ubicación de la diapositiva ${d.i}"><option value="">Dejar como está</option>${sug.length > 0 && h`<optgroup label="Se parece a">${sug.map(s => h`<option value="${s.k}">${s.n}. ${s.ppt}</option>`)}</optgroup>`}<optgroup label="Todas">${ops.map(s => h`<option value="${s.k}">${s.n}. ${s.ppt}</option>`)}</optgroup></select><span></span></div>`)}`}
    ${F.length > 0 && h`<h4>Ubicaciones que ya tienen fotos en la PPT</h4>${F.map(({ s, q, D, elegidas }) => h`<div class="pend"><div><b>${s.n}. ${s.ppt}</b><span class="sub">${num(D)} · ${plural(q.enPpt, 'foto')} en la PPT, ${plural(elegidas.length, 'elegida')} en la app</span>${q.sinNombre > 0 && h`<span class="aviso">No puedo saber si las fotos de la PPT son las mismas que elegiste.</span>`}${q.sobran > 0 && h`<span class="aviso">${plural(q.sobran, 'foto de la PPT ya no está elegida', 'fotos de la PPT ya no están elegidas')}.</span>`}</div>
      <select data-modo="${s.k}" aria-label="Qué hacer con ${s.ppt}"><option value="nada" ${q.modo === 'nada' ? 'selected' : ''}>Dejar como está</option>${q.nuevas.length > 0 && h`<option value="agregar" ${q.modo === 'agregar' ? 'selected' : ''}>Agregar ${plural(q.nuevas.length, 'foto')} a las que ya tiene</option>`}<option value="reemplazar" ${q.modo === 'reemplazar' ? 'selected' : ''}>Cambiar por ${elegidas.length === 1 ? 'la elegida' : `las ${elegidas.length} elegidas`}</option></select><span></span></div>`)}`}`;
}
const pintaPpt = c => { poner($('#pptBase'), panelPpt(c)); const b = $('#bPpt'); if (b) b.textContent = S.ppts[c.id] ? 'Descargar PPT actualizada' : 'Descargar PPT'; };
function diapositiva(c, d) {
  const { items } = itemsDe(c, true), it = items.find(x => x.fotos.length) || items[0]; if (!it) return '';
  const L = Pp.acomodo(it.fotos.length ? Math.min(d, d) : d);
  return h`<div class="dia"><div class="cor"></div><div class="cab">${c.titulo}</div><div class="ubi">${it.s.ppt}</div><div class="edo">${Bs.estadoTexto(it.s.edo).toUpperCase()}</div>${L.map((b, i) => h`<div class="hue" style="left:${b.x * 10}%;top:${b.y / 5.625 * 100}%;width:${b.w * 10}%;height:${b.h / 5.625 * 100}%">${it.fotos[i] && h`<img data-min="${it.fotos[i].id}" alt="">`}</div>`)}</div>`;
}
async function entrega(c, fd, acc) {
  const o = Object.fromEntries(fd), titulo = Bs.limpio(o.titulo), porDiap = +o.porDiap; ls.set('calidad', o.calidad);
  const token = acc === 'slides' ? B.tokenDrive() || await B.conectarDrive() : null;   // antes que nada: la ventana de Google exige el clic
  const { items, perdidas } = itemsDe(c, acc !== 'zip' && !!o.sinFoto, o.edo), P = acc !== 'zip' && S.ppts[c.id];
  if (perdidas && !P) throw new Error(`${plural(perdidas, 'foto elegida no está', 'fotos elegidas no están')} entre las fotos cargadas. Vuelve a cargarlas en Fotos o cámbialas antes de entregar.`);
  if (editor() && (titulo !== c.titulo || porDiap !== c.porDiap)) await B.cambiar('campanas/' + c.id, [[['titulo'], titulo], [['porDiap'], porDiap]]);
  const pr = $('#prog'), bar = $('#bar'), av = (a, b) => { pr.textContent = `Preparando fotos: ${a} de ${b}`; bar.hidden = false; bar.firstElementChild.style.width = a / b * 100 + '%'; };
  const nombre = Pp.safeName([c.nombre, o.edo].filter(Boolean).join(' - '));
  pr.textContent = 'Preparando…';
  try {
    if (acc === 'zip') { const z = await Pp.zipRenombrado(items, av); Pp.descargar(z, `Fotos ${nombre}.zip`); pr.textContent = `Listo: ZIP de ${Math.max(1, Math.round(z.size / 1048576))} MB.`; return; }
    const comun = { titulo, porDiap, calidad: o.calidad, vacios: !!o.sinFoto, verMapa: !!o.verMapa, onProgress: av }, A = asigna(c);
    // Con una PPT ya hecha solo hacen falta las fotos que se van a poner, no todas las elegidas.
    const foto = (s, e) => { const f = (A?.fotos.get(s.k) || []).find(y => y.id === e.id); if (!f) throw new Error(`Falta cargar la foto ${e.n} de ${s.ppt}. Vuelve a cargar las fotos en la pestaña Fotos.`); return f; };
    const r = P ? await Pb.actualizarPpt({ ...comun, base: P.base, manual: P.manual, modos: P.modos, sitios: c.sitios, items: itemsPpt(c), foto }) : await Pp.crearPpt({ ...comun, items }), mb = Math.max(1, Math.round(r.blob.size / 1048576));
    if (acc === 'slides') { pr.textContent = `Subiendo ${mb} MB a Google Slides…`; const j = await Dr.crearSlides(r.blob, `Testigos ${nombre}`, token); poner(pr, h`Listo: <a href="${j.webViewLink}" target="_blank" rel="noopener">abrir la presentación en Google Slides</a>. Quedó en tu Mi unidad.`); return; }
    Pp.descargar(r.blob, `Testigos ${nombre}.pptx`); pr.textContent = `Listo: ${plural(r.diapositivas, 'diapositiva')}, ${mb} MB.${P ? ` Agregué ${plural(r.agregadas, 'ubicación', 'ubicaciones')}, completé ${plural(r.completadas, 'pendiente')} y cambié fotos en ${plural(r.conFotos, 'ubicación', 'ubicaciones')}.` : ''}${r.blob.size > Dr.MAX_SLIDES ? ' Pasa de 100 MB: Google Slides no la podrá convertir. Usa calidad Ligera o descarga por estado.' : ''}`;
  } catch (e) { pr.textContent = ''; throw e; } finally { bar.hidden = true; }
}

// ---------------------------------------------------------------- validador
function vValidador(r) {
  const L = S.camps.filter(c => c.cuenta === S.cuenta), id = r.id || L[0]?.id || '';
  return h`<div class="pagehead"><h1>Validador de artes</h1><label class="field"><span>Revisar contra</span><select id="selVal">${r.id.startsWith('s-') && h`<option value="${r.id}" selected>Soporte ${r.id.slice(2)}</option>`}${L.map(c => h`<option value="${c.id}" ${c.id === id ? 'selected' : ''}>${c.nombre}</option>`)}</select></label></div>${!id && h`<div class="empty">Crea una campaña o elige un soporte en <a href="#/base">Base de soportes</a> para tener medidas contra qué revisar.</div>`}`;
}
let marcoVal, dado = '';
function montaValidador() {
  const r = ruta(), L = S.camps.filter(c => c.cuenta === S.cuenta), id = r.id || L[0]?.id; $('#val').hidden = !id; if (!id) return;
  let plan = null;
  if (id.startsWith('s-')) { const d = S.base?.porId.get(id.slice(2)); if (d) plan = Pl.planValidador(Bs.nombrePpt(d.nom, d.dir), [{ n: 1, ...Pl.sitio({ px: '' }, { d, por: 'manual' }) }]); }
  else { const c = camp(id); if (c) plan = Pl.planValidador(c.nombre, c.sitios); }
  if (!plan) return;
  const firma = id + JSON.stringify(plan), dar = () => { const w = marcoVal.contentWindow; if (typeof w.setPlan !== 'function') return; const t = document.documentElement.dataset.theme; t ? w.document.documentElement.dataset.theme = t : delete w.document.documentElement.dataset.theme; if (firma !== dado) { dado = firma; w.setPlan(plan); } };
  // El marco se conserva al cambiar de sección para no perder los artes ya cargados.
  if (!marcoVal?.isConnected) { dado = ''; marcoVal = document.createElement('iframe'); marcoVal.title = 'Validador de artes'; marcoVal.src = 'validador/index.html'; marcoVal.onload = () => { dado = ''; montaValidador(); }; $('#val').replaceChildren(marcoVal); } else dar();
}

// ---------------------------------------------------------------- base
function vBase() {
  const m = S.meta;
  return h`<div class="pagehead"><h1>Base de soportes</h1></div><div class="pasos"><div class="panel"><h3>${m ? plural(m.total, 'soporte') : 'Sin base'}</h3><p>${m ? `${m.archivo}. Actualizada el ${fecha(m.en)}.` : 'Sube el archivo Devices Full Data.'} La comparten todas las cuentas.</p>
    ${editor() && h`<label class="field"><span>${m ? 'Reemplazar con una versión nueva' : 'Archivo de la base (Excel)'}</span><input type="file" id="fBase" accept=".xlsx"></label><p class="note">No se guardan precios ni alcances. Las campañas ya creadas conservan sus datos.</p>`}<div id="prog" class="note" role="status"></div></div>
    <div class="panel"><h3>Buscar</h3><label class="field"><span>Nombre, dirección, ID o proveedor</span><input type="search" id="qBase" value="${S.qBase || ''}" ${!S.base ? 'disabled' : ''}></label>${S.cargandoBase && h`<p>Cargando la base…</p>`}</div></div><div id="resBase" style="margin-top:14px">${resBase()}</div>`;
}
function resBase() {
  const w = String(S.qBase || '').split(/\s+/).map(Bs.norm).filter(Boolean); if (!S.base || !w.length) return '';
  const R = []; let n = 0; for (const d of S.base.todos) { d._ ||= Bs.norm(d.id) + ' ' + Bs.norm(d.nom) + ' ' + Bs.norm(d.dir) + ' ' + Bs.norm(d.prov) + ' ' + Bs.norm(d.cd); if (w.every(x => d._.includes(x))) { n++; if (R.length < 60) R.push(d); } }
  if (!n) return h`<div class="empty">Sin resultados.</div>`;
  return h`<p class="note">${plural(n, 'resultado')}${n > 60 ? '; se muestran los primeros 60' : ''}.</p><div class="tablebox"><table><thead><tr><th>ID</th><th>Nombre</th><th>Estado</th><th>Medidas de arte</th><th>Formatos</th><th>Proveedor</th><th></th></tr></thead><tbody>${R.map(d => h`<tr><td class="mono">${d.id}</td><td class="ub">${d.nom}<small>${d.dir}</small>${d.nota && h`<small>Comentario: ${d.nota.slice(0, 240)}</small>`}</td><td>${Bs.estadoTexto(d.edo)}</td><td class="mono" style="white-space:normal">${Bs.medidasTexto(Bs.medidasArte(d.px, d.nota))}</td><td>${d.fmt}</td><td>${d.prov}</td><td><a class="btn small" style="text-decoration:none" href="#/validador/s-${d.id}">Validar arte</a></td></tr>`)}</tbody></table></div>`;
}
async function subirBase(file) {
  const pr = $('#prog'), di = t => { if (pr) pr.textContent = t; }; di('Leyendo el Excel…');
  const filas = Bs.leerBase(await (await readXlsx(file, n => di(`Leyendo el Excel: ${nf(n)} renglones…`)))[0].rows());
  if (S.meta && filas.length < S.meta.total * 0.7 && !confirm(`La base nueva trae ${nf(filas.length)} soportes y la actual ${nf(S.meta.total)}. ¿Reemplazarla?`)) return di('');
  di('Guardando…'); const partes = Bs.partir(await Bs.comprimir(filas));
  await B.guardarBase({ version: 'v' + Date.now().toString(36), total: filas.length, archivo: file.name, en: new Date().toISOString(), por: S.user.email, partes: partes.length }, partes);
  toast(`Base lista: ${nf(filas.length)} soportes.`);
}

// ---------------------------------------------------------------- administración
function vCuentas() {
  if (!admin()) return h`<div class="empty">Solo administradores.</div>`;
  return h`<div class="pagehead"><h1>Cuentas</h1></div><form class="panel" id="fCuenta"><h3>Agregar cuenta</h3><p>Cada cuenta tiene sus campañas; todas usan la misma base de soportes.</p><div class="row"><label class="field" style="flex:1 1 200px"><span>Nombre</span><input type="text" name="nombre" required placeholder="Uber Eats"></label><label class="field" style="flex:2 1 280px"><span>Título de sus PPT</span><input type="text" name="titulo" placeholder="TESTIGOS DE CAMPAÑA UBER EATS"></label><button class="btn primary">Agregar</button></div></form>
  <div class="tablebox" style="margin-top:14px"><table><thead><tr><th>Cuenta</th><th>Título de sus PPT</th><th>Campañas</th></tr></thead><tbody>${S.cuentas.map(c => h`<tr data-cta="${c.id}"><td><input type="text" data-c="nombre" value="${c.nombre}" aria-label="Nombre"></td><td><input type="text" data-c="titulo" value="${c.titulo}" aria-label="Título"></td><td class="num">${S.camps.filter(x => x.cuenta === c.id).length}</td></tr>`)}</tbody></table></div>`;
}
const ROLES = { consulta: 'Consulta', editor: 'Editor', admin: 'Administrador' };
function vUsuarios() {
  if (!admin()) return h`<div class="empty">Solo administradores.</div>`;
  const ops = r => Object.entries(ROLES).map(([k, n]) => h`<option value="${k}" ${k === r ? 'selected' : ''}>${n}</option>`);
  return h`<div class="pagehead"><h1>Usuarios</h1></div><form class="panel" id="fUsuario"><h3>Dar acceso</h3><p>Entran con su cuenta de Google @${DOMINIO}. Consulta solo ve; Editor trabaja campañas, fotos y base; Administrador además maneja cuentas y usuarios.</p><div class="row"><label class="field" style="flex:1 1 220px"><span>Correo</span><input type="email" name="mail" required placeholder="nombre@${DOMINIO}"></label><label class="field" style="flex:1 1 180px"><span>Nombre</span><input type="text" name="nombre" required></label><label class="field"><span>Rol</span><select name="rol">${ops('editor')}</select></label><button class="btn primary">Dar acceso</button></div></form>
  <div class="tablebox" style="margin-top:14px"><table><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Acceso</th></tr></thead><tbody>${S.usuarios.map(u => { const yo = u.id === S.user.email ? 'disabled' : ''; return h`<tr data-u="${u.id}"><td>${u.nombre}</td><td>${u.id}</td><td><select data-c="rol" aria-label="Rol" ${yo}>${ops(u.rol)}</select></td><td><label><input type="checkbox" data-c="activo" ${u.activo ? 'checked' : ''} ${yo}> Activo</label></td></tr>`; })}</tbody></table></div>`;
}

// ---------------------------------------------------------------- acciones
async function ocupa(btn, fn) {
  if (S.ocupado) return toast('Espera a que termine lo que está en curso.'); S.ocupado = '1'; if (btn) btn.disabled = true;
  try { await fn(); } catch (e) { falla(e); } finally { S.ocupado = ''; if (btn?.isConnected) btn.disabled = false; if (S.sucia) { S.sucia = false; const p = $('#prog')?.innerHTML; vistaSiCambia(); if (p && $('#prog')) $('#prog').innerHTML = p; } }
}
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, d = new FormData(f), b = e.submitter, c = actual();
  const A = {
    fLogin: () => B.entrar(),
    fNueva: async () => { const cu = S.cuentas.find(x => x.id === S.cuenta), sitios = await leePlan(d.get('plan')), id = B.nuevoId(); await B.guardar('campanas/' + id, { cuenta: cu.id, nombre: Bs.limpio(d.get('nombre')), titulo: cu.titulo || 'TESTIGOS DE CAMPAÑA', porSitio: 2, porDiap: 2, carpeta: '', sitios, equivalencias: {}, seleccion: {}, conteo: {}, creado: new Date().toISOString(), por: S.user.email }); location.hash = `#/c/${id}/plan`; toast(`Campaña creada con ${plural(sitios.length, 'ubicación', 'ubicaciones')}.`); },
    fAjustes: async () => { await B.cambiar('campanas/' + c.id, [[['nombre'], Bs.limpio(d.get('nombre'))], [['titulo'], Bs.limpio(d.get('titulo'))], [['porSitio'], Math.max(1, +d.get('porSitio') || 1)]]); toast('Guardado.'); },
    fDrive: () => leerDrive(c, d.get('carpeta')), fZip: () => leerZip(c, d.get('zip'), d.get('rep')?.size ? d.get('rep') : null), fEntrega: () => entrega(c, d, b.value),
    fCuenta: async () => { const n = Bs.limpio(d.get('nombre')), id = Bs.norm(n).toLowerCase(); if (!id || S.cuentas.some(x => x.id === id)) throw new Error('Esa cuenta ya existe.'); await B.guardar('cuentas/' + id, { nombre: n, titulo: Bs.limpio(d.get('titulo')) || `TESTIGOS DE CAMPAÑA ${n.toUpperCase()}` }); f.reset(); toast('Cuenta agregada.'); },
    fUsuario: async () => { const m = d.get('mail').trim().toLowerCase(); if (!m.endsWith('@' + DOMINIO)) throw new Error(`El correo debe ser @${DOMINIO}.`); await B.guardar('usuarios/' + m, { nombre: Bs.limpio(d.get('nombre')), rol: d.get('rol'), activo: true }); f.reset(); toast('Acceso listo.'); },
  }[f.id]; if (A) ocupa(b, A);
});
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.closest('#visor')) return; const c = actual(), k = b.closest('.sitio')?.dataset.k, g = b.closest('.pend');
  if (b.dataset.est != null) { S.filtro.est = b.dataset.est; const A = asigna(c); poner($('#filtros'), filtros(c, A)); poner($('#sitios'), lista(c, A)); return observa(); }
  if (b.classList.contains('ele')) return alterna(c, k, b.parentElement.dataset.f).catch(falla);
  if (b.dataset.v != null) { V = { c, k, i: +b.dataset.v }; return visor(); }
  if (b.dataset.m) { const s = c.seleccion?.[k] || {}; return guardaSel(c, k, { fotos: s.fotos, marca: s.marca === b.dataset.m ? '' : b.dataset.m }).catch(falla); }
  const A = {
    tema: () => { const o = document.documentElement.dataset, t = o.theme !== 'dark'; if (t) o.theme = 'dark'; else delete o.theme; try { localStorage.setItem('bym-tema', t ? 'dark' : 'light'); } catch { /* */ } montaTema(); },
    salir: () => B.salir(), fotosDemo: () => ocupa(b, async () => { const { gruposDemo } = await import('./demo.js'); await usarFuente(c, { tipo: 'demo', nombre: 'Fotos de ejemplo', grupos: gruposDemo() }); }),
    quitaPpt: () => { delete S.ppts[c.id]; pintaPpt(c); },
    soloAvisos: () => { S.filtro.av = !S.filtro.av; vista(); },
    todas: () => { const F = asigna(c).fotos.get(k), s = c.seleccion?.[k] || {}; return guardaSel(c, k, s.fotos?.length ? { marca: s.marca === 'completa' ? '' : s.marca } : { fotos: F.map(f => ({ id: f.id, n: f.nombre })), marca: s.marca === 'nohay' ? '' : s.marca }); },
    confirma: () => { const v = $('select', g).value; if (!v) return toast('Elige primero la ubicación.', true); return confirma(c, [[g.dataset.g, v]]); },
    ignora: () => confirma(c, [[g.dataset.g, '-']]),
    confClaras: () => confirma(c, asigna(c).pendientes.filter(p => p.clara).map(p => [p.g.key, p.sug[0].s.k])),
    recupera: () => { const L = asigna(c).ignorados; for (const x of L) delete c.equivalencias[x.key]; refrescaFotos(); return B.cambiar('campanas/' + c.id, L.map(x => [['equivalencias', x.key], undefined])); },
    borraCamp: () => { if (!confirm(`¿Eliminar la campaña "${c.nombre}" con sus fotos elegidas? No se puede deshacer. Las fotos de Drive no se tocan.`)) return; location.hash = '#/'; return B.borrar('campanas/' + c.id).then(() => toast('Campaña eliminada.')); },
  }[b.dataset.a]; if (A) Promise.resolve().then(A).catch(falla);
});
const montaTema = () => { const d = marcoVal?.contentDocument?.documentElement; if (d) { if (document.documentElement.dataset.theme) d.dataset.theme = 'dark'; else delete d.dataset.theme; } };
document.addEventListener('change', e => {
  const t = e.target, c = actual(), k = t.closest('tr')?.dataset;
  if (t.id === 'selCuenta') { S.cuenta = t.value; ls.set('cuenta', t.value); if (ruta().v === 'c' || ruta().v === 'validador') location.hash = '#/' + (ruta().v === 'c' ? '' : 'validador'); vista(); return; }
  if (t.id === 'selVal') { location.hash = '#/validador/' + t.value; return; }
  if (t.id === 'fEdo') { S.filtro.edo = t.value; const A = asigna(c); poner($('#sitios'), lista(c, A)); return observa(); }
  if (t.id === 'fBase' && t.files[0]) return void ocupa(t, () => subirBase(t.files[0]));
  if (t.id === 'planNuevo' && t.files[0]) return void ocupa(t, () => planNuevo(c, t.files[0]).finally(() => { t.value = ''; }));
  if (t.id === 'fPpt' && t.files[0]) return void ocupa(t, async () => { S.ppts[c.id] = { base: await Pb.leerPpt(t.files[0]), manual: {}, modos: {} }; pintaPpt(c); });
  if (t.dataset.dia) { S.ppts[c.id].manual[t.dataset.dia] = t.value; return pintaPpt(c); }
  if (t.dataset.modo) { S.ppts[c.id].modos[t.dataset.modo] = t.value; return pintaPpt(c); }
  if (t.form?.id === 'fEntrega' && t.name in S.ent) { S.ent[t.name] = t.type === 'checkbox' ? t.checked : t.value; return pintaPpt(c); }
  if (t.name === 'calidad') return ls.set('calidad', t.value);
  if (t.name === 'porDiap' && t.form?.id === 'fEntrega') { poner($('#dia'), diapositiva(c, +t.value)); return observa(); }
  if (k?.k && t.dataset.c) return void editaSitio(c, k.k, t.dataset.c, t.value).catch(x => { falla(x); vista(); });
  if (k?.cta) return void B.cambiar('cuentas/' + k.cta, [[[t.dataset.c], Bs.limpio(t.value)]]).then(() => toast('Guardado.')).catch(falla);
  if (k?.u) return void B.cambiar('usuarios/' + k.u, [[[t.dataset.c], t.type === 'checkbox' ? t.checked : t.value]]).then(() => toast('Guardado.')).catch(falla);
});
let tQ;
document.addEventListener('input', e => {
  const t = e.target; if (t.id !== 'q' && t.id !== 'qBase') return; clearTimeout(tQ);
  tQ = setTimeout(() => {
    if (t.id === 'qBase') { S.qBase = t.value; return poner($('#resBase'), resBase()); }
    S.filtro.q = t.value; const c = actual(); if (!c) return;
    if (ruta().t === 'fotos') { poner($('#sitios'), lista(c, asigna(c))); observa(); } else { const p = t.selectionStart; vista(); const n = $('#q'); n.focus(); n.setSelectionRange(p, p); }
  }, 250);
});
window.addEventListener('beforeunload', e => { if (S.ocupado) e.preventDefault(); });
arranca();
