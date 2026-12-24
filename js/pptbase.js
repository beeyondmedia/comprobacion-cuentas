// Parte de una PPT ya hecha: reconoce sus ubicaciones, agrega las que faltan, completa las pendientes y suma
// fotos nuevas. Todo lo demás se copia tal cual. El archivo original no se modifica: sale una copia.
import { openZip, readEntry, buildZip, newEntry } from './zip.js';
import { norm, limpio } from './base.js';
import { parecido } from './fotos.js';
import { crearPpt, PPTX_TYPE, MAX_POR_DIAP, sinSobrantes } from './ppt.js';

export const attr = (s, n) => (s.match(new RegExp(`\\s${n}="([^"]*)"`)) || [])[1];
export const unxml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');
export const rels = xml => [...xml.matchAll(/<Relationship\b[^>]*>/g)].map(([raw]) => ({ raw, id: attr(raw, 'Id'), type: attr(raw, 'Type') || '', target: attr(raw, 'Target') || '', ext: attr(raw, 'TargetMode') === 'External' }));
const relsDoc = l => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + l.join('') + '</Relationships>';
export const relsDe = p => p.replace(/([^/]+)$/, '_rels/$1.rels');
const REL_SLIDE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide', CT_SLIDE = 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml';
const W0 = 9144000, H0 = 5143500;
export function ruta(base, t) {
  if (t.startsWith('/')) return t.slice(1);
  const p = base.split('/'); p.pop(); for (const x of t.split('/')) { if (x === '..') p.pop(); else if (x !== '.') p.push(x); } return p.join('/');
}
export const caja = b => { const o = b.match(/<a:off\b[^>]*>/), e = b.match(/<a:ext\b[^>]*\scx=[^>]*>/); return o && e ? { x: +attr(o[0], 'x'), y: +attr(o[0], 'y'), w: +attr(e[0], 'cx'), h: +attr(e[0], 'cy') } : null; };
export const parrafos = b => [...b.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)].map(p => limpio([...p[1].matchAll(/<a:t>([^<]*)<\/a:t>|<a:br\b/g)].map(x => x[1] == null ? ' ' : unxml(x[1])).join(''))).filter(Boolean);

/** → { nombre, zip, porNombre, pres, relsPres, W, H, diaps: [{ i, path, sldId, rels, clave, textos, pend, fotos: [{ media, nombre, recorte }], otras }] } */
export async function leerPpt(file) {
  let zip; try { zip = await openZip(file); } catch { throw new Error(`"${file.name}" no se pudo abrir. Debe ser una presentación .pptx.`); }
  const porNombre = new Map(zip.entries.map(e => [e.name, e])), texto = async n => porNombre.has(n) ? (await readEntry(zip, porNombre.get(n))).text() : '';
  const pres = await texto('ppt/presentation.xml'); if (!pres) throw new Error(`"${file.name}" no es una presentación de PowerPoint.`);
  const sz = (pres.match(/<p:sldSz\b[^>]*>/) || [''])[0], W = +attr(sz, 'cx') || W0, H = +attr(sz, 'cy') || H0;
  if (Math.abs(W / H - 16 / 9) > 0.01) throw new Error('Esa presentación no es panorámica (16:9), así que las diapositivas nuevas no coincidirían.');
  const relsPres = rels(await texto('ppt/_rels/presentation.xml.rels')), diaps = [];
  for (const [sldId] of pres.matchAll(/<p:sldId\s[^>]*?(?:\/>|>[\s\S]*?<\/p:sldId>)/g)) {
    const r = relsPres.find(x => x.id === attr(sldId, 'r:id')); if (!r) continue;
    const path = ruta('ppt/presentation.xml', r.target), xml = await texto(path), rs = rels(await texto(relsDe(path))), fotos = []; let otras = 0;
    // Las imágenes dentro de un grupo se cuentan, pero no se pueden reacomodar.
    const suelto = xml.replace(/<p:grpSp>[\s\S]*<\/p:grpSp>/g, g => { otras += (g.match(/<a:blip\b/g) || []).length; return ''; });
    const textos = [], todo = [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(m => m[0]); let clave = '';
    for (const b of todo) { const ps = parrafos(b), n = (b.match(/\sname="BT-UBICACION\|([^"]*)"/) || [])[1]; if (n) clave = unxml(n); if (ps.length) textos.push(ps.join(' '), ...(ps.length > 1 ? ps : [])); }
    for (const [b] of suelto.matchAll(/<p:(pic|sp)>[\s\S]*?<\/p:\1>/g)) {
      const blip = b.match(/<a:blip\b[^>]*>/); if (!blip) continue;
      const rel = rs.find(x => x.id === attr(blip[0], 'r:embed')), g = caja(b), ph = /<p:ph\b/.test(b);
      if (!rel || rel.ext) { otras++; continue; }
      // Foto = imagen mediana o grande del lado derecho; panel, íconos y logotipo no cuentan.
      if (g ? !(g.w * g.h >= W * H * 0.01 && g.w * g.h <= W * H * 0.65 && g.x + g.w / 2 >= W * 0.38) : !ph) continue;
      const c = (b.match(/<a:srcRect\b[^>]*>/) || [''])[0], q = n => Math.max(0, (+attr(c, n) || 0) / 100000), recorte = { l: q('l'), t: q('t'), r: q('r'), b: q('b') };
      fotos.push({ media: ruta(path, rel.target), nombre: (unxml(attr(b, 'descr') || '').match(/^Foto (.+)$/) || [])[1] || '', recorte: Object.values(recorte).some(Boolean) ? recorte : null, x: g?.x ?? 0, y: g?.y ?? 1e12 });
    }
    fotos.sort((a, b) => Math.abs(a.y - b.y) > W * 0.02 ? a.y - b.y : a.x - b.x);
    diaps.push({ i: diaps.length + 1, path, sldId, rid: r.id, rels: rs, clave, textos, fotos, otras, pend: textos.some(t => /^pendiente\b/i.test(t)) });
  }
  return { nombre: file.name, zip, porNombre, texto, pres, relsPres, W, H, diaps };
}

/** Qué diapositivas son de cada ubicación. manual: { ruta de la diapositiva: clave del sitio | '-' }.
 *  → { de: Map(k → diaps), dudas: [{ d, sug: [sitio] }] } */
export function reconocer(p, sitios, manual = {}) {
  const de = new Map(sitios.map(s => [s.k, []])), dudas = [], idx = new Map();
  for (const s of sitios) for (const t of new Set([s.ppt, s.nombre, s.dir].map(norm).filter(Boolean))) idx.set(t, [...(idx.get(t) || []), s]);
  for (const d of p.diaps) {
    const m = manual[d.path]; if (m === '-') continue; if (m && de.has(m)) { de.get(m).push(d); continue; }
    if (d.clave && de.has(d.clave)) { de.get(d.clave).push(d); continue; }
    let c = []; for (const t of d.textos) { c = idx.get(norm(t)) || idx.get(norm(t.replace(/^\d+\s*[.)-]\s*/, ''))) || []; if (c.length) break; }
    if (c.length === 1) { de.get(c[0].k).push(d); continue; }
    if (!d.fotos.length && !d.otras && !d.pend && !c.length) continue;   // portada, separador o cierre
    const sug = c.length ? c : sitios.map(s => ({ s, p: Math.max(0, ...d.textos.map(t => parecido(t, s.ppt))) })).filter(x => x.p >= 0.5).sort((a, b) => b.p - a.p).slice(0, 4).map(x => x.s);
    dudas.push({ d, sug });
  }
  return { de, dudas };
}

/** Qué se hará con una ubicación. elegidas: [{ id, n }]. modo: lo que pidió la persona ('nada' | 'agregar' | 'reemplazar').
 *  → { tipo: 'falta' | 'pendiente' | 'igual' | 'fotos', modo, nuevas, enPpt, sobran, sinNombre } */
export function decidir(diaps, elegidas, modo) {
  if (!diaps.length) return { tipo: 'falta', modo: 'agregar', nuevas: elegidas };
  const F = diaps.flatMap(d => d.fotos), enPpt = F.length + diaps.reduce((a, d) => a + d.otras, 0);
  if (!enPpt) return { tipo: 'pendiente', modo: elegidas.length ? 'reemplazar' : 'nada', nuevas: elegidas, enPpt };
  const hay = new Set(F.map(f => f.nombre).filter(Boolean)), nuevas = elegidas.filter(e => !hay.has(e.n)), quiere = new Set(elegidas.map(e => e.n));
  const sinNombre = enPpt - F.filter(f => f.nombre).length, sobran = F.filter(f => f.nombre && !quiere.has(f.nombre)).length;
  if (!elegidas.length || (!nuevas.length && !sobran && !sinNombre)) return { tipo: 'igual', modo: 'nada', nuevas: [], enPpt, sobran: 0, sinNombre };
  // Si no se sabe qué fotos trae la PPT, no se toca hasta que la persona decida: podrían repetirse.
  return { tipo: 'fotos', modo: modo || (sinNombre ? 'nada' : sobran ? 'reemplazar' : 'agregar'), nuevas, enPpt, sobran, sinNombre };
}

/** opts: los de crearPpt, con items = [{ s, elegidas }] en orden del plan, más { base, manual, modos, foto(s, elegida) }.
 *  → { blob, diapositivas, agregadas, completadas, conFotos } */
export async function actualizarPpt(o) {
  const p = o.base, { de } = reconocer(p, o.sitios, o.manual), n = Math.min(MAX_POR_DIAP, Math.max(1, o.porDiap)), acc = [];
  for (const { s, elegidas } of o.items) {
    const D = de.get(s.k), q = decidir(D, elegidas, o.modos?.[s.k]), ult = D.at(-1), pide = l => l.map(e => o.foto(s, e));
    if (q.tipo === 'falta') { if (elegidas.length || o.vacios) acc.push({ que: 'falta', s, fotos: pide(elegidas), quita: [] }); }
    else if (q.modo === 'reemplazar' && elegidas.length) acc.push({ que: q.tipo, s, fotos: pide(elegidas), quita: D });
    else if (q.modo === 'agregar' && q.nuevas.length) {
      const total = D.reduce((a, d) => a + d.fotos.length + d.otras, 0);
      if (ult.fotos.length < n && !ult.otras) acc.push({ que: 'fotos', s, quita: [ult], offset: total - ult.fotos.length, fotos: [...ult.fotos.map(f => previa(p, f)), ...pide(q.nuevas)] });
      else acc.push({ que: 'fotos', s, quita: [], tras: ult, offset: total, fotos: pide(q.nuevas) });
    }
  }
  if (!acc.length) throw new Error('La PPT ya tiene todo lo elegido: no hay nada que agregar.');
  const gen = await crearPpt({ ...o, porDiap: n, items: acc }), g = await openZip(gen.blob), gBy = new Map(g.entries.map(e => [e.name, e])), gT = async x => (await readEntry(g, gBy.get(x))).text();

  const fuera = new Set(['ppt/presentation.xml', 'ppt/_rels/presentation.xml.rels', '[Content_Types].xml', 'docProps/app.xml']), extra = [], usos = new Map(), disenos = new Map(); let blanco = '';
  for (const e of p.zip.entries) {
    if (e.name.endsWith('.rels')) { const de2 = e.name.replace('_rels/', '').replace(/\.rels$/, ''); for (const r of rels(await p.texto(e.name))) if (!r.ext) { const m = ruta(de2, r.target); usos.set(m, (usos.get(m) || 0) + 1); } }
    if (/^ppt\/slideLayouts\/[^/]+\.xml$/.test(e.name)) { const x = await p.texto(e.name), nom = attr((x.match(/<p:cSld\b[^>]*>/) || [''])[0], 'name'); if (nom) disenos.set(nom, e.name); if (/<p:sldLayout\b[^>]*\stype="blank"/.test(x)) blanco ||= e.name; }
  }
  const layoutDe = d => d?.rels.find(r => r.type.endsWith('/slideLayout')), otro = p.diaps.map(d => layoutDe(d) && ruta(d.path, layoutDe(d).target)).find(Boolean);
  let ct = await p.texto('[Content_Types].xml'), presRels = await p.texto('ppt/_rels/presentation.xml.rels'), pres = p.pres;
  for (const [x, t] of [['jpeg', 'image/jpeg'], ['png', 'image/png']]) if (!new RegExp(`<Default\\b[^>]*Extension="${x}"`, 'i').test(ct)) ct = ct.replace(/<Types\b[^>]*>/, m => `${m}<Default Extension="${x}" ContentType="${t}"/>`);
  let nS = Math.max(0, ...[...p.porNombre.keys()].map(x => +(x.match(/^ppt\/slides\/slide(\d+)\.xml$/) || [])[1] || 0)), nId = Math.max(255, ...p.diaps.map(d => +attr(d.sldId, 'id'))), nR = Math.max(0, ...p.relsPres.map(r => +(r.id.match(/^rId(\d+)$/) || [])[1] || 0)), nM = 0;
  const marca = Date.now().toString(36), orden = p.diaps.map(d => d.sldId), k = p.W / W0;
  // Una PPT hecha en PowerPoint suele medir 13.33 pulgadas: las diapositivas nuevas se escalan a su tamaño.
  const escala = x => Math.abs(k - 1) < 0.002 ? x : x.replace(/<a:(?:off|ext|ln|bodyPr)\b[^>]*>/g, t => t.replace(/\s(x|y|cx|cy|w|lIns|rIns|tIns|bIns)="(-?\d+)"/g, (_, a, v) => ` ${a}="${Math.round(v * k)}"`)).replace(/(<a:(?:rPr|endParaRPr|defRPr)\b[^>]*\ssz=")(\d+)"/g, (_, a, v) => `${a}${Math.round(v * k / 50) * 50}"`);
  const suelta = m => { const u = (usos.get(m) || 0) - 1; usos.set(m, u); if (u <= 0) fuera.add(m); };
  const sueltaMedios = d => { for (const r of d.rels) if (!r.ext && /\/(image|media|video|audio)$/.test(r.type)) suelta(ruta(d.path, r.target)); fuera.add(d.path); fuera.add(relsDe(d.path)); };

  // Copia una diapositiva generada: encima de `d` si viene, o como nueva.
  const copia = async (num, d) => {
    const gp = `ppt/slides/slide${num}.xml`, out = []; let path = d?.path, id = d?.sldId;
    for (const r of rels(await gT(relsDe(gp)))) {
      if (r.ext) out.push(r.raw);
      else if (r.type.endsWith('/slideLayout')) { const nom = attr(((await gT(ruta(gp, r.target))).match(/<p:cSld\b[^>]*>/) || [''])[0], 'name'), l = (Math.abs(k - 1) < 0.002 && disenos.get(nom)) || blanco || otro; if (!l) throw new Error('La PPT cargada no tiene un diseño que se pueda usar.'); out.push(`<Relationship Id="${r.id}" Type="${r.type}" Target="/${l}"/>`); }
      else if (r.type.endsWith('/image')) { const o2 = ruta(gp, r.target), nom = `bt-${marca}-${++nM}.${o2.split('.').pop().toLowerCase()}`; extra.push({ name: 'ppt/media/' + nom, zip: g, entry: gBy.get(o2) }); out.push(`<Relationship Id="${r.id}" Type="${r.type}" Target="../media/${nom}"/>`); }
    }
    if (d) { let q = 0; for (const r of d.rels) if (/\/(notesSlide|comments)$/.test(r.type)) out.push(`<Relationship Id="rIdBt${++q}" Type="${r.type}" Target="${r.target}"/>`); sueltaMedios(d); }
    else {
      path = `ppt/slides/slide${++nS}.xml`; const rid = 'rId' + ++nR; id = `<p:sldId id="${++nId}" r:id="${rid}"/>`;
      ct = ct.replace('</Types>', () => `<Override PartName="/${path}" ContentType="${CT_SLIDE}"/></Types>`); presRels = presRels.replace('</Relationships>', () => `<Relationship Id="${rid}" Type="${REL_SLIDE}" Target="slides/slide${nS}.xml"/></Relationships>`);
    }
    extra.push(newEntry(path, escala(await gT(gp))), newEntry(relsDe(path), relsDoc(out))); return id;
  };
  const quita = d => {
    orden.splice(orden.indexOf(d.sldId), 1); sueltaMedios(d); const partes = [d.path];
    for (const r of d.rels) if (/\/(notesSlide|comments)$/.test(r.type)) { const x = ruta(d.path, r.target); partes.push(x); fuera.add(x); fuera.add(relsDe(x)); }
    for (const x of partes) ct = ct.replace(new RegExp(`<Override\\b[^>]*PartName="/${x.replace(/[.\\/]/g, '\\$&')}"[^>]*>`), '');
    presRels = presRels.replace(p.relsPres.find(r => r.id === d.rid).raw, '');
  };
  const faltan = new Map();
  for (const [i, a] of acc.entries()) {
    const nums = [...gen.porItem[i]], ids = []; let tras = a.tras?.sldId;
    if (a.que === 'falta') { for (const x of nums) ids.push(await copia(x)); faltan.set(a.s.k, ids); continue; }
    for (const d of a.quita) if (nums.length) { await copia(nums.shift(), d); tras = d.sldId; } else quita(d);
    for (const x of nums) { const id = await copia(x); orden.splice(orden.indexOf(tras) + 1, 0, id); tras = id; }
    a.fin = tras;
  }
  // Las que faltaban entran en el orden del plan, detrás de la ubicación anterior que ya esté en la PPT.
  const fin = new Map(acc.filter(a => a.fin).map(a => [a.s.k, a.fin])), donde = s => Math.max(-1, ...de.get(s.k).map(d => orden.indexOf(d.sldId)), fin.has(s.k) ? orden.indexOf(fin.get(s.k)) : -1);
  const prim = orden.findIndex(id => p.diaps.some(d => d.sldId === id && [...de.values()].some(l => l.includes(d)))); let pos = prim < 0 ? orden.length - 1 : prim - 1;
  for (const s of o.sitios) { const l = faltan.get(s.k), y = donde(s); if (l) { orden.splice(pos + 1, 0, ...l); pos += l.length; } else if (y >= 0) pos = y; }

  pres = pres.replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>|<p:sldIdLst\/>/, () => `<p:sldIdLst>${orden.join('')}</p:sldIdLst>`);
  // Secciones de PowerPoint: cada diapositiva debe estar en una, junto a su vecina.
  if (/<p14:sectionLst/.test(pres)) {
    const ids = orden.map(x => attr(x, 'id')), marcaId = id => new RegExp(`<p14:sldId\\s+id="${id}"\\s*/>`);
    for (const d of p.diaps) if (!orden.includes(d.sldId)) pres = pres.replace(marcaId(attr(d.sldId, 'id')), '');
    ids.forEach((id, i) => { if (marcaId(id).test(pres)) return; const yo = `<p14:sldId id="${id}"/>`, sig = ids.slice(i + 1).find(x => marcaId(x).test(pres)); if (i && marcaId(ids[i - 1]).test(pres)) pres = pres.replace(marcaId(ids[i - 1]), m => m + yo); else if (sig) pres = pres.replace(marcaId(sig), m => yo + m); });
  }
  const app = await p.texto('docProps/app.xml');
  const items = [...p.zip.entries.filter(e => !e.dir && !fuera.has(e.name)).map(entry => ({ name: entry.name, zip: p.zip, entry })), newEntry('ppt/presentation.xml', pres), newEntry('ppt/_rels/presentation.xml.rels', presRels), ...(app ? [newEntry('docProps/app.xml', app.replace(/<Slides>\d+<\/Slides>/, `<Slides>${orden.length}</Slides>`))] : []), ...extra];
  items.unshift(newEntry('[Content_Types].xml', sinSobrantes(ct, new Set(items.map(x => x.name)))));
  const cuenta = t => acc.filter(a => a.que === t).length;
  return { blob: new Blob([await buildZip(items)], { type: PPTX_TYPE }), diapositivas: orden.length, agregadas: cuenta('falta'), completadas: cuenta('pendiente'), conFotos: cuenta('fotos') };
}
// Foto que ya estaba en la PPT: conserva sus bytes y su recorte.
const previa = (p, f) => { const entry = p.porNombre.get(f.media); if (!entry) throw new Error('Falta una imagen dentro de la PPT cargada.'); return { nombre: f.nombre || 'de la PPT anterior', previa: !f.nombre, tal: true, recorte: f.recorte, src: { zip: p.zip, entry }, blob: () => readEntry(p.zip, entry) }; };
