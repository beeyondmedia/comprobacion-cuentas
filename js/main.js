// Interfaz: rutas, pantallas y acciones. La lógica vive en base.js, plan.js, fotos.js, drive.js y ppt.js.
import { DEMO, DOMINIO } from './config.js';
import * as Bs from './base.js';
import * as Pl from './plan.js';
import * as Ft from './fotos.js';
import * as Dr from './drive.js';
import * as Pp from './ppt.js';
import * as Pb from './pptbase.js';
import * as Pc from './pptcuenta.js';
import * as Lo from './local.js';
import { readXlsx } from './xlsx.js';
import { openZip } from './zip.js';
import { hacerXlsx } from './xlsxout.js';
import * as Co from './control.js';
import { $, Raw, pinta, h, poner, nf, plural, ubis, fecha, S, F0, editor, admin, camp, deCuenta, fechasTxt, fechasDe } from './ui.js';

const B = await import(DEMO ? './backend-demo.js' : './backend-firebase.js');
const ls = { get: k => { try { return localStorage.getItem('bc.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('bc.' + k, v); } catch { /* sin almacenamiento */ } } };
let tT; function toast(m, mal) { const t = $('#toast'); t.textContent = m; t.hidden = false; t.classList.toggle('err', !!mal); clearTimeout(tT); tT = setTimeout(() => t.hidden = true, mal ? 9000 : 3500); }
const falla = e => { if (/popup-closed|cancelled-popup/.test(e?.code || '')) return; console.error(e); toast(e?.code === 'permission-denied' ? 'Tu rol no permite hacer este cambio.' : e?.code === 'auth/popup-blocked' ? 'El navegador bloqueó la ventana de Google. Permite ventanas emergentes para esta página.' : e?.code === 'auth/user-mismatch' ? 'Elige la misma cuenta con la que entraste.' : e?.message || String(e), true); };

S.cuenta = ls.get('cuenta') || '';
const LOGO = h`<svg class="logo" viewBox="0 0 210 58" role="img" aria-label="Beeyond"><path d="M3 38v15h14" fill="none" stroke="currentColor" stroke-width="5"/><text x="20" y="44" font-family="Rubik,Arial,sans-serif" font-weight="600" font-size="44" textLength="166" lengthAdjust="spacingAndGlyphs" fill="currentColor">Beeyond</text><path d="M193 5h14v15" fill="none" stroke="currentColor" stroke-width="5"/></svg>`;
const ruta = () => { const p = location.hash.replace(/^#\/?/, '').split('/'); return { v: p[0] || 'avance', id: p[1] || '', t: p[2] || 'plan' }; };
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
      if (!yo && !(await B.leer('config/inicio')) && !DEMO) { await B.primerAdmin(u); yo = await B.leer('usuarios/' + u.email); await B.guardar('cuentas/uber', { nombre: 'Uber', titulo: 'TESTIGOS DE CAMPAÑA UBER' }).catch(console.error); }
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
  poner($('#app'), h`<div class="login">${LOGO}<form id="fLogin"><h1>Comprobación fotográfica</h1><p>Testigos fotográficos y validador de artes.</p>${msg && h`<div class="msg err">${msg}</div>`}<button class="btn primary">Entrar con Google</button>${S.user && h`<button type="button" class="btn" data-a="salir">Usar otra cuenta</button>`}</form></div>`);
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
  poner($('#app'), h`<div class="shell"><aside class="side" id="side"></aside><div class="main">${DEMO && h`<div class="demo" style="margin:12px 0 0;border-radius:8px"><b>Modo demostración.</b> Todo se guarda solo en este navegador. <button class="btn small" data-a="salir">Reiniciar demostración</button></div>`}<div id="vista"></div><div id="val" hidden></div></div></div><div class="scrim" id="velo" data-a="cierra" hidden></div><aside class="drawer" id="cajon" role="dialog" aria-label="Detalle" hidden></aside>`);
  S.modulo = ''; lateral(); vista();
}
// Menú de tres botones; cada uno despliega su submenú (igual que la app de comprobación).
const MODULOS = [
  { id: 'control', t: 'Control', ini: 'avance', g: [['Operación', [['avance', 'Avance'], ['control', 'Control'], ['campanas', 'Campañas']]], ['Cargas', [['nueva', 'Nueva campaña', editor], ['contar', 'Contar fotos de una PPT', editor], ['base', 'Base de soportes']]], ['Catálogo', [['cuentas', 'Cuentas', admin], ['usuarios', 'Usuarios', admin]]]] },
  { id: 'comprobacion', t: 'Comprobación', ini: 'fotos', g: [['Testigos', [['fotos', 'Elegir fotos'], ['entrega', 'PPT y entrega']]]] },
  { id: 'validador', t: 'Validador de artes', ini: 'validador', g: [['Operación', [['validador', 'Revisar artes']]]] },
];
const seccion = () => { const r = ruta(); return r.v === 'c' ? (r.t === 'plan' ? 'campanas' : r.t) : r.v; };
const moduloDe = s => MODULOS.find(m => m.g.some(g => g[1].some(x => x[0] === s))) || MODULOS[0];
function lateral() {
  const s = seccion(), act = moduloDe(s).id; if (S.modulo !== act) { S.modulo = act; S.abierto = act; }
  const oscuro = document.documentElement.dataset.theme === 'dark';
  poner($('#side'), h`<div class="brand">${LOGO}<b>Comprobación fotográfica</b>${S.cuentas.length > 1 ? h`<label class="cuenta"><span>Cuenta</span><select id="selCuenta">${S.cuentas.map(c => h`<option value="${c.id}" ${c.id === S.cuenta ? 'selected' : ''}>${c.nombre}</option>`)}</select></label>` : S.cuentas[0] && h`<small>Cuenta: ${S.cuentas[0].nombre}</small>`}</div>
    <div class="modulos">${MODULOS.map(m => { const on = S.abierto === m.id; return h`<div class="modulo ${on ? 'on' : ''} ${m.id === act ? 'actual' : ''}"><button class="modbtn" type="button" data-mod="${m.id}" aria-expanded="${on}"><span>${m.t}</span><span class="chev" aria-hidden="true"></span></button>
      <div class="sub" ${on ? '' : 'hidden'}>${m.g.map(([t, l]) => { const v = l.filter(x => !x[2] || x[2]()); return v.length > 0 && h`<nav class="navgroup" aria-label="${t}"><span>${t}</span>${v.map(([k, n]) => h`<a href="#/${k}" ${k === s ? new Raw('aria-current="page"') : ''}>${n}</a>`)}</nav>`; })}</div></div>`; })}</div>
    <div class="me"><div><b>${S.user.nombre}</b><div class="note">${{ admin: 'Administrador', editor: 'Editor', consulta: 'Consulta' }[S.yo.rol]}${!DEMO && ' · ' + S.user.email}</div></div><div class="row2"><button class="btn small" data-a="tema">${oscuro ? 'Modo claro' : 'Modo oscuro'}</button>${!DEMO && h`<button class="btn small" data-a="salir">Salir</button>`}</div></div>`);
}
// Un cambio que llega de otra persona no debe borrar lo que se está escribiendo ni mover la pantalla.
// Pinta sin perder el campo de Control en el que está el cursor.
function conFoco(pinta) {
  const x = document.activeElement, r = x?.closest?.('tr[data-fila],tr[data-cn]'); pinta(); if (!r || x.isConnected) return;
  if (r.dataset.cn) { const y = x.dataset.cnn != null && document.querySelector(`tr[data-cn="${CSS.escape(r.dataset.cn)}"] [data-cnn]`); if (y) { y.focus({ preventScroll: true }); y.select(); } return; }
  const y = document.querySelector(`tr[data-fila="${CSS.escape(r.dataset.fila)}"][data-k="${CSS.escape(r.dataset.k)}"] ${x.dataset.nf != null ? '[data-nf]' : '.chk'}`); y?.focus({ preventScroll: true }); y?.select?.();
}
function vistaSiCambia() {
  if (S.espera) { S.sucia = true; return; }
  const a = document.activeElement; if (a && $('#vista')?.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName) && a.type !== 'checkbox') { S.sucia = true; return; }
  if (S.ocupado) { S.sucia = true; return; }
  const r = ruta(); if (r.v === 'c' && r.t === 'fotos' && S.pintada === location.hash && camp(r.id) && S.fuentes[r.id]) return refrescaFotos();
  conFoco(vista);
}
document.addEventListener('focusout', () => setTimeout(() => { if (S.sucia) { S.sucia = false; vistaSiCambia(); } }, 150));

function vista() {
  const el = $('#vista'); if (!el) return;
  const r = ruta(), V = { avance: Co.vAvance, control: Co.vControl, campanas: Co.vCampanas, nueva: vNueva, fotos: vElige, entrega: vElige, c: vCampana, validador: vValidador, contar: vContar, base: vBase, cuentas: vCuentas, usuarios: vUsuarios }[r.v] || Co.vAvance;
  if (r.v === 'c') S.ultima = r.id;
  S.pintada = location.hash; $('#val').hidden = r.v !== 'validador';
  poner(el, V(r)); observa(); if (r.v === 'validador') montaValidador();
}
window.addEventListener('hashchange', () => { if (!S.yo) return; if (ruta().id !== S.entDe) { S.entDe = ruta().id; S.ent.edo = ''; S.filtro = { edo: '', est: '', q: S.filtro.de === ruta().id ? S.filtro.q : '' }; } Co.cierra(); clearTimeout(tQ); S.max = 0; lateral(); vista(); scrollTo(0, 0); });

// ---------------------------------------------------------------- campañas
function vNueva() {
  if (!editor()) return h`<div class="empty">Tu rol no permite crear campañas.</div>`;
  const cu = S.cuentas.find(c => c.id === S.cuenta);
  if (!cu) return h`<div class="pagehead"><h1>Nueva campaña</h1></div><div class="panel"><p>Primero da de alta una cuenta (por ejemplo, Uber).</p>${admin() && h`<a class="btn primary" href="#/cuentas" style="text-decoration:none">Ir a Cuentas</a>`}</div>`;
  return h`<div class="pagehead"><h1>Nueva campaña</h1></div><form class="panel" id="fNueva" style="max-width:760px">
    <label class="field"><span>Nombre</span><input type="text" name="nombre" required placeholder="${cu.nombre} diciembre"></label>
    <label class="field"><span>Plan de la campaña (Excel)</span><input type="file" name="plan" accept=".xlsx"></label><p class="note">Si no tienes plan, déjalo vacío y agrega las ubicaciones desde la base.</p>
    <div class="grid3">${Co.camposPeriodo({})}</div><p class="note">Si dejas las fechas vacías, se toman del plan.</p>
    <label class="field"><span>Fotos que se piden por ubicación</span><input type="number" name="porSitio" min="1" max="60" value="2" required></label>
    <button class="btn primary" ${!S.base ? 'disabled' : ''}>Crear campaña</button>
    ${S.cargandoBase ? h`<p class="note">Cargando la base de soportes…</p>` : !S.meta && S.meta !== undefined ? h`<div class="msg warn" style="margin-top:10px">Primero sube la base en <a href="#/base">Base de soportes</a>: de ahí salen nombres, direcciones y medidas.</div>` : ''}</form>`;
}
// "Elegir fotos" y "PPT y entrega" abren la última campaña vista; si no hay, se elige una.
function vElige(r) {
  const L = deCuenta(), u = L.find(c => c.id === S.ultima) || (L.length === 1 && L[0]);
  if (u) { setTimeout(() => location.replace(`#/c/${u.id}/${r.v}`)); return ''; }
  return h`<div class="pagehead"><h1>${r.v === 'fotos' ? 'Elegir fotos' : 'PPT y entrega'}</h1></div>${L.length ? h`<p class="note">Elige una campaña.</p><div class="cards">${L.map(c => h`<a class="card click" style="text-decoration:none;color:inherit" href="#/c/${c.id}/${r.v}"><div class="t">${c.nombre}</div><div class="note">${[c.periodo || 'Única', fechasTxt(c)].filter(Boolean).join(' · ')}</div><div class="note">${ubis(c.sitios.length)}</div></a>`)}</div>` : h`<div class="empty">${S.listas ? 'Todavía no hay campañas.' : 'Cargando…'}</div>`}`;
}
async function leePlan(file) { const { filas } = await Pl.planDeHojas(await readXlsx(file)); return Pl.armarSitios(filas, S.base); }

function vCampana(r) {
  const c = camp(r.id); if (!c) return h`<div class="empty">${S.listas ? 'Esta campaña ya no existe.' : 'Cargando…'}</div>`;
  const T = { plan: ['Ubicaciones', tPlan], fotos: ['Fotos', tFotos], entrega: ['PPT y entrega', tEntrega] }, t = T[r.t] ? r.t : 'fotos';
  return h`<div class="pagehead"><div class="tit"><h1>${c.nombre}</h1><span class="note">${[c.periodo || 'Única', fechasTxt(c)].filter(Boolean).join(' · ')}</span></div><label class="field"><span>Campaña</span><select id="selCamp">${S.camps.filter(x => x.cuenta === c.cuenta && (x.activo !== false || x === c)).map(x => h`<option value="${x.id}" ${x === c ? 'selected' : ''}>${x.nombre}</option>`)}</select></label>${editor() && h`<button class="btn" type="button" data-a="cEdita">Editar campaña</button>`}<a class="btn" style="text-decoration:none" href="#/validador/${c.id}">Validar artes</a></div>
  <nav class="tabs">${Object.entries(T).map(([k, [n]]) => h`<a href="#/c/${c.id}/${k}" ${k === t ? new Raw('aria-current="page"') : ''}>${n}</a>`)}</nav>${T[t][1](c)}`;
}
// ---------- plan
const POR = { id: ['ID', 'p-ok'], nombre: ['Nombre', 'p-ok'], coordenadas: ['Coordenadas', 'p-rev'], manual: ['A mano', 'p-ok'], '': ['Sin enlazar', 'p-bad'] };
function tPlan(c) {
  const E = editor(), sin = c.sitios.filter(s => !s.id).length, av = c.sitios.filter(s => s.avisos?.length).length, q = Bs.norm(S.filtro.q), L = c.sitios.filter(s => (!S.filtro.av || s.avisos?.length) && (!q || Bs.norm(s.ppt + s.dir + s.id + s.prov).includes(q)));
  return h`<div class="pasos"><div class="panel"><h3>${ubis(c.sitios.length)}</h3><p>${!c.sitios.length ? 'Sube un plan o agrega ubicaciones desde la base.' : sin ? `${ubis(sin)} sin enlazar con la base: escribe su ID en la tabla.` : 'Todas enlazadas con la base de soportes.'}${av ? ` ${ubis(av)} con avisos.` : ''}</p>
      ${E && h`<label class="field"><span>Actualizar con otra versión del plan</span><input type="file" id="planNuevo" accept=".xlsx" ${!S.base ? 'disabled' : ''}></label><p class="note">Se conservan las fotos elegidas, los datos corregidos y las ubicaciones que agregaste a mano.</p>`}</div>
    ${E && h`<div class="panel"><h3>Agregar ubicaciones</h3><label class="field"><span>Buscar en la base: nombre, dirección, ID o proveedor</span><input type="search" id="qAgrega" value="${S.qAgrega}" ${!S.base ? 'disabled' : ''}></label><div id="resAgrega">${resAgrega(c)}</div><button type="button" class="btn" data-a="uNueva">Agregar una que no está en la base</button></div>`}</div>
  <div class="toolbar" style="margin-top:14px"><label class="grow">Buscar<input type="search" id="q" value="${S.filtro.q}"></label><div class="chips"><button data-a="soloAvisos" aria-pressed="${!!S.filtro.av}">Solo con avisos (${av})</button></div></div>
  <div class="tablebox"><table><thead><tr><th>Nº</th><th>Nombre en la PPT</th><th>Estado</th><th>Medidas de arte</th><th>ID en la base</th><th>Media owner</th>${E && h`<th></th>`}</tr></thead><tbody>${L.map(s => h`<tr data-k="${s.k}"><td class="num">${s.n}</td>
    <td>${E ? h`<input type="text" data-c="ppt" value="${s.ppt}" aria-label="Nombre en la PPT">` : s.ppt}${s.ppt !== s.nombre && h`<span class="sub">En la base: ${s.nombre}</span>`}${(s.avisos || []).map(a => h`<span class="aviso">${a}</span>`)}</td>
    <td>${Bs.estadoTexto(s.edo)}<span class="sub">${s.cd}</span></td><td class="med">${E ? h`<input type="text" data-c="medidas" value="${Bs.medidasTexto(s.medidas)}" aria-label="Medidas de arte">` : Bs.medidasTexto(s.medidas)}<span class="sub">${s.fmt}</span></td>
    <td>${E ? h`<input type="text" data-c="id" value="${s.id}" style="min-width:90px;width:100px" aria-label="ID en la base">` : s.id} <span class="pill ${(POR[s.por] || POR[''])[1]}">${(POR[s.por] || POR[''])[0]}</span></td><td>${s.prov}<span class="sub">${s.esp}</span></td>${E && h`<td><div class="row" style="flex-wrap:nowrap"><button class="btn small" type="button" data-a="uEdita">Editar</button><button class="btn small" type="button" data-a="uDuplica">Duplicar</button><button class="btn small danger" type="button" data-a="uQuita">Quitar</button></div></td>`}</tr>`)}</tbody></table></div>`;
}
function buscaBase(txt, max) {
  const w = String(txt || '').split(/\s+/).map(Bs.norm).filter(Boolean), R = []; let n = 0; if (!S.base || !w.length) return { R, n, w };
  for (const d of S.base.todos) { d._ ||= Bs.norm(d.id) + ' ' + Bs.norm(d.nom) + ' ' + Bs.norm(d.dir) + ' ' + Bs.norm(d.prov) + ' ' + Bs.norm(d.cd); if (w.every(x => d._.includes(x))) { n++; if (R.length < max) R.push(d); } }
  return { R, n, w };
}
function resAgrega(c) {
  const { R, n, w } = buscaBase(S.qAgrega, 8), ya = new Set(c.sitios.map(s => s.id)); if (!w.length) return h`<p class="note"></p>`;
  return h`${R.map(d => h`<div class="agr"><div><b>${d.nom}</b><span class="sub">${[d.id, d.prov, d.dir].filter(Boolean).join(' · ')}</span></div>${ya.has(d.id) ? h`<span class="note">Ya está</span>` : h`<button type="button" class="btn small" data-a="uAgrega" data-id="${d.id}">Agregar</button>`}</div>`)}<p class="note">${n > 8 ? `${nf(n)} resultados; escribe más para afinar.` : n ? '' : 'Sin resultados.'}</p>`;
}
// Guarda la lista de ubicaciones con su numeración al día.
const guardaSitios = (c, sitios, mas = []) => { sitios.forEach((s, i) => { s.n = i + 1; }); c.sitios = sitios; return B.cambiar('campanas/' + c.id, [[['sitios'], sitios], ...mas]); };
const claveLibre = (c, k) => { const b = k.replace(/~\d+$/, ''); let n = 1, x = b; while (c.sitios.some(s => s.k === x)) x = b + '~' + ++n; return x; };
async function quitaSitio(c, s) {
  const n = c.seleccion?.[s.k]?.fotos?.length || 0;
  if (!confirm(`¿Quitar "${s.ppt}" de esta campaña?${n ? ` Se pierde la elección de ${plural(n, 'foto')}.` : ''} Los archivos de las fotos y la base no se tocan.`)) return;
  await guardaSitios(c, structuredClone(c.sitios.filter(x => x.k !== s.k)), [[['seleccion', s.k], undefined], [['conteo', s.k], undefined], ...Object.entries(c.equivalencias || {}).filter(([, k]) => k === s.k).map(([g]) => [['equivalencias', g], undefined])]);
  vista(); toast('Ubicación quitada.');
}
async function guardaUbi(c, k, d) {
  const med = Bs.leerMedidas(d.get('medidas')), v = Object.fromEntries(['ppt', 'dir', 'edo', 'cd', 'prov', 'esp', 'fmt'].map(x => [x, Bs.limpio(d.get(x))])); if (d.get('medidas').trim() && !med.length) throw new Error('Escribe las medidas así: 510x1550 / 510x1300');
  const L = structuredClone(c.sitios), s = L.find(x => x.k === k);
  if (s) { if (Bs.estadoTexto(s.edo) === v.edo) v.edo = s.edo; const m2 = Bs.medidasTexto(med) !== Bs.medidasTexto(s.medidas), p2 = v.ppt !== s.ppt; Object.assign(s, v, { editada: true, ...(p2 ? { pptEdit: true } : {}), ...(m2 ? { medidas: med, medEdit: true } : {}) }); if (m2) s.avisos = (s.avisos || []).filter(a => !/medida|plan pide/i.test(a)); }
  else L.push({ ...Pl.sitio({ id: '', nom: v.ppt, dir: v.dir, edo: v.edo, cd: v.cd, prov: v.prov, px: '', fmt: v.fmt, lat: '', lng: '', per: '' }, null), k: claveLibre(c, 'm' + (Bs.norm(v.ppt).slice(0, 80) || 'x')), ppt: v.ppt, esp: v.esp, medidas: med, medEdit: true, pptEdit: true, mano: true, avisos: med.length ? [] : ['Sin medida de arte.'] });
  await guardaSitios(c, L); Co.cierra(); vista(); toast(s ? 'Ubicación guardada.' : 'Ubicación agregada.');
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
  for (const s of nuevos) { const a = antes.get(s.k); if (!a) continue; if (a.pptEdit) { s.ppt = a.ppt; s.pptEdit = true; } if (a.medEdit) { s.medidas = a.medidas; s.medEdit = true; } if (a.por === 'manual' || a.editada) { const { k, n } = s; Object.assign(s, a, { k, n }); } antes.delete(s.k); }
  // Lo que se agregó a mano se queda al final, aunque el plan nuevo no lo traiga.
  for (const a of [...antes.values()]) if (a.mano) { nuevos.push({ ...a, n: nuevos.length + 1 }); antes.delete(a.k); }
  const conFotos = [...antes.values()].filter(s => c.seleccion?.[s.k]?.fotos?.length).length;
  if (antes.size && !confirm(`${plural(antes.size, 'ubicación ya no viene', 'ubicaciones ya no vienen')} en este plan${conFotos ? ` (${conFotos} con fotos elegidas)` : ''}. ¿Reemplazar el plan?`)) return;
  await B.cambiar('campanas/' + c.id, [[['sitios'], nuevos]]); toast(`Plan actualizado: ${plural(nuevos.length, 'ubicación', 'ubicaciones')}.`);
}

// ---------- fotos
const asigna = c => { const f = S.fuentes[c.id]; return f && Ft.asignar(c.sitios, f.grupos, c.equivalencias || {}); };
function tFotos(c) {
  const f = S.fuentes[c.id], A = asigna(c), a = Ft.avance(c), E = editor();
  return h`<div class="pasos"><form class="panel" id="fDrive"><h3>Fotos en Google Drive</h3><p>Pega el link de la carpeta de la campaña. Puede tener una carpeta por estado y, en cada una, una por ubicación; o las fotos sueltas con el nombre del sitio, por ejemplo <b>Reforma 222_1.jpg</b>.</p>
      <label class="field"><span>Link de la carpeta</span><input type="url" name="carpeta" value="${c.carpeta}" placeholder="https://drive.google.com/drive/folders/…" ${DEMO ? 'disabled' : ''}></label>
      <div class="row">${DEMO ? h`<button type="button" class="btn primary" data-a="fotosDemo">Usar fotos de ejemplo</button>` : h`<button class="btn primary">${f?.tipo === 'drive' ? 'Sincronizar' : 'Conectar y leer fotos'}</button>`}</div></form>
    <form class="panel" id="fZip"><h3>Fotos en un ZIP</h3><p>Sirve el ZIP con carpetas por ubicación (como lo descarga Drive) o el de Media Nitro junto con su reporte.</p>
      <label class="field"><span>ZIP de fotos</span><input type="file" name="zip" accept=".zip" required></label><label class="field"><span>Reporte en Excel (solo Media Nitro)</span><input type="file" name="rep" accept=".xlsx"></label><button class="btn">Leer ZIP</button></form></div>
  <div id="prog" class="note" role="status" style="margin-top:10px"></div>
  <div id="leido">${f && resumenFotos(c, f, A)}</div>
  <div id="pend">${A && pendientes(c, A)}</div>
  ${!f ? h`<div class="empty">Conecta las fotos para empezar a elegir. Avance guardado: ${a.t.Completa} de ${a.total} ubicaciones comprobadas.</div>` : h`<div id="filtros">${filtros(c, A)}</div><div id="sitios">${lista(c, A)}</div>`}`;
}
function resumenFotos(c, f, A) {
  const con = f.grupos.filter(g => g.fotos.length), otros = f.grupos.reduce((x, g) => x + g.otros, 0), sitios = c.sitios.filter(s => A.fotos.get(s.k).length).length, P = A.pendientes.length;
  return h`<div class="leido ${P ? 'falta' : ''}" role="status"><b>${f.leidas === 0 ? '' : plural(con.length, 'carpeta') + ' con fotos · '}${plural(con.reduce((x, g) => x + g.fotos.length, 0), 'foto')}</b> en "${f.nombre}"${f.leidas ? ` · ${plural(f.leidas, 'carpeta revisada', 'carpetas revisadas')} en total` : ''}
    <div>${plural(sitios, 'ubicación del plan ya tiene', 'ubicaciones del plan ya tienen')} fotos.${A.sueltas > 0 && ` Separé las fotos sueltas por el nombre del archivo: ${plural(A.sueltas, 'sitio')}.`}${P > 0 && h` <b>${plural(P, 'grupo de fotos espera', 'grupos de fotos esperan')} que confirmes a qué ubicación ${P === 1 ? 'pertenece' : 'pertenecen'}</b>, aquí abajo.`}${A.ignorados.length > 0 && ` ${plural(A.ignorados.length, 'marcada', 'marcadas')} como "No es de este plan".`}</div>
    ${otros > 0 && h`<div>${plural(otros, 'archivo')} en formato que no se puede usar (HEIC, video…).</div>`}${f.nota && h`<div>${f.nota}</div>`}</div>`;
}
function pendientes(c, A) {
  const P = A.pendientes, claras = P.filter(p => p.clara).length, E = editor();
  if (!P.length && !A.ignorados.length) return '';
  const ops = [...c.sitios].sort((a, b) => a.ppt.localeCompare(b.ppt, 'es'));
  return h`<div class="panel" style="margin-top:12px"><div class="row" style="align-items:center"><h3 style="margin:0;flex:1">${P.length ? `${plural(P.length, A.sueltas ? 'grupo' : 'carpeta')} por confirmar` : 'Todo confirmado'}</h3>${E && claras > 1 && h`<button class="btn primary" data-a="confClaras">Confirmar las ${claras} sugerencias claras</button>`}${E && A.ignorados.length > 0 && h`<button class="btn" data-a="recupera">Recuperar ${plural(A.ignorados.length, 'ignorada')}</button>`}</div>
    ${P.length > 0 && h`<p style="margin-top:6px">Su nombre no es idéntico al de ninguna ubicación del plan. Revisa la sugerencia; la respuesta queda guardada para la campaña.</p>`}
    ${P.map(p => h`<div class="pend" data-g="${p.g.key}"><div><b>${p.g.nombre}</b><span class="sub">${[p.g.estado, plural(p.g.fotos.length, 'foto'), p.g.porNombre && 'por nombre de archivo'].filter(Boolean).join(' · ')}${p.g.url && h` · <a href="${p.g.url}" target="_blank" rel="noopener">Abrir</a>`}</span></div>
      <select class="${p.clara ? 'cl' : ''}" aria-label="Ubicación para ${p.g.nombre}" ${!E ? 'disabled' : ''}><option value="">Elegir ubicación…</option>${p.sug.length > 0 && h`<optgroup label="Parecidas">${p.sug.map((x, i) => h`<option value="${x.s.k}" ${p.clara && !i ? 'selected' : ''}>${x.s.n}. ${x.s.ppt}</option>`)}</optgroup>`}<optgroup label="Todas">${ops.map(s => h`<option value="${s.k}">${s.n}. ${s.ppt}</option>`)}</optgroup></select>
      ${E ? h`<div class="row"><button class="btn" data-a="confirma">Confirmar</button><button class="btn" data-a="ignora">No es de este plan</button></div>` : h`<span></span>`}</div>`)}</div>`;
}
const estadoDe = (c, A, s) => Ft.estadoSitio(c.seleccion?.[s.k], A.fotos.get(s.k)?.length || 0, c.porSitio);
const pasa = (c, A, s) => { const f = S.filtro, q = Bs.norm(f.q); return (!f.edo || Bs.estadoTexto(s.edo) === f.edo) && (!f.est || Ft.ESTATUS[estadoDe(c, A, s)] === f.est) && (!q || Bs.norm(s.ppt + s.nombre + s.dir + s.id).includes(q)); };
function filtros(c, A) {
  const n = {}; for (const s of c.sitios) { const e = Ft.ESTATUS[estadoDe(c, A, s)]; n[e] = (n[e] || 0) + 1; }
  const edos = [...new Set(c.sitios.map(s => Bs.estadoTexto(s.edo)))].filter(Boolean).sort(), comp = n.Comprobado || 0;
  return h`<div class="toolbar" style="margin-top:14px"><div style="flex:1 1 100%"><b>${comp} de ${c.sitios.length} comprobadas</b> <span class="note">Se comprueba con ${plural(c.porSitio, 'foto elegida', 'fotos elegidas')}.</span></div>
    <label class="grow">Buscar<input type="search" id="q" value="${S.filtro.q}"></label><label>Estado<select id="fEdo"><option value="">Todos</option>${edos.map(e => h`<option ${e === S.filtro.edo ? 'selected' : ''}>${e}</option>`)}</select></label>
    <div class="chips"><button data-est="" aria-pressed="${!S.filtro.est}">Todas</button>${['Comprobado', 'En revisión', 'Con observaciones', 'Pendiente'].filter(e => n[e]).map(e => h`<button data-est="${e}" aria-pressed="${S.filtro.est === e}">${e} (${n[e]})</button>`)}</div></div>`;
}
function lista(c, A) { const L = c.sitios.filter(s => pasa(c, A, s)); return L.length ? L.map(s => tarjeta(c, A, s)) : h`<div class="empty">Ninguna ubicación con estos filtros.</div>`; }
function tarjeta(c, A, s) {
  const F = A.fotos.get(s.k) || [], sel = c.seleccion?.[s.k] || {}, ids = (sel.fotos || []).map(f => f.id), e = estadoDe(c, A, s), E = editor(), G = A.carpetas.get(s.k) || [];
  const faltan = (sel.fotos || []).filter(f => !F.some(x => x.id === f.id)).length, otros = G.reduce((a, g) => a + g.otros, 0), com = G.flatMap(g => g.comentarios || []);
  return h`<section class="sitio" data-k="${s.k}"><header><div><h3>${s.n}. ${s.ppt}</h3><span class="sub">${[Bs.estadoTexto(s.edo), s.prov, s.ppt !== s.nombre ? 'Base: ' + s.nombre : ''].filter(Boolean).join(' · ')}${G.filter(g => g.url).map(g => h` · <a href="${g.url}" target="_blank" rel="noopener">Carpeta</a>`)}</span>
      ${sel.com && h`<span class="aviso">Comentario: ${sel.com}</span>`}${com.map(t => h`<span class="aviso">Reporte: ${t}</span>`)}${faltan > 0 && h`<span class="aviso">${plural(faltan, 'foto elegida ya no está', 'fotos elegidas ya no están')} en las fotos cargadas.</span>`}${otros > 0 && h`<span class="aviso">${plural(otros, 'archivo')} en formato que no se puede usar (HEIC, video…).</span>`}</div>
    <div class="acc">${Co.pill(e)}<span class="note">${Ft.numFotos(sel)} de ${c.porSitio}${sel.extra > 0 ? ` (${sel.extra} a mano)` : ''}</span>
      ${E && F.length > 0 && h`<button class="btn small" data-a="todas">${ids.length ? 'Quitar todas' : 'Elegir todas'}</button>`}${E && Ft.numFotos(sel) > 0 && Ft.numFotos(sel) < c.porSitio && sel.marca !== 'completa' && h`<button class="btn small" data-m="completa">Dar por comprobada</button>`}
      ${E && h`<button class="btn small" data-m="regresar" aria-pressed="${sel.marca === 'regresar'}">${sel.marca === 'regresar' ? 'Quitar "Regresar"' : 'Regresar'}</button>`}${E && !ids.length && h`<button class="btn small" data-m="nohay" aria-pressed="${sel.marca === 'nohay'}">${sel.marca === 'nohay' ? 'Quitar "No hay"' : 'No hay'}</button>`}</div></header>
    ${F.length > 0 && h`<div class="fotos">${F.map((f, i) => { const n = ids.indexOf(f.id) + 1; return h`<div class="foto" data-f="${f.id}"><img alt="${f.nombre}" data-min="${f.id}"><button class="ele" aria-pressed="${n > 0}" aria-label="Elegir ${f.nombre}" ${!E ? 'disabled' : ''}></button><span class="num">${n || ''}</span><button class="ver" data-v="${i}">Ver</button></div>`; })}</div>`}</section>`;
}
function refrescaFotos(soloK) {
  const c = actual(), A = c && asigna(c); if (!A) return vista();
  poner($('#leido'), resumenFotos(c, S.fuentes[c.id], A)); poner($('#pend'), pendientes(c, A)); poner($('#filtros'), filtros(c, A));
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
  const a = c.seleccion?.[k] || {}, com = sel.com ?? a.com ?? '', extra = sel.extra ?? a.extra ?? 0, en = new Date().toISOString(), ids = f => (f || []).map(x => x.id).join();
  // enF: última vez que cambiaron las fotos elegidas (una marca, un comentario o el número no cambian lo que salió en la PPT).
  const v = sel.fotos?.length || sel.marca || com || extra ? { fotos: sel.fotos || [], marca: sel.marca || '', com, extra, por: S.user.email, en, enF: ids(sel.fotos) === ids(a.fotos) ? a.enF || a.en || en : en } : undefined;
  c.seleccion = { ...c.seleccion, [k]: v }; if (!v) delete c.seleccion[k];
  if (ruta().t === 'fotos' && ruta().v === 'c') refrescaFotos(k); await B.cambiar('campanas/' + c.id, [[['seleccion', k], v]]);
}
// Número total escrito a mano en Control: lo que pase de las elegidas se guarda como agregado por fuera.
function extraDe(sel, valor) {
  const n = Number(valor), el = sel?.fotos?.length || 0; if (valor === '' || !Number.isInteger(n) || n < 0 || n > 999) throw new Error('Escribe un número de fotos entre 0 y 999.');
  if (n < el) throw new Error(`Hay ${plural(el, 'foto elegida', 'fotos elegidas')} en la app. Para bajar de ${el}, quítalas en Elegir fotos.`);
  return n - el;
}
const alterna = (c, k, id) => { const s = c.seleccion?.[k] || {}, f = fotoPorId(id), ya = (s.fotos || []).some(x => x.id === id), fotos = ya ? s.fotos.filter(x => x.id !== id) : [...(s.fotos || []), { id, n: f.nombre }]; return guardaSel(c, k, { fotos, marca: ['nohay', 'revision'].includes(s.marca) || (!fotos.length && s.marca === 'completa') ? '' : s.marca }); };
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
    await usarFuente(c, { tipo: 'drive', nombre: r.nombre, grupos: r.grupos, carpeta: link.trim(), leidas: r.carpetas });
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
document.addEventListener('keydown', e => { if (!V) { if (e.key === 'Escape' && !$('#cajon')?.hidden) Co.cierra(); else if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.ir) { e.preventDefault(); e.target.click(); } return; } const m = { Escape: 'x', ArrowLeft: -1, ArrowRight: 1, ' ': 'elige', Enter: 'elige' }[e.key]; if (m == null || (m === 'elige' && !editor())) return; e.preventDefault(); mueve(m); });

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
    <div class="grid2f"><label class="field"><span>Máximo de fotos por diapositiva</span><select name="porDiap">${Array.from({ length: Pp.MAX_POR_DIAP }, (_, i) => i + 1).map(x => h`<option ${x === d ? 'selected' : ''}>${x}</option>`)}</select></label>
    <label class="field"><span>Estado</span><select name="edo"><option value="">Todos</option>${edos.map(e => h`<option ${e === o.edo ? 'selected' : ''}>${e}</option>`)}</select></label></div>
    <fieldset class="calidad"><legend>Calidad de las fotos</legend>
      <label><input type="radio" name="calidad" value="ligera" ${cal === 'ligera' ? 'checked' : ''}> <b>Ligera</b><span>Fotos reducidas. Recomendada para Google Slides y para enviar por correo.</span></label>
      <label><input type="radio" name="calidad" value="normal" ${cal === 'normal' ? 'checked' : ''}> <b>Normal</b><span>Fotos con su resolución original. El archivo pesa mucho más.</span></label></fieldset>
    <label style="display:block;margin-bottom:8px"><input type="checkbox" name="sinFoto" ${o.sinFoto ? 'checked' : ''}> Incluir ubicaciones sin foto, con espacios vacíos</label>
    <label style="display:block;margin-bottom:12px"><input type="checkbox" name="verMapa" ${o.verMapa ? 'checked' : ''}> Mostrar el link "Ver en Google Maps"</label>
    <div class="row"><button class="btn primary" name="acc" value="ppt" id="bPpt">${S.ppts[c.id] ? 'Descargar PPT actualizada' : 'Descargar PPT'}</button>${!DEMO && h`<button class="btn" name="acc" value="slides">Crear en Google Slides</button>`}<button class="btn" name="acc" value="zip">Descargar fotos renombradas</button></div>
    <div id="prog" class="note" role="status" style="margin-top:10px"></div><div class="prog" id="bar" hidden><i></i></div></form>
  <div class="panel"><h3>Así queda cada ubicación</h3><div id="dia">${diapositiva(c, d)}</div><p class="note" style="margin-top:10px">Las fotos se acomodan según las que tenga cada ubicación. Si son más que el máximo, continúa en la diapositiva siguiente.</p></div></div>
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
  const { items } = itemsDe(c, true), it = items.reduce((a, x) => x.fotos.length > (a?.fotos.length || 0) ? x : a, null) || items[0]; if (!it) return '';
  const L = Pp.acomodo(Math.min(d, it.fotos.length || c.porSitio || 2), it.fotos.length ? 3 / 4 : 4 / 3);
  return h`<div class="dia"><div class="cor"></div><div class="cab">${c.titulo}</div><div class="ubi">${it.s.ppt}</div><div class="edo">${Bs.estadoTexto(it.s.edo).toUpperCase()}</div>${L.map((b, i) => h`<div class="hue" style="left:${b.x * 10}%;top:${b.y / 5.625 * 100}%;width:${b.w * 10}%;height:${b.h / 5.625 * 100}%">${it.fotos[i] && h`<img data-min="${it.fotos[i].id}" alt="">`}</div>`)}</div>`;
}
// Con las miniaturas ya cargadas, la vista previa toma la forma real de las fotos (igual que la PPT).
document.addEventListener('load', e => {
  const dia = e.target.closest?.('.dia'); if (!dia) return;
  const im = [...dia.querySelectorAll('.hue img')]; if (!im.length || im.some(x => !x.naturalWidth)) return;
  Pp.acomodoFotos(im.map(x => x.naturalWidth / x.naturalHeight)).cajas.forEach((b, i) => Object.assign(im[i].parentElement.style, { left: b.x * 10 + '%', top: b.y / 5.625 * 100 + '%', width: b.w * 10 + '%', height: b.h / 5.625 * 100 + '%' }));
}, true);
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
    const comun = { titulo, porDiap, porSitio: c.porSitio || 2, calidad: o.calidad, vacios: !!o.sinFoto, verMapa: !!o.verMapa, onProgress: av }, A = asigna(c);
    // Con una PPT ya hecha solo hacen falta las fotos que se van a poner, no todas las elegidas.
    const foto = (s, e) => { const f = (A?.fotos.get(s.k) || []).find(y => y.id === e.id); if (!f) throw new Error(`Falta cargar la foto ${e.n} de ${s.ppt}. Vuelve a cargar las fotos en la pestaña Fotos.`); return f; };
    const r = P ? await Pb.actualizarPpt({ ...comun, base: P.base, manual: P.manual, modos: P.modos, sitios: c.sitios, items: itemsPpt(c), foto }) : await Pp.crearPpt({ ...comun, items }), mb = Math.max(1, Math.round(r.blob.size / 1048576));
    // Queda registro de qué ubicaciones ya salieron en una PPT (columna PPT de Control).
    const lista2 = async () => { if (!editor()) return; const en = new Date().toISOString(), ks = (P ? itemsPpt(c).filter(x => x.elegidas.length) : items.filter(x => x.fotos.length)).map(x => x.s.k); if (ks.length) await B.cambiar('campanas/' + c.id, ks.map(k => [['enPpt', k], en])).catch(console.error); };
    if (acc === 'slides') { pr.textContent = `Subiendo ${mb} MB a Google Slides…`; const j = await Dr.crearSlides(r.blob, `Testigos ${nombre}`, token); await lista2(); poner(pr, h`Listo: <a href="${j.webViewLink}" target="_blank" rel="noopener">abrir la presentación en Google Slides</a>. Quedó en tu Mi unidad.`); return; }
    Pp.descargar(r.blob, `Testigos ${nombre}.pptx`); await lista2(); pr.textContent = `Listo: ${plural(r.diapositivas, 'diapositiva')}, ${mb} MB.${P ? ` Agregué ${plural(r.agregadas, 'ubicación', 'ubicaciones')}, completé ${plural(r.completadas, 'pendiente')} y cambié fotos en ${plural(r.conFotos, 'ubicación', 'ubicaciones')}.` : ''}${r.blob.size > Dr.MAX_SLIDES ? ' Pasa de 100 MB: Google Slides no la podrá convertir. Usa calidad Ligera o descarga por estado.' : ''}`;
  } catch (e) { pr.textContent = ''; throw e; } finally { bar.hidden = true; }
}

// ---------------------------------------------------------------- contar las fotos de una PPT hecha a mano
const conteoPpt = () => {
  const P = S.conteo, c = P && camp(P.c); if (!c) return null; const { de, dudas } = Pc.relacionar(P.diaps, c.sitios, P.manual);
  return { P, c, dudas, L: c.sitios.map(s => { const D = de.get(s.k), n = P.num[s.k] ?? D.reduce((a, d) => a + d.fotos, 0), a = c.seleccion?.[s.k]; return { s, D, n, a, v: Pc.conConteo(a, n, c.porSitio || 2, P.todas, S.user.email, new Date().toISOString()) }; }) };
};
function vContar() {
  const X = conteoPpt(), L = deCuenta(), id = X?.c.id || (L.some(c => c.id === S.ultima) ? S.ultima : L[0]?.id) || '';
  const cab = h`<div class="pagehead"><h1>Contar fotos de una PPT</h1></div><div class="panel"><p>Sube una presentación hecha a mano. La app cuenta las fotos de cada ubicación y, cuando guardes, actualiza su número de fotos y su estatus en Control y Avance. La PPT no se modifica ni se guarda.</p>
    <div class="pasos" style="margin:0"><label class="field"><span>Campaña</span><select id="cnCamp" ${X ? 'disabled' : ''}>${L.map(c => h`<option value="${c.id}" ${c.id === id ? 'selected' : ''}>${c.nombre}</option>`)}</select></label>
    ${X ? h`<div class="field"><span>Presentación</span><div class="row" style="align-items:center"><b>${X.P.nombre}</b><button class="btn small" data-a="cnQuita">Quitar</button></div></div>` : h`<label class="field"><span>Presentación (.pptx)</span><input type="file" id="fConteo" accept=".pptx" ${!id ? 'disabled' : ''}></label>`}</div>${!X && h`<p class="note">Si está en Google Slides, descárgala primero como PowerPoint (.pptx).</p>`}</div>`;
  if (!X) return cab;
  const { P, c, dudas } = X, con = X.L.filter(x => x.D.length || P.num[x.s.k] != null), sin = X.L.filter(x => !con.includes(x)), st = x => Ft.estadoSitio(x.v, c.conteo?.[x.s.k] || 0, c.porSitio || 2), ops = [...c.sitios].sort((a, b) => a.ppt.localeCompare(b.ppt, 'es')), falta = dudas.filter(d => !d.elegida).length, lis = con.filter(x => Ft.ESTATUS[st(x)] === 'Comprobado').length;
  return h`${cab}<div class="leido ${falta ? 'falta' : ''}" role="status"><b>${plural(con.reduce((a, x) => a + x.n, 0), 'foto')} en ${ubis(con.length)}</b>, de ${plural(P.diaps.length, 'diapositiva')}. ${lis} ${lis === 1 ? 'quedará comprobada' : 'quedarán comprobadas'}.${falta > 0 && h` <b>${plural(falta, 'diapositiva')} con fotos sin ubicación</b>: no se ${falta === 1 ? 'cuenta' : 'cuentan'} hasta que la elijas.`}</div>
  ${dudas.length > 0 && h`<div class="panel" style="margin-top:12px"><h3>Revisa a qué ubicación pertenecen</h3><p>El nombre en la diapositiva no es idéntico al del plan. Las que ya traen sugerencia sí se están contando.</p>${dudas.map(({ d, sug, varios, elegida, previa }) => h`<div class="pend"><div><b>Diapositiva ${d.i}</b><span class="sub">${d.textos.slice(0, 2).join(' · ').slice(0, 140) || 'Sin texto'} · ${plural(d.fotos, 'foto')}</span>${varios && h`<span class="aviso">Menciona varias ubicaciones. Elige una y corrige los números abajo.</span>`}${previa && h`<span class="aviso">La anterior es de ${previa.ppt}.</span>`}</div>
    <select data-cnd="${d.i}" class="${elegida ? 'cl' : ''}" aria-label="Ubicación de la diapositiva ${d.i}"><option value="">No contar</option>${(sug.length > 0 || previa) && h`<optgroup label="Se parece a">${(sug.length ? sug : [previa]).map(s => h`<option value="${s.k}" ${s.k === elegida ? 'selected' : ''}>${s.n}. ${s.ppt}</option>`)}</optgroup>`}<optgroup label="Todas">${ops.map(s => h`<option value="${s.k}" ${s.k === elegida && !(sug.length ? sug : [previa]).includes(s) ? 'selected' : ''}>${s.n}. ${s.ppt}</option>`)}</optgroup></select><span></span></div>`)}</div>`}
  <div class="row" style="margin:14px 0;align-items:center"><label style="flex:1"><input type="checkbox" id="cnTodas" ${P.todas ? 'checked' : ''}> Dar por comprobadas todas las que tengan al menos una foto, aunque no lleguen a ${c.porSitio || 2}</label><button class="btn primary" data-a="cnGuarda" ${con.length ? '' : 'disabled'}>Guardar en Control</button></div>
  ${con.length > 0 && h`<div class="tablebox"><table><thead><tr><th>Nº</th><th>Ubicación</th><th class="hide-sm">Diapositivas</th><th class="hide-sm">Ahora</th><th>Fotos en la PPT</th><th>Queda</th></tr></thead><tbody>${con.map(x => h`<tr data-cn="${x.s.k}"><td class="num">${x.s.n}</td><td class="ub">${x.s.ppt}<small>${Bs.estadoTexto(x.s.edo)}</small></td><td class="hide-sm">${x.D.map(d => d.i).join(', ') || '—'}</td><td class="num hide-sm">${Ft.numFotos(x.a)}</td>
    <td class="num nf"><input type="number" data-cnn min="0" max="999" step="1" value="${x.n}" aria-label="Fotos en la PPT de ${x.s.ppt}">${Ft.numFotos(x.v) > x.n && h`<span class="sub">Quedan ${Ft.numFotos(x.v)}: las elegidas en la app</span>`}</td><td>${Co.pill(st(x))}</td></tr>`)}</tbody></table></div>`}
  ${sin.length > 0 && h`<p class="note" style="margin-top:12px"><b>${ubis(sin.length)} del plan no ${sin.length === 1 ? 'aparece' : 'aparecen'} en la PPT</b> y no ${sin.length === 1 ? 'cambia' : 'cambian'}: ${sin.slice(0, 12).map(x => `${x.s.n}. ${x.s.ppt}`).join(' · ')}${sin.length > 12 ? ` y ${sin.length - 12} más` : ''}.</p>`}`;
}
async function guardaConteo() {
  const X = conteoPpt(), L = X.L.filter(x => x.D.length || X.P.num[x.s.k] != null), en = new Date().toISOString(), K = [];
  for (const x of L) { if (!x.n && !Ft.numFotos(x.a)) continue; K.push([['seleccion', x.s.k], x.v]); if (x.n) K.push([['enPpt', x.s.k], en]); }
  if (!K.length) throw new Error('No hay fotos que guardar.');
  await B.cambiar('campanas/' + X.c.id, K); S.conteo = null; S.F = { ...F0(), camp: X.c.id }; location.hash = '#/control'; toast(`Listo: actualicé ${ubis(L.length)}.`);
}

// ---------------------------------------------------------------- validador
const idVal = r => (r.id === 'plan' && !S.planVal ? '' : r.id) || (S.planVal?.cuenta === S.cuenta ? 'plan' : '') || deCuenta()[0]?.id || '';
function vValidador(r) {
  const L = deCuenta(), id = idVal(r), P = S.planVal, sin = P ? P.sitios.filter(s => !s.medidas?.length) : [];
  return h`<div class="pagehead"><h1>Validador de artes</h1></div>
  <div class="panel" id="valPlan" style="margin-bottom:18px"><h3>Paso 1. ¿Qué sitios vas a revisar?</h3><div class="pasos" style="margin:0">
    <div><label class="field"><span>Campaña ya creada</span><select id="selVal"><option value="" ${!id ? 'selected' : ''} disabled>${L.length ? 'Elegir campaña…' : 'Todavía no hay campañas'}</option>${P && h`<option value="plan" ${id === 'plan' ? 'selected' : ''}>Plan subido: ${P.nombre}</option>`}${id.startsWith('s-') && h`<option value="${id}" selected>Soporte ${id.slice(2)}</option>`}${L.map(c => h`<option value="${c.id}" ${c.id === id ? 'selected' : ''}>${c.nombre}</option>`)}</select></label></div>
    <div><label class="field"><span>O sube un plan (Excel)</span><input type="file" id="fPlanVal" accept=".xlsx" ${!S.base ? 'disabled' : ''}></label>
      <p class="note">${S.base ? 'Toma los sitios del plan y sus medidas de la base. No crea una campaña.' : S.cargandoBase ? 'Cargando la base de soportes…' : h`Para usar un plan, primero sube la base en <a href="#/base">Base de soportes</a>.`}</p></div></div>
    ${id === 'plan' && h`<div class="leido ${sin.length ? 'falta' : ''}" role="status"><b>${P.nombre}</b>: ${ubis(P.sitios.length)}, ${P.sitios.length - sin.length} con medidas.${sin.length > 0 && h`<div><b>Sin medida para revisar:</b> ${sin.slice(0, 8).map(s => `${s.n}. ${s.ppt}`).join(' · ')}${sin.length > 8 ? ` y ${sin.length - 8} más` : ''}.</div>`}
      <div class="row" style="margin-top:8px">${editor() && h`<button class="btn small" data-a="planACampana">Crear campaña con este plan</button>`}<button class="btn small" data-a="quitaPlanVal">Quitar plan</button></div></div>`}</div>
  ${!id && h`<div class="empty">Elige una campaña o sube un plan para tener medidas contra qué revisar.</div>`}`;
}
async function planVal(file) {
  const sitios = await leePlan(file); if (!sitios.length) throw new Error('No encontré ubicaciones en ese plan.');
  S.planVal = { cuenta: S.cuenta, nombre: Bs.limpio(file.name.replace(/\.xlsx$/i, '').replace(/_/g, ' ')), sitios };
  if (location.hash === '#/validador/plan') vista(); else location.hash = '#/validador/plan';
  toast(`Plan cargado: ${ubis(sitios.length)}.`);
}
async function creaCampana(nombre, sitios, o = {}) {
  const cu = S.cuentas.find(x => x.id === S.cuenta), id = B.nuevoId(), fe = fechasDe(sitios.find(s => s.per)?.per);
  await B.guardar('campanas/' + id, { cuenta: cu.id, nombre, titulo: cu.titulo || 'TESTIGOS DE CAMPAÑA', periodo: o.periodo || 'Única', ini: o.ini || (o.fin ? '' : fe.ini), fin: o.fin || (o.ini ? '' : fe.fin), activo: true, porSitio: Math.max(1, +o.porSitio || 2), porDiap: 2, carpeta: '', sitios, equivalencias: {}, seleccion: {}, conteo: {}, creado: new Date().toISOString(), por: S.user.email });
  location.hash = `#/c/${id}/plan`; toast(`Campaña creada con ${ubis(sitios.length)}.`);
}
let marcoVal, dado = '';
function montaValidador() {
  const id = idVal(ruta()); $('#val').hidden = !id; if (!id) return;
  let plan = null;
  if (id === 'plan') plan = Pl.planValidador(S.planVal.nombre, S.planVal.sitios);
  else if (id.startsWith('s-')) { const d = S.base?.porId.get(id.slice(2)); if (d) plan = Pl.planValidador(Bs.nombrePpt(d.nom, d.dir), [{ n: 1, ...Pl.sitio({ px: '' }, { d, por: 'manual' }) }]); }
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
  const { R, n, w } = buscaBase(S.qBase, 60); if (!w.length) return '';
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
  return h`<div class="pagehead"><h1>Cuentas</h1></div><form class="panel" id="fCuenta"><h3>Agregar cuenta</h3><p>Cada cuenta tiene sus campañas; todas usan la misma base de soportes.</p><div class="row"><label class="field" style="flex:1 1 200px"><span>Nombre</span><input type="text" name="nombre" required placeholder="Uber"></label><label class="field" style="flex:2 1 280px"><span>Título de sus PPT</span><input type="text" name="titulo" placeholder="TESTIGOS DE CAMPAÑA UBER"></label><button class="btn primary">Agregar</button></div></form>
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
const deForma = d => { const v = { nombre: Bs.limpio(d.get('nombre')), titulo: Bs.limpio(d.get('titulo')), periodo: d.get('periodo'), ini: d.get('ini'), fin: d.get('fin'), porSitio: Math.max(1, +d.get('porSitio') || 2) }; if (v.ini && v.fin && v.fin < v.ini) throw new Error('La fecha de fin es anterior a la de inicio.'); return v; };
const irA = (f, v) => { if (f === 'st') { S.F.st = v; } else S.F[f] = v === '—' ? '' : v; if (f !== 'st') S.F.st = ''; S.max = 0; if (ruta().v === 'control') vista(); else location.hash = '#/control'; };
const cuerpo = () => poner($('#cuerpo'), ruta().v === 'control' ? Co.cControl() : Co.cAvance());
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, d = new FormData(f), b = e.submitter, c = actual();
  const A = {
    fLogin: () => B.entrar(),
    fNueva: async () => {
      const plan = d.get('plan'); await creaCampana(Bs.limpio(d.get('nombre')), plan?.size ? await leePlan(plan) : [], Object.fromEntries(d));
    },
    fCampana: async () => { const v = deForma(d); await B.cambiar('campanas/' + f.dataset.c, Object.entries(v).map(([k, x]) => [[k], x])); Co.cierra(); vista(); toast('Campaña guardada.'); },
    fDuplica: async () => {
      const o = camp(f.dataset.c), v = deForma(d), ks = new Set(d.getAll('k')), sitios = structuredClone(o.sitios.filter(s => ks.has(s.k))); if (S.camps.some(x => x.cuenta === o.cuenta && Bs.norm(x.nombre) === Bs.norm(v.nombre))) throw new Error('Ya existe una campaña con ese nombre.');
      sitios.forEach((s, i) => { s.n = i + 1; }); const id = B.nuevoId();
      await B.guardar('campanas/' + id, { cuenta: o.cuenta, ...v, activo: true, porDiap: o.porDiap || 2, carpeta: '', sitios, equivalencias: {}, seleccion: {}, conteo: {}, creado: new Date().toISOString(), por: S.user.email }); Co.cierra(); vista(); toast(`Copia creada con ${ubis(sitios.length)}.`);
    },
    fUbi: () => guardaUbi(camp(f.dataset.c), f.dataset.k, d),
    fFicha: async () => { const o = camp(f.dataset.c), k = f.dataset.k; const s = o.seleccion?.[k], extra = extraDe(s, d.get('num')); await guardaSel(o, k, { fotos: s?.fotos, extra, marca: d.get('marca') === 'nohay' && extra > (s?.extra || 0) ? '' : d.get('marca'), com: d.get('com').trim() }); Co.cierra(); vista(); toast('Guardado.'); },
    fDrive: () => leerDrive(c, d.get('carpeta')), fZip: () => leerZip(c, d.get('zip'), d.get('rep')?.size ? d.get('rep') : null), fEntrega: () => entrega(c, d, b.value),
    fCuenta: async () => { const n = Bs.limpio(d.get('nombre')), id = Bs.norm(n).toLowerCase(); if (!id || S.cuentas.some(x => x.id === id)) throw new Error('Esa cuenta ya existe.'); await B.guardar('cuentas/' + id, { nombre: n, titulo: Bs.limpio(d.get('titulo')) || `TESTIGOS DE CAMPAÑA ${n.toUpperCase()}` }); f.reset(); toast('Cuenta agregada.'); },
    fUsuario: async () => { const m = d.get('mail').trim().toLowerCase(); if (!m.endsWith('@' + DOMINIO)) throw new Error(`El correo debe ser @${DOMINIO}.`); await B.guardar('usuarios/' + m, { nombre: Bs.limpio(d.get('nombre')), rol: d.get('rol'), activo: true }); f.reset(); toast('Acceso listo.'); },
  }[f.id]; if (A) ocupa(b, A);
});
document.addEventListener('click', e => {
  if (e.target.id === 'velo') return Co.cierra();
  const vf = e.target.closest('[data-verfotos]'); if (vf) { S.filtro = { edo: '', est: '', q: vf.dataset.verfotos, de: vf.getAttribute('href').split('/')[2] }; if (location.hash === vf.getAttribute('href')) { Co.cierra(); vista(); } return; }
  const ir = e.target.closest('[data-ir]'); if (ir) return irA(ir.dataset.ir, ir.dataset.val);
  const b = e.target.closest('button'), fila = e.target.closest('[data-fila]');
  if (e.target.closest('.nf')?.querySelector('input')) return;
  if (fila && !b) return Co.fichaSitio(camp(fila.dataset.fila), fila.dataset.k);
  if (!b || b.closest('#visor')) return; const c = camp(b.closest('[data-camp]')?.dataset.camp) || actual(), k = b.closest('.sitio')?.dataset.k, g = b.closest('.pend');
  if (b.dataset.mod) { const m = MODULOS.find(x => x.id === b.dataset.mod); if (m.id === S.modulo) { S.abierto = S.abierto === m.id ? '' : m.id; return lateral(); } location.hash = '#/' + m.ini; return; }
  if (b.dataset.per != null) { S.F.per = b.dataset.per; b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); return cuerpo(); }
  const ubi = c?.sitios.find(s => s.k === b.closest('tr[data-k]')?.dataset.k);
  if (b.dataset.est != null) { S.filtro.est = b.dataset.est; const A = asigna(c); poner($('#filtros'), filtros(c, A)); poner($('#sitios'), lista(c, A)); return observa(); }
  if (b.classList.contains('ele')) return alterna(c, k, b.parentElement.dataset.f).catch(falla);
  if (b.dataset.v != null) { V = { c, k, i: +b.dataset.v }; return visor(); }
  if (b.dataset.m) { const s = c.seleccion?.[k] || {}; return guardaSel(c, k, { fotos: s.fotos, marca: s.marca === b.dataset.m ? '' : b.dataset.m }).catch(falla); }
  const A = {
    tema: () => { const o = document.documentElement.dataset, t = o.theme !== 'dark'; if (t) o.theme = 'dark'; else delete o.theme; try { localStorage.setItem('bym-tema', t ? 'dark' : 'light'); } catch { /* */ } montaTema(); lateral(); },
    cierra: Co.cierra, mas: () => { S.max = (S.max || 150) + 300; cuerpo(); }, limpiaF: () => { S.F = F0(); vista(); },
    excel: async () => { Pp.descargar(await hacerXlsx('Control', Co.hojaControl()), `Control ${S.cuentas.find(x => x.id === S.cuenta)?.nombre || ''} ${new Date().toISOString().slice(0, 10)}.xlsx`); },
    chk: () => {
      const o = camp(fila.dataset.fila), q = fila.dataset.k, s = o.seleccion?.[q] || {}, listo = b.getAttribute('aria-pressed') === 'true', n = Ft.numFotos(s);
      // Quitar la palomita de una ubicación con sus fotos completas la deja en revisión.
      const p = guardaSel(o, q, { fotos: s.fotos, marca: listo ? (n >= o.porSitio ? 'revision' : '') : n >= o.porSitio ? '' : 'completa' }); cuerpo(); return p;
    },
    cEdita: () => Co.editaCampana(c), cDuplica: () => Co.duplicaCampana(c), cElimina: () => eliminaCampana(c),
    cArchiva: async () => { const v = c.activo === false; await B.cambiar('campanas/' + c.id, [[['activo'], v]]); toast(v ? 'Campaña reactivada.' : 'Archivada: ya no aparece en Avance ni en Control.'); },
    marcaTodas: () => { const l = [...document.querySelectorAll('#fDuplica [name=k]')], v = !l.every(x => x.checked); l.forEach(x => { x.checked = v; }); },
    uNueva: () => Co.editaUbicacion(c), uEdita: () => Co.editaUbicacion(c, ubi), uQuita: () => quitaSitio(c, ubi),
    uDuplica: async () => { const L = structuredClone(c.sitios), i = L.findIndex(s => s.k === ubi.k); L.splice(i + 1, 0, { ...structuredClone(ubi), k: claveLibre(c, ubi.k), ppt: ubi.ppt + ' (2)', pptEdit: true, mano: true }); await guardaSitios(c, L); vista(); toast('Ubicación duplicada. Cambia su nombre si hace falta.'); },
    uAgrega: async () => { const d = S.base.porId.get(b.dataset.id); await guardaSitios(c, [...structuredClone(c.sitios), { k: claveLibre(c, 'b' + d.id), ...Pl.sitio(Object.fromEntries(['id', 'nom', 'dir', 'edo', 'cd', 'prov', 'px', 'fmt', 'lat', 'lng', 'per'].map(x => [x, ''])), { d, por: 'manual' }), mano: true }]); const t = S.qAgrega; vista(); S.qAgrega = t; toast(`Agregada: ${d.nom}`); },
    salir: () => B.salir(), fotosDemo: () => ocupa(b, async () => { const { gruposDemo } = await import('./demo.js'); await usarFuente(c, { tipo: 'demo', nombre: 'Fotos de ejemplo', grupos: gruposDemo() }); }),
    quitaPpt: () => { delete S.ppts[c.id]; pintaPpt(c); },
    soloAvisos: () => { S.filtro.av = !S.filtro.av; vista(); },
    todas: () => { const F = asigna(c).fotos.get(k), s = c.seleccion?.[k] || {}; return guardaSel(c, k, s.fotos?.length ? { marca: s.marca === 'completa' ? '' : s.marca } : { fotos: F.map(f => ({ id: f.id, n: f.nombre })), marca: s.marca === 'nohay' ? '' : s.marca }); },
    confirma: () => { const v = $('select', g).value; if (!v) return toast('Elige primero la ubicación.', true); return confirma(c, [[g.dataset.g, v]]); },
    cnQuita: () => { S.conteo = null; vista(); }, cnGuarda: () => ocupa(b, guardaConteo),
    quitaPlanVal: () => { S.planVal = null; if (ruta().id) location.hash = '#/validador'; else vista(); }, planACampana: () => ocupa(b, async () => { const P = S.planVal; if (S.camps.some(x => x.cuenta === S.cuenta && Bs.norm(x.nombre) === Bs.norm(P.nombre))) throw new Error('Ya existe una campaña con ese nombre.'); await creaCampana(P.nombre, P.sitios); S.planVal = null; }),
    ignora: () => confirma(c, [[g.dataset.g, '-']]),
    confClaras: () => confirma(c, asigna(c).pendientes.filter(p => p.clara).map(p => [p.g.key, p.sug[0].s.k])),
    recupera: () => { const L = asigna(c).ignorados; for (const x of L) delete c.equivalencias[x.key]; refrescaFotos(); return B.cambiar('campanas/' + c.id, L.map(x => [['equivalencias', x.key], undefined])); },
  }[b.dataset.a]; if (A) Promise.resolve().then(A).catch(falla);
});
function eliminaCampana(c) {
  const n = Object.values(c.seleccion || {}).reduce((a, s) => a + (s.fotos?.length || 0), 0);
  if (!confirm(`¿Eliminar la campaña "${c.nombre}" con ${ubis(c.sitios.length)}${n ? ` y ${plural(n, 'foto elegida', 'fotos elegidas')}` : ''}? No se puede deshacer. Las fotos de Drive no se tocan. Si solo quieres ocultarla, usa Archivar.`)) return;
  if (actual() === c) location.hash = '#/campanas'; return B.borrar('campanas/' + c.id).then(() => toast('Campaña eliminada.'));
}
const montaTema = () => { const d = marcoVal?.contentDocument?.documentElement; if (d) { if (document.documentElement.dataset.theme) d.dataset.theme = 'dark'; else delete d.dataset.theme; } };
document.addEventListener('change', e => {
  const t = e.target, c = actual(), k = t.closest('tr')?.dataset;
  if (t.id === 'selCuenta') { S.cuenta = t.value; ls.set('cuenta', t.value); S.F = F0(); S.ultima = ''; if (ruta().v === 'c' || ruta().v === 'validador') location.hash = '#/' + (ruta().v === 'c' ? 'campanas' : 'validador'); vista(); return; }
  if (t.id === 'selCamp') { location.hash = `#/c/${t.value}/${ruta().t}`; return; }
  if (t.dataset.f && t.dataset.f !== 'q') { S.F[t.dataset.f] = t.value; S.max = 0; return cuerpo(); }
  if (t.dataset.nf != null) {
    const o = camp(t.closest('tr').dataset.fila), q = t.closest('tr').dataset.k, s = o.seleccion?.[q] || {};
    // Espera a que el cursor pase al siguiente campo antes de volver a pintar, y lo conserva ahí.
    S.espera = true; const repinta = () => setTimeout(() => { S.espera = false; S.sucia = false; if (ruta().v === 'control') conFoco(cuerpo); });
    try { const p = guardaSel(o, q, { fotos: s.fotos, extra: extraDe(s, t.value), marca: +t.value && ['nohay', 'revision'].includes(s.marca) ? '' : s.marca }); repinta(); p.catch(falla); } catch (x) { falla(x); repinta(); }
    return;
  }
  if (t.id === 'selVal') { location.hash = '#/validador/' + t.value; return; }
  if (t.id === 'fEdo') { S.filtro.edo = t.value; const A = asigna(c); poner($('#sitios'), lista(c, A)); return observa(); }
  if (t.id === 'fConteo' && t.files[0]) return void ocupa(t, async () => { const id = $('#cnCamp').value, r = await Pc.leerConteo(t.files[0]); if (!r.diaps.some(d => d.fotos)) throw new Error('No encontré fotos en esa presentación.'); S.conteo = { c: id, ...r, manual: {}, num: {}, todas: false }; vista(); });
  if (t.dataset.cnd) { S.conteo.manual[t.dataset.cnd] = t.value; return vista(); }
  if (t.id === 'cnTodas') { S.conteo.todas = t.checked; return vista(); }
  if (t.dataset.cnn != null) { const n = Number(t.value); if (t.value === '' || !Number.isInteger(n) || n < 0 || n > 999) falla(new Error('Escribe un número de fotos entre 0 y 999.')); else S.conteo.num[t.closest('tr').dataset.cn] = n; S.espera = true; setTimeout(() => { S.espera = false; S.sucia = false; conFoco(vista); }); return; }
  if (t.id === 'fPlanVal' && t.files[0]) return void ocupa(t, () => planVal(t.files[0]).finally(() => { t.value = ''; }));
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
  const t = e.target; if (t.id !== 'q' && t.id !== 'qBase' && t.id !== 'qAgrega' && t.dataset.f !== 'q') return; clearTimeout(tQ);
  tQ = setTimeout(() => {
    if (t.dataset.f) { S.F.q = t.value; S.max = 0; return cuerpo(); }
    if (t.id === 'qAgrega') { S.qAgrega = t.value; return poner($('#resAgrega'), resAgrega(actual())); }
    if (t.id === 'qBase') { S.qBase = t.value; return poner($('#resBase'), resBase()); }
    S.filtro.q = t.value; const c = actual(); if (!c) return;
    if (ruta().t === 'fotos') { poner($('#sitios'), lista(c, asigna(c))); observa(); } else { const p = t.selectionStart; vista(); const n = $('#q'); n.focus(); n.setSelectionRange(p, p); }
  }, 250);
});
window.addEventListener('beforeunload', e => { if (S.ocupado) e.preventDefault(); });
arranca();
