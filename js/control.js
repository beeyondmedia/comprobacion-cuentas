// Avance, Control y Campañas, con el formato de la app de comprobación.
import * as Bs from './base.js';
import * as Ft from './fotos.js';
import { $, h, Raw, poner, nf, plural, ubis, fecha, fechasTxt, S, PERIODOS, editor, admin, camp, deCuenta } from './ui.js';

const CLS = { Comprobado: 'dot-ok', 'En revisión': 'dot-rev', 'Con observaciones': 'dot-obs', Pendiente: 'dot-pen' };
export const pill = e => { const g = Ft.ESTATUS[e] || e; return h`<span class="pill p-${g.replace(/ /g, '-')}">${g}</span>`; };
const DET = { Regresar: 'Regresar a tomar foto', 'No hay': 'No hay foto', Incompleta: 'Faltan fotos por elegir', 'Por revisar': 'Fotos por elegir' };
export const detalle = e => DET[e] || '';
export const barra = k => { const w = n => (k.total ? n / k.total * 100 : 0) + '%'; return h`<div class="bar" role="img" aria-label="${k.pct}% comprobado"><span class="s-ok" style="width:${w(k.Comprobado)}"></span><span class="s-rev" style="width:${w(k['En revisión'])}"></span><span class="s-obs" style="width:${w(k['Con observaciones'])}"></span></div>`; };
const PRES = new Raw('aria-pressed="true"'), op = (v, t, sel) => h`<option value="${v}" ${v === sel ? 'selected' : ''}>${t}</option>`;

// Un renglón por ubicación de cada campaña activa de la cuenta.
export function renglones() {
  return deCuenta().flatMap(c => c.sitios.map(s => { const sel = c.seleccion?.[s.k] || {}, e = Ft.estadoSitio(sel, c.conteo?.[s.k] || 0, c.porSitio || 2); return { c, s, sel, e, st: Ft.ESTATUS[e], n: Ft.numFotos(sel), edo: Bs.estadoTexto(s.edo), ppt: !!(c.enPpt?.[s.k] && c.enPpt[s.k] >= (sel.enF || sel.en || '')) }; }));
}
export const cuenta = R => { const k = { total: R.length, Comprobado: 0, 'En revisión': 0, 'Con observaciones': 0, Pendiente: 0 }; for (const r of R) k[r.st]++; k.pct = k.total ? Math.floor(k.Comprobado / k.total * 100) : 0; return k; };
export function filtrar(R, sinEstatus) {
  const F = S.F, q = Bs.norm(F.q);
  return R.filter(r => (!F.camp || r.c.id === F.camp) && (!F.per || (r.c.periodo || 'Única') === F.per) && (!F.edo || r.edo === F.edo) && (!F.prov || r.s.prov === F.prov) && (!F.esp || r.s.esp === F.esp) && (sinEstatus || !F.st || r.st === F.st)
    && (!F.desde || (r.c.fin || r.c.ini || '') >= F.desde) && (!F.hasta || ((r.c.ini || r.c.fin) && (r.c.ini || r.c.fin) <= F.hasta)) && (!q || Bs.norm([r.s.ppt, r.s.nombre, r.s.dir, r.s.id].join(' ')).includes(q)));
}
function filtros(R, estatus) {
  const F = S.F, uni = f => [...new Set(R.map(f))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'es')), L = deCuenta();
  if (F.camp && !L.some(c => c.id === F.camp)) F.camp = '';
  return h`<div class="toolbar"><label>Campaña<select data-f="camp">${op('', 'Todas', F.camp)}${L.map(c => op(c.id, c.nombre, F.camp))}</select></label>
    <label>Periodo<div class="seg">${['', 'Previa', 'Durante', 'Única'].map(p => h`<button type="button" data-per="${p}" aria-pressed="${F.per === p}">${p || 'Todos'}</button>`)}</div></label>
    <label>Estado<select data-f="edo">${op('', 'Todos', F.edo)}${uni(r => r.edo).map(x => op(x, x, F.edo))}</select></label><label>Media owner<select data-f="prov">${op('', 'Todos', F.prov)}${uni(r => r.s.prov).map(x => op(x, x, F.prov))}</select></label>
    <label>Espacio<select data-f="esp">${op('', 'Todos', F.esp)}${uni(r => r.s.esp).map(x => op(x, x, F.esp))}</select></label>${estatus && h`<label>Estatus<select data-f="st">${op('', 'Todos', F.st)}${Object.keys(CLS).map(x => op(x, x, F.st))}</select></label>`}
    <label>Fechas<div class="daterange"><input type="date" data-f="desde" value="${F.desde}" aria-label="Desde"><span>a</span><input type="date" data-f="hasta" value="${F.hasta}" aria-label="Hasta"></div></label>
    <label class="grow">Buscar<input type="search" data-f="q" value="${F.q}" placeholder="Ubicación, dirección o ID"></label><button type="button" class="btn" data-a="limpiaF">Quitar filtros</button><button type="button" class="btn" data-a="excel">Exportar a Excel</button></div>`;
}
const kpi = (st, lab, n, main) => h`<div class="kpi click${main ? ' main' : ''}" role="button" tabindex="0" data-ir="st" data-val="${st}" ${S.kpi && S.F.st === st ? PRES : ''}><div class="lab ${CLS[st] || ''}">${main ? '' : '● '}${lab}</div><div class="n">${n}</div>${main}</div>`;
function resumen(R, control) {
  const k = cuenta(R), n = R.reduce((a, r) => a + r.n, 0); S.kpi = control;
  return h`<div class="summary">${kpi('', 'Avance de comprobación', k.pct + '%', h`${barra(k)}<div class="note" style="margin-top:6px">${nf(k.Comprobado)} de ${nf(k.total)} comprobados</div>${!control && h`<div class="note"><b>${plural(n, 'foto')}</b></div>`}`)}
    ${kpi('Comprobado', 'Comprobados', nf(k.Comprobado))}${kpi('En revisión', 'En revisión', nf(k['En revisión']))}${kpi('Con observaciones', 'Con observaciones', nf(k['Con observaciones']))}${kpi('Pendiente', 'Pendientes', nf(k.Pendiente))}</div>`;
}
const vacio = () => h`<div class="empty">${!S.listas ? 'Cargando…' : deCuenta().length ? 'Nada con estos filtros.' : h`Todavía no hay campañas. ${editor() && h`<a href="#/nueva">Sube la primera</a>.`}`}</div>`;

// ---------------------------------------------------------------- avance
export const vAvance = () => h`<div class="pagehead"><h1>Avance</h1><span class="note">Da clic en cualquier porcentaje, campaña o fila para ver esas ubicaciones en Control.</span></div>${filtros(renglones(), false)}<div id="cuerpo">${cAvance()}</div>`;
export function cAvance() {
  const R = filtrar(renglones(), true), grupos = f => { const m = new Map(); for (const r of R) { const x = f(r) || '—'; m.set(x, [...(m.get(x) || []), r]); } return [...m].map(([n, l]) => ({ n, k: cuenta(l) })); };
  const barras = (l, f) => l.map(({ n, k }) => h`<div class="rowbar click" role="button" tabindex="0" data-ir="${f}" data-val="${n}"><span class="name" title="${n}">${n}</span>${barra(k)}<span class="n">${k.Comprobado}/${k.total}</span><span class="pct">${k.pct}%</span></div>`);
  const falta = x => x.k.total - x.k.Comprobado, mas = (a, b) => b.k.total - a.k.total;
  return h`${resumen(R, false)}<div class="legend"><span><b style="background:var(--ok)"></b>Comprobado</span><span><b style="background:var(--warn)"></b>En revisión</span><span><b style="background:var(--bad)"></b>Con observaciones</span><span><b style="background:var(--idle-soft);border:1px solid var(--line)"></b>Pendiente</span></div>
    ${!R.length ? vacio() : h`<div class="cards">${deCuenta().map(c => { const l = R.filter(r => r.c === c); if (!l.length) return ''; const k = cuenta(l), n = l.reduce((a, r) => a + r.n, 0);
      return h`<div class="card click" role="button" tabindex="0" data-ir="camp" data-val="${c.id}"><div><div class="t">${c.nombre}</div><div class="note">${[c.periodo || 'Única', fechasTxt(c)].filter(Boolean).join(' · ')}</div></div><div class="big">${k.pct}%</div>${barra(k)}<div class="note">${k.Comprobado} de ${k.total} comprobados · ${plural(k.Pendiente, 'pendiente')}</div><div class="note"><b>${plural(n, 'foto')}</b></div></div>`; })}</div>
    <div class="grid2"><div class="panel"><h3>Por media owner</h3><p class="note">Primero los que tienen más pendientes.</p>${barras(grupos(r => r.s.prov).sort((a, b) => falta(b) - falta(a) || mas(a, b)), 'prov')}</div><div class="panel"><h3>Por estado</h3>${barras(grupos(r => r.edo).sort(mas), 'edo')}<h3 style="margin-top:18px">Por tipo de espacio</h3>${barras(grupos(r => r.s.esp).sort(mas), 'esp')}</div></div>`}`;
}

// ---------------------------------------------------------------- control
export const nombreDe = m => m ? S.usuarios.find(u => u.id === m)?.nombre || (m === S.user.email ? S.user.nombre : m) : '';
export const vControl = () => h`<div class="pagehead"><h1>Control de comprobación</h1>${editor() && h`<a class="btn" style="text-decoration:none" href="#/contar">Contar fotos de una PPT</a>`}</div>${filtros(renglones(), true)}<div id="cuerpo">${cControl()}</div>`;
export function cControl() {
  const T = renglones(), R = filtrar(T), max = S.max || 150, E = editor(), sn = v => h`<span class="yn ${v ? 'y' : 'n'}">${v ? 'Sí' : 'No'}</span>`;
  return h`${resumen(filtrar(T, true), true)}${!R.length ? vacio() : h`<div class="tablebox"><table><thead><tr><th title="Comprobado">✓</th><th>Ubicación</th><th class="hide-sm">ID</th><th>Owner</th><th class="hide-sm">Estado</th><th>Campaña · periodo</th><th>Fotos</th><th class="hide-sm" title="Hay fotos en su carpeta">Con fotos</th><th class="hide-sm" title="Sus fotos actuales ya salieron en una PPT">PPT</th><th>Estatus</th><th class="hide-sm">Verificó</th></tr></thead><tbody>
    ${R.slice(0, max).map(r => h`<tr class="click" data-fila="${r.c.id}" data-k="${r.s.k}"><td><button type="button" class="chk" data-a="chk" aria-pressed="${r.st === 'Comprobado'}" aria-label="Comprobado: ${r.s.ppt}" ${E ? '' : 'disabled'}>✓</button></td><td class="ub">${r.s.ppt}<small>${[r.s.esp, r.s.ppt !== r.s.nombre && r.s.nombre].filter(Boolean).join(' · ')}</small></td><td class="mono hide-sm">${r.s.id}</td><td>${r.s.prov}</td><td class="hide-sm">${r.edo}<span class="sub">${r.s.cd}</span></td>
      <td>${r.c.nombre}<span class="sub">${[r.c.periodo || 'Única', fechasTxt(r.c)].filter(Boolean).join(' · ')}</span></td><td class="num nf">${E ? h`<input type="number" data-nf min="0" max="999" step="1" inputmode="numeric" value="${r.n}" aria-label="Fotos de ${r.s.ppt}">` : r.n} de ${r.c.porSitio}${r.sel.extra > 0 && h`<span class="sub">${r.sel.extra} a mano</span>`}</td><td class="hide-sm">${sn(r.c.conteo?.[r.s.k] > 0 || r.n > 0)}</td><td class="hide-sm">${sn(r.ppt)}</td><td>${pill(r.e)}${detalle(r.e) && h`<span class="sub">${detalle(r.e)}</span>`}</td><td class="hide-sm">${nombreDe(r.sel.por)}</td></tr>`)}</tbody></table>
    ${R.length > max && h`<div class="more"><button type="button" class="btn" data-a="mas">Mostrar más (${nf(R.length - max)} restantes)</button></div>`}</div>`}`;
}
export function hojaControl() {
  return [['Campaña', 'Periodo', 'Inicio', 'Fin', 'Nº', 'Ubicación', 'Nombre en la base', 'Dirección', 'ID', 'Media owner', 'Espacio', 'Estado', 'Ciudad', 'Medidas', 'Fotos', 'Fotos agregadas a mano', 'Fotos pedidas', 'En PPT', 'Estatus', 'Detalle', 'Comentario', 'Verificó', 'Fecha'],
    ...filtrar(renglones(), location.hash.startsWith('#/avance')).map(r => [r.c.nombre, r.c.periodo || 'Única', r.c.ini, r.c.fin, r.s.n, r.s.ppt, r.s.nombre, r.s.dir, r.s.id, r.s.prov, r.s.esp, r.edo, r.s.cd, Bs.medidasTexto(r.s.medidas), r.n, r.sel.extra || 0, r.c.porSitio, r.ppt ? 'Sí' : 'No', r.st, detalle(r.e), r.sel.com, nombreDe(r.sel.por), r.sel.en?.slice(0, 10)])];
}

// ---------------------------------------------------------------- panel lateral
export function cajon(titulo, sobre, cuerpo, pie) { const d = $('#cajon'); poner(d, h`<header><div style="flex:1;min-width:0"><div class="mono">${sobre}</div><h2>${titulo}</h2></div><button class="btn" type="button" data-a="cierra">Cerrar</button></header>${cuerpo}${pie}`); d.hidden = false; $('#velo').hidden = false; ($('input:not([type=hidden]),select,textarea', d) || $('button', d)).focus(); }
export const cierra = () => { $('#cajon').hidden = true; poner($('#cajon'), ''); $('#velo').hidden = true; };
export function fichaSitio(c, k) {
  const r = renglones().find(x => x.c.id === c.id && x.s.k === k); if (!r) return; const s = r.s, E = editor(), m = r.sel.marca || '';
  cajon(s.ppt, `${c.nombre} · Nº ${s.n}`, h`<form class="body" id="fFicha" data-c="${c.id}" data-k="${k}"><div class="row" style="align-items:center">${pill(r.e)}<span class="note">${r.n} de ${plural(c.porSitio, 'foto')}${detalle(r.e) && ' · ' + detalle(r.e)}</span></div>
    <label class="field"><span>Estatus</span><select name="marca" ${E ? '' : 'disabled'}>${op('', 'Automático, según las fotos elegidas', m)}${op('completa', 'Comprobado', m)}${op('revision', 'En revisión', m)}${op('regresar', 'Con observaciones: regresar a tomar foto', m)}${op('nohay', 'Con observaciones: no hay foto', m)}</select></label>
    <label class="field"><span>Número de fotos</span><input type="number" name="num" min="0" max="999" step="1" value="${r.n}" ${E ? '' : 'disabled'}></label><p class="note" style="margin-top:-6px">${plural(r.sel.fotos?.length || 0, 'elegida')} en la app. Si agregaste más por fuera, escribe el total.</p>
    <label class="field"><span>Comentario</span><textarea name="com" rows="3" ${E ? '' : 'disabled'}>${r.sel.com}</textarea></label>
    <dl class="meta"><dt>Nombre en la base</dt><dd>${s.nombre}</dd><dt>Dirección</dt><dd>${s.dir || '—'}</dd><dt>ID</dt><dd>${s.id || 'Sin enlazar'}</dd><dt>Media owner</dt><dd>${s.prov || '—'}</dd><dt>Espacio</dt><dd>${s.esp || '—'}</dd><dt>Estado</dt><dd>${[r.edo, s.cd].filter(Boolean).join(', ')}</dd><dt>Medidas de arte</dt><dd>${Bs.medidasTexto(s.medidas) || '—'}</dd>${r.sel.por && h`<dt>Verificó</dt><dd>${nombreDe(r.sel.por)}, ${fecha(r.sel.en)}</dd>`}</dl></form>`,
    h`<footer><a class="btn" style="text-decoration:none" href="#/c/${c.id}/fotos" data-verfotos="${s.ppt}">Ver sus fotos</a>${E && h`<button class="btn primary" form="fFicha">Guardar</button>`}</footer>`);
}

// ---------------------------------------------------------------- campañas
export function vCampanas() {
  const E = editor(), L = [...deCuenta(true)].sort((a, b) => (a.activo === false) - (b.activo === false) || (b.creado || '').localeCompare(a.creado || '')), cu = S.cuentas.find(c => c.id === S.cuenta), lk = (r, t, x = '') => h`<a class="btn small ${x}" style="text-decoration:none" href="#/${r}">${t}</a>`;
  return h`<div class="pagehead"><h1>Campañas</h1>${E && h`<a class="btn primary" style="text-decoration:none" href="#/nueva">Subir campaña nueva</a>`}</div>${!L.length && h`<div class="panel">${vacio()}</div>`}
  <div class="stack">${L.map(c => { const k = cuenta(c.sitios.map(s => ({ st: Ft.ESTATUS[Ft.estadoSitio(c.seleccion?.[s.k], c.conteo?.[s.k] || 0, c.porSitio || 2)] })));
    return h`<div class="panel" data-camp="${c.id}"><div class="row" style="justify-content:space-between;align-items:center"><div><h3 style="margin:0">${c.nombre} ${c.activo === false && h`<span class="pill p-cancelada">Archivada</span>`}</h3><span class="note">${cu?.nombre} · creada ${fecha(c.creado)}</span></div>
      ${E && h`<div class="row"><button class="btn small" type="button" data-a="cEdita">Editar</button><button class="btn small" type="button" data-a="cDuplica">Duplicar</button>${admin() && h`<button class="btn small danger" type="button" data-a="cElimina">Eliminar</button>`}<button class="btn small" type="button" data-a="cArchiva">${c.activo === false ? 'Reactivar' : 'Archivar'}</button></div>`}</div>
      <div class="tablebox" style="margin-top:10px"><table><thead><tr><th>Periodo</th><th>Fechas</th><th>Ubicaciones</th><th>Comprobados</th><th style="min-width:160px">Avance</th><th></th></tr></thead><tbody><tr><td><b>${c.periodo || 'Única'}</b></td><td>${fechasTxt(c) || '—'}</td><td class="num">${k.total}</td><td class="num">${k.Comprobado}</td><td>${barra(k)}<span class="note">${k.pct}%</span></td>
        <td><div class="row" style="justify-content:flex-end">${lk(`c/${c.id}/plan`, E ? 'Editar ubicaciones' : 'Ver ubicaciones', 'primary')}${lk(`c/${c.id}/fotos`, 'Fotos')}${lk(`c/${c.id}/entrega`, 'PPT')}${lk(`validador/${c.id}`, 'Artes')}</div></td></tr></tbody></table></div></div>`; })}</div>`;
}
const datos = (c, titulo) => h`<label class="field"><span>Nombre</span><input type="text" name="nombre" value="${c.nombre}" required></label>
  <label class="field"><span>Título en la PPT</span><input type="text" name="titulo" value="${titulo}" required></label>${camposPeriodo(c)}
  <label class="field"><span>Fotos que se piden por ubicación</span><input type="number" name="porSitio" min="1" max="60" value="${c.porSitio || 2}" required></label>`;
export const camposPeriodo = c => h`<label class="field"><span>Periodo</span><select name="periodo">${PERIODOS.map(p => op(p, p, c.periodo || 'Única'))}</select></label><label class="field"><span>Inicio</span><input type="date" name="ini" value="${c.ini}"></label><label class="field"><span>Fin</span><input type="date" name="fin" value="${c.fin}"></label>`;
export const editaCampana = c => cajon('Editar campaña', c.nombre, h`<form class="body" id="fCampana" data-c="${c.id}">${datos(c, c.titulo)}<p class="note">Las ubicaciones se cambian en <a href="#/c/${c.id}/plan">Editar ubicaciones</a>.</p></form>`, h`<footer><button class="btn primary" form="fCampana">Guardar</button></footer>`);
export const duplicaCampana = c => cajon('Duplicar campaña', 'Copia de ' + c.nombre, h`<form class="body" id="fDuplica" data-c="${c.id}"><p class="note" style="margin:0">Se crea una campaña nueva con estos datos y las ubicaciones que dejes marcadas. Las fotos y el avance empiezan en cero.</p>${datos({ ...c, nombre: c.nombre + ' (copia)' }, c.titulo)}
  <fieldset class="lista"><legend>Ubicaciones <button type="button" class="btn small" data-a="marcaTodas">Marcar o desmarcar todas</button></legend>${c.sitios.map(s => h`<label><input type="checkbox" name="k" value="${s.k}" checked> ${s.n}. ${s.ppt} <span class="note">${Bs.estadoTexto(s.edo)}</span></label>`)}</fieldset></form>`, h`<footer><button class="btn primary" form="fDuplica">Crear copia</button></footer>`);

// ---------------------------------------------------------------- ubicaciones
export const editaUbicacion = (c, s) => cajon(s ? 'Editar ubicación' : 'Agregar ubicación a mano', c.nombre, h`<form class="body" id="fUbi" data-c="${c.id}" data-k="${s?.k}">
  ${[['ppt', 'Nombre en la PPT'], ['dir', 'Dirección'], ['edo', 'Estado'], ['cd', 'Ciudad'], ['prov', 'Media owner'], ['esp', 'Espacio'], ['fmt', 'Formatos']].map(([k, t]) => h`<label class="field"><span>${t}</span><input type="text" name="${k}" value="${k === 'edo' ? Bs.estadoTexto(s?.edo || '') : s?.[k]}" ${k === 'ppt' ? 'required' : ''}></label>`)}
  <label class="field"><span>Medidas de arte</span><input type="text" name="medidas" value="${Bs.medidasTexto(s?.medidas || [])}" placeholder="510x1550 / 510x1300"></label><p class="note">Solo cambia en esta campaña; la base de soportes queda igual.</p></form>`, h`<footer><button class="btn primary" form="fUbi">Guardar</button></footer>`);
