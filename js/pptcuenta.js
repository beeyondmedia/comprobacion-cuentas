// Cuenta las fotos de cada ubicación en una PPT hecha a mano, con cualquier diseño. Solo lee el archivo.
import { openZip, readEntry } from './zip.js';
import { limpio, zona } from './base.js';
import { parecido, esEstado, clave } from './fotos.js';
import { attr, unxml, rels, relsDe, ruta, caja, parrafos } from './pptbase.js';

/** → { nombre, diaps: [{ i, textos, sitio (si la hizo la app), fotos }] } */
export async function leerConteo(file) {
  let zip; try { zip = await openZip(file); } catch { throw new Error(`"${file.name}" no se pudo abrir. Debe ser una presentación .pptx.`); }
  const por = new Map(zip.entries.map(e => [e.name, e])), texto = async n => por.has(n) ? (await readEntry(zip, por.get(n))).text() : '';
  const pres = await texto('ppt/presentation.xml'); if (!pres) throw new Error(`"${file.name}" no es una presentación de PowerPoint (.pptx).`);
  const sz = (pres.match(/<p:sldSz\b[^>]*>/) || [''])[0], W = +attr(sz, 'cx') || 9144000, H = +attr(sz, 'cy') || 5143500, rp = rels(await texto('ppt/_rels/presentation.xml.rels')), diaps = [];
  for (const [id] of pres.matchAll(/<p:sldId\s[^>]*?(?:\/>|>[\s\S]*?<\/p:sldId>)/g)) {
    const r = rp.find(x => x.id === attr(id, 'r:id')); if (!r) continue;
    const path = ruta('ppt/presentation.xml', r.target), xml = (await texto(path)).replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/g, ''), rs = rels(await texto(relsDe(path)));
    const textos = [], imgs = [], escalas = [[1, 1]]; let sitio = '';
    for (const [b] of xml.matchAll(/<p:txBody>[\s\S]*?<\/p:txBody>|<a:txBody>[\s\S]*?<\/a:txBody>/g)) { const ps = parrafos(b), lin = b.split(/<a:br\b[^>]*>|<\/a:p>/).map(x => limpio([...x.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(y => unxml(y[1])).join(''))).filter(Boolean); if (ps.length) textos.push(...new Set([ps.join(' '), ...ps, ...lin])); }
    for (const [b] of xml.matchAll(/<p:grpSp>\s*<p:nvGrpSpPr>[\s\S]*?<\/p:grpSpPr>|<p:grpSp>|<\/p:grpSp>|<p:pic>[\s\S]*?<\/p:pic>|<p:sp>[\s\S]*?<\/p:sp>/g)) {
      const e = escalas.at(-1);
      if (b.startsWith('<p:grpSp')) { const x = b.match(/<a:ext\b[^>]*\scx=[^>]*>/), c = b.match(/<a:chExt\b[^>]*>/), f = n => x && c && +attr(c[0], n) ? +attr(x[0], n) / +attr(c[0], n) : 1; escalas.push([e[0] * f('cx'), e[1] * f('cy')]); continue; }
      if (b === '</p:grpSp>') { if (escalas.length > 1) escalas.pop(); continue; }
      sitio ||= unxml((b.match(/\sname="BT-UBICACION\|([^"]*)"/) || [])[1] || '');
      const blip = b.match(/<a:blip\b[^>]*>/); if (!blip) continue;
      const rel = rs.find(x => x.id === (attr(blip[0], 'r:embed') || attr(blip[0], 'r:link'))), g = caja(b), m = rel && !rel.ext && ruta(path, rel.target), z = m && por.get(m);
      imgs.push({ media: z ? `${z.crc}-${z.usize}` : rel?.target || '', enGrupo: escalas.length > 1, w: g ? g.w * e[0] / W : null, h: g ? g.h * e[1] / H : null, x: g ? g.x / W : 0 });
    }
    diaps.push({ i: diaps.length + 1, textos, sitio, imgs });
  }
  // Adornos: la misma imagen repetida en varias diapositivas (logotipo, fondo, panel) y las muy chicas (íconos).
  const usos = new Map(); for (const d of diaps) for (const m of new Set(d.imgs.map(x => x.media))) usos.set(m, (usos.get(m) || 0) + 1);
  const tope = Math.min(4, Math.max(2, Math.ceil(diaps.filter(d => d.imgs.length).length * 0.3)));
  for (const d of diaps) {
    const L = d.imgs.filter(x => usos.get(x.media) < tope && (x.w == null || x.w * x.h >= 0.008));
    const fondo = x => x.w != null && !x.enGrupo && (x.w * x.h > 0.85 || (x.h > 0.95 && x.w < 0.45 && x.x < 0.02) || (d.sitio && x.x + x.w / 2 < 0.38));
    const F = L.filter(x => !fondo(x)); d.fotos = d.sitio ? F.length : F.length || L.length; d.soloFondo = !F.length; delete d.imgs;
  }
  return { nombre: file.name, diaps };
}

/** Relaciona cada diapositiva con su ubicación por los textos que trae. manual: { nº de diapositiva: clave, o '' para no contarla }.
 *  → { de: Map(k → [diapositiva]), dudas: [{ d, sug: [sitio], elegida }] } */
export function relacionar(diaps, sitios, manual = {}) {
  const de = new Map(sitios.map(s => [s.k, []])), dudas = [], idx = new Map(); let previa = null;
  const nombres = s => new Set([s.ppt, s.nombre, s.planNom, s.dir].map(clave).filter(Boolean));
  for (const s of sitios) for (const t of new Set([...nombres(s), ...(String(s.id || '').length >= 5 ? [clave(s.id)] : [])])) idx.set(t, [...(idx.get(t) || []), s]);
  const largos = sitios.map(s => ({ s, n: [...nombres(s)].filter(x => x.length >= 8) }));
  for (const d of diaps) {
    const edos = d.textos.filter(esEstado).map(zona), ok = s => !edos.length || !s.edo || edos.includes(zona(s.edo));
    let c = null, varios = false; const antes = previa;
    if (de.has(d.sitio)) c = [sitios.find(s => s.k === d.sitio)];
    else for (const t of d.textos) {
      const l = (idx.get(clave(t)) || idx.get(clave(t.replace(/^\d+\s*[.)-]\s*/, ''))) || idx.get(clave(t.replace(/^(?:ubicaci[oó]n|sitio|direcci[oó]n|site|id|nombre)\s*:?\s*/i, ''))) || []).filter(ok); if (!l.length) continue;
      const x = c?.filter(s => l.includes(s)); if (!c) c = l; else if (x.length) c = x; else { varios = true; c = [...new Set([...c, ...l])]; }
    }
    const m = manual[d.i];
    if (m && de.has(m)) { de.get(m).push(d); previa = sitios.find(s => s.k === m); if (c?.length === 1 && !varios) continue; }
    else if (c?.length === 1 && !varios) { de.get(c[0].k).push(d); previa = c[0]; continue; }
    if (!d.fotos) continue;
    let sug = c || [], clara = false;
    if (!sug.length) {
      // El nombre va dentro de un texto más largo ("Testigos Reforma 222, CDMX"), o se escribió parecido.
      const T = d.textos.map(clave), dentro = largos.filter(({ s }) => ok(s)).map(({ s, n }) => ({ s, l: Math.max(0, ...n.filter(x => T.some(t => { const i = t.indexOf(x); return i >= 0 && !(/\d$/.test(x) && /\d/.test(t[i + x.length] || '')) && !(/^\d/.test(x) && /\d/.test(t[i - 1] || '')); })).map(x => x.length)) })).filter(x => x.l).sort((a, b) => b.l - a.l);
      if (dentro.length) { sug = dentro.filter(x => x.l === dentro[0].l).map(x => x.s); clara = sug.length === 1; }
      else {
        const p = sitios.filter(ok).map(s => ({ s, p: Math.max(0, ...d.textos.map(t => Math.max(parecido(t, s.ppt), parecido(t, s.nombre), parecido(t, s.dir) * 0.9))) })).filter(x => x.p >= 0.4).sort((a, b) => b.p - a.p).slice(0, 4);
        sug = p.map(x => x.s); clara = !!p[0] && p[0].p >= 0.6 && p[0].p - (p[1]?.p || 0) >= 0.12;
      }
    }
    if (!sug.length && d.soloFondo) continue;   // portada o separador
    const elegida = m && de.has(m) ? m : m === '' ? '' : clara ? sug[0].k : '';
    if (elegida && !m) de.get(elegida).push(d);
    dudas.push({ d, varios, sug, elegida, previa: !sug.length && antes ? antes : null });
    if (elegida) previa = sitios.find(s => s.k === elegida);
  }
  return { de, dudas };
}

/** Selección de una ubicación después de contar n fotos en la PPT. todas: dar por comprobada con cualquier cantidad. */
export function conConteo(sel, n, meta, todas, por, en) {
  const el = sel?.fotos?.length || 0, total = Math.max(n, el);
  let marca = ['nohay', 'revision'].includes(sel?.marca) && n ? '' : sel?.marca || ''; if (!marca && todas && total && total < meta) marca = 'completa';
  return { fotos: sel?.fotos || [], extra: total - el, marca, com: sel?.com || '', por, en, enF: sel?.enF || sel?.en || en };
}
