// Genera la PPT de testigos con el diseño de Beeyond (PptxGenJS, copia local en js/vendor).
// Panel coral: título, nombre de la ubicación y estado. A la derecha, 1 a 15 fotos por diapositiva;
// si hay más, la ubicación sigue en las diapositivas que hagan falta.
import { readEntry, openZip, buildZip, newEntry } from './zip.js';
import { estadoTexto } from './base.js';
import { mapa } from './plan.js';

const E = v => v / 914400;          // EMU -> pulgadas (medidas de la plantilla)
const FONT = 'Rubik';
export const MAX_POR_DIAP = 15;
export const safeName = v => String(v).replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/\s+/g, ' ').replace(/[ .]+$/, '').trim().slice(0, 150);

// Acomodo de las fotos (pulgadas). prop = ancho / alto de los espacios. 2 = escalonadas, como la entrega de Uber.
const AREA = { x: 3.78, y: 0.13, r: 9.54, b: 5.495 };
export function acomodo(n, prop = 4 / 3) {
  const W = AREA.r - AREA.x, H = AREA.b - AREA.y, cx = (AREA.x + AREA.r) / 2;
  if (n <= 0) return [];
  if (n === 1) { const w = Math.min(W, H * prop), h = w / prop; return [{ x: cx - w / 2, y: AREA.y + (H - h) / 2, w, h }]; }
  if (n === 2) {
    // Una arriba a la izquierda y otra abajo a la derecha, en lo que salgan más grandes: encimadas en altura o lado a lado.
    const h = Math.max(Math.min(2.565, W / prop), Math.min(H, (W - 0.14) / 2 / prop)), w = h * prop;
    return [{ x: AREA.x, y: AREA.y, w, h }, { x: AREA.r - w, y: AREA.b - h, w, h }];
  }
  // Las columnas que dejen las fotos más grandes; la última fila va centrada.
  const s = n > 6 ? 0.1 : 0.14; let m = { w: 0 };
  for (let c = 1; c <= n; c++) { const f = Math.ceil(n / c), w = Math.min((W - s * (c - 1)) / c, (H - s * (f - 1)) / f * prop); if (w > m.w + 1e-6) m = { w, c, f }; }
  const { w, c, f } = m, h = w / prop, y0 = AREA.y + (H - f * h - (f - 1) * s) / 2;
  return Array.from({ length: n }, (_, i) => { const r = Math.floor(i / c), k = Math.min(c, n - r * c); return { x: cx - (k * w + (k - 1) * s) / 2 + (i % c) * (w + s), y: y0 + r * (h + s), w, h }; });
}
const cabe = (b, p) => { const w = Math.min(b.w, b.h * p), h = w / p; return { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h }; };
/** Fotos completas, sin recortar: props = ancho / alto de cada foto; n = espacios (si faltan fotos, sobran al final).
 *  Elige la forma de los espacios con la que las fotos salen más grandes. → { prop, cajas, espacios } */
export function acomodoFotos(props, n = props.length) {
  let m;
  for (const prop of new Set([...props, ...(props.length ? [] : [4 / 3]), ...(new Set(props).size > 1 ? [1] : [])])) {
    const espacios = acomodo(n, prop), cajas = props.map((p, i) => cabe(espacios[i], p)), a = cajas.reduce((t, b) => t + b.w * b.h, 0);
    if (!m || a > m.a * 1.001) m = { prop, cajas, espacios, a };
  }
  return m;
}
let loading;
function loadLib() {
  if (window.PptxGenJS) return Promise.resolve();
  return loading ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = new URL('./vendor/pptxgen.bundle.js', import.meta.url).href;
    s.onload = resolve;
    s.onerror = () => { loading = null; reject(new Error('No se pudo cargar el generador de PPT. Recarga la página e inténtalo de nuevo.')); };
    document.head.append(s);
  });
}

async function asset(name) {
  const blob = await (await fetch(new URL('../assets/ppt/' + name, import.meta.url))).blob();
  return new Promise(resolve => { const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(blob); });
}

// ---------------------------------------------------------------- fotos
// Nunca se recortan: cada foto sale completa, con su propia forma.
// "normal": va tal cual (mismos bytes) si no viene girada; si no, se endereza conservando su resolución (JPEG calidad 92).
// "ligera": se reduce a 1600 px en su lado mayor (1000 px si van más de 6 por diapositiva).
const MIME_EXT = { 'image/jpeg': 'jpeg', 'image/png': 'png' };
function sniff(h) {
  if (h[0] === 0xff && h[1] === 0xd8) return 'image/jpeg';
  if (h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47) return 'image/png';
  return '';
}
// Orientación EXIF de un JPEG (1 = normal).
function jpegOrientation(b) {
  let p = 2;
  while (p + 4 < b.length && b[p] === 0xff) {
    const marker = b[p + 1], len = (b[p + 2] << 8) | b[p + 3];
    if (marker === 0xe1 && b[p + 4] === 0x45 && b[p + 5] === 0x78 && b[p + 6] === 0x69 && b[p + 7] === 0x66) {
      const t = p + 10, le = b[t] === 0x49;
      const u16 = o => le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1];
      const u32 = o => le ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0 : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
      const ifd = t + u32(t + 4), n = u16(ifd);
      for (let k = 0; k < n; k++) { const e = ifd + 2 + k * 12; if (e + 10 > b.length) break; if (u16(e) === 0x0112) return u16(e + 8); }
      return 1;
    }
    if (marker === 0xda) break;
    p += 2 + len;
  }
  return 1;
}

// src: foto con blob() y, si viene de un ZIP, src: { zip, entry }. Devuelve { mime, prop, raw: {zip, entry} } o { mime, prop, blob }.
async function preparePhoto(src, quality = 'normal', maximo = 1600) {
  const blob = await src.blob();
  const head = new Uint8Array(await blob.slice(0, 131072).arrayBuffer());
  const mime = sniff(head);
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  try {
    const orient = mime === 'image/jpeg' ? jpegOrientation(head) : 1;
    const rc = src.recorte || { l: 0, t: 0, r: 0, b: 0 };   // solo el que ya traía una foto de la PPT cargada
    const sw = Math.max(1, Math.round(bmp.width * (1 - rc.l - rc.r))), sh = Math.max(1, Math.round(bmp.height * (1 - rc.t - rc.b))), prop = sw / sh;
    if (quality === 'normal' && !src.recorte && mime && orient === 1) return src.src ? { mime, prop, raw: src.src } : { mime, prop, blob };
    const sx = Math.round(bmp.width * rc.l), sy = Math.round(bmp.height * rc.t);
    const k = quality === 'normal' ? 1 : Math.min(1, maximo / Math.max(sw, sh)), w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
    const out = await new Promise(res => canvas.toBlob(res, 'image/jpeg', quality === 'normal' ? 0.92 : 0.82));
    return { mime: 'image/jpeg', prop, blob: out };
  } finally { bmp.close?.(); }
}

// Imagen mínima (1×1) que ocupa el lugar de cada foto mientras PptxGenJS arma el archivo;
// al empaquetar se cambia por la foto real (así no se cargan todas las fotos en memoria).
const tinyCache = {};
function tiny(mime) {
  if (!tinyCache[mime]) { const c = document.createElement('canvas'); c.width = c.height = 1; tinyCache[mime] = c.toDataURL(mime); }
  return tinyCache[mime];
}


const ASSETS = ['panel.png', 'header.png', 'pin.png', 'logo.png'];
const letra = t => t.length > 150 ? 9 : t.length > 90 ? 10 : 12;
// Esquina en L de la marca: arriba-izquierda o arriba-derecha.
function escuadra(slide, x, y, t, g, color, derecha) {
  const o = { fill: { color }, line: { type: 'none' } };
  slide.addShape('rect', { x, y, w: t, h: g, ...o }); slide.addShape('rect', { x: derecha ? x + t - g : x, y: y + g, w: g, h: t - g, ...o });
}
function marco(slide, s, titulo, A, verMapa) {
  const blanco = { color: 'FFFFFF', fontFace: FONT, margin: 0, isTextBox: true };
  slide.background = { color: 'F6F6F6' };
  slide.addImage({ data: A['panel.png'], x: 0, y: 0, w: E(3334500), h: 5.625, flipV: true });
  slide.addImage({ data: A['header.png'], x: 0, y: E(300838), w: E(2999964), h: E(1176010) });
  escuadra(slide, 0.34, 0.58, 0.27, 0.095, 'F9655F', false);
  slide.addShape('rtTriangle', { x: 2.85, y: 1.22, w: 0.48, h: 0.48, flipH: true, fill: { color: 'F6F6F6' }, line: { type: 'none' } });
  escuadra(slide, 9.77, 0, 0.23, 0.08, '2D3D4C', true);
  slide.addText(titulo, { ...blanco, x: 0.62, y: E(420000), w: 2.58, h: E(930000), fontSize: titulo.length > 45 ? 13 : 16, align: 'center', valign: 'middle' });
  const url = mapa(s), link = url ? { url, tooltip: 'Abrir en Google Maps' } : null;
  slide.addImage({ data: A['pin.png'], x: E(248351), y: 2.67, w: E(246065), h: E(246065), ...(link ? { hyperlink: link } : {}) });
  slide.addText(s.ppt, { ...blanco, x: E(566928), y: 2.0, w: 2.86, h: 1.61, fontSize: letra(s.ppt), align: 'left', valign: 'middle', objectName: 'BT-UBICACION|' + s.k });
  if (verMapa && link) slide.addText([{ text: 'Ver en Google Maps', options: { hyperlink: link, color: 'FFFFFF', underline: { style: 'sng', color: 'FFFFFF' } } }], { ...blanco, x: E(566928), y: 3.7, w: 2.6, h: 0.25, fontSize: 10, objectName: 'BT-MAPS' });
  slide.addText(estadoTexto(s.edo).toUpperCase(), { ...blanco, x: 0.24, y: 4.95, w: 2.9, h: 0.3, fontSize: 12, align: 'left', valign: 'middle', objectName: 'BT-ESTADO' });
  slide.addImage({ data: A['logo.png'], x: 9.8 - E(557601) / 2, y: 5.12 - E(124358) / 2, w: E(557601), h: E(124358), rotate: 270 });
}
function pendiente(slide) {
  slide.addText([{ text: 'PENDIENTE', options: { bold: true, fontSize: 11, color: '7A7A7A', breakLine: true } }, { text: 'Sin registro fotográfico', options: { fontSize: 9, color: '33414E' } }],
    { shape: 'rect', x: 0.27, y: 4.1, w: 2.92, h: 0.62, objectName: 'BT-ESTATUS', fill: { color: 'FFFFFF' }, line: { color: '7A7A7A', width: 1.5 }, align: 'left', valign: 'middle', fontFace: FONT, margin: 6 });
}

/** opts: { titulo, items: [{ s: sitio, fotos: [foto] }], porDiap, calidad, vacios, verMapa, onProgress }.
 *  vacios: completa los espacios sin foto con marcadores para insertarlas a mano y avisa "Pendiente". */
export async function crearPpt(opts) {
  await loadLib();
  const A = Object.fromEntries((await Promise.all(ASSETS.map(asset))).map((d, i) => [ASSETS[i], d]));
  const pptx = new window.PptxGenJS(); pptx.layout = 'LAYOUT_16x9'; pptx.title = opts.titulo; pptx.company = 'Beeyond Media';
  const n = Math.min(MAX_POR_DIAP, Math.max(1, opts.porDiap || 2)), slots = new Map(), photos = new Map();
  for (let n1 = 1; n1 <= Math.max(6, n); n1++) pptx.defineSlideMaster({ title: 'BT_FOTOS_' + n1, background: { color: 'F6F6F6' },
    objects: acomodo(n1).map((b, i) => ({ placeholder: { options: { name: `foto${n1}_${i + 1}`, type: 'body', ...b }, text: 'Foto ' + (i + 1) } })) });
  const cola = opts.items.flatMap(it => it.fotos.map((f, i) => ({ f, s: it.s, max: Math.min(n, it.fotos.length - Math.floor(i / n) * n) > 6 ? 1000 : 1600 }))), listas = new Map(); let sig = 0, hechas = 0;
  // Prepara hasta 4 fotos por adelantado (con Drive, la descarga es lo que más tarda).
  const preparar = i => { if (i < cola.length && !listas.has(i)) { const p = preparePhoto(cola[i].f, cola[i].f.tal ? 'normal' : opts.calidad, cola[i].max); p.catch(() => {}); listas.set(i, p); } return listas.get(i); };
  let num = 0; const porItem = [];   // diapositivas de cada ubicación
  for (const { s, fotos, offset = 0 } of opts.items) {
    const mias = []; porItem.push(mias);
    for (let a = 0; a < Math.max(1, fotos.length); a += n) {
      const parte = fotos.slice(a, a + n), piden = Math.min(n, Math.max(parte.length, (opts.porSitio || n) - offset - a, fotos.length ? 0 : 1)), hueco = opts.vacios && parte.length < piden;   // espacios vacíos: solo hasta las fotos que se piden
      const slide = hueco ? pptx.addSlide({ masterName: 'BT_FOTOS_' + piden }) : pptx.addSlide(); mias.push(++num);
      marco(slide, s, opts.titulo, A, opts.verMapa);
      const listo = [];
      for (const f of parte) {
        const j = sig++; for (let q = j; q < j + 4; q++) preparar(q);
        try { listo.push(await preparar(j)); } catch (e) { throw new Error(`No pude leer la foto ${f.nombre} de ${s.ppt}: ${e.message}`); }
        listas.delete(j); opts.onProgress?.(++hechas, cola.length);
      }
      const { cajas, espacios } = acomodoFotos(listo.map(p => p.prop), hueco ? piden : parte.length || 1);
      if (hueco) slots.set(num, { n: piden, espacios, from: parte.length, base: safeName(`${s.n}. ${s.ppt}`), offset: offset + a });
      if (!fotos.length) pendiente(slide);
      for (const [i, prep] of listo.entries()) {
        const k = 'BT' + (photos.size + 1); photos.set(k, { ...prep, code: parte[i].previa ? '' : parte[i].nombre });
        slide.addImage({ data: tiny(prep.mime), ...cajas[i], altText: k });
      }
    }
  }
  if (!num) throw new Error('No hay ubicaciones para la presentación.');
  const blob = await finishDeck(await pptx.write({ outputType: 'arraybuffer' }), slots, photos);
  return { blob: new Blob([blob], { type: PPTX_TYPE }), diapositivas: num, porItem };
}
export const PPTX_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

// ZIP con las fotos elegidas, renombradas "N. Ubicación_01.jpg" en una carpeta por estado (bytes originales).
export async function zipRenombrado(items, onProgress) {
  const out = []; let k = 0; const total = items.reduce((a, x) => a + x.fotos.length, 0);
  for (const { s, fotos } of items) for (const [i, f] of fotos.entries()) {
    const ext = (f.nombre.match(/\.(jpe?g|png|webp)$/i) || ['.jpg'])[0].toLowerCase();
    const name = `${safeName(estadoTexto(s.edo) || 'Sin estado')}/${safeName(`${s.n}. ${s.ppt}`)}_${String(i + 1).padStart(2, '0')}${ext}`;
    out.push(f.src ? { name, zip: f.src.zip, entry: f.src.entry } : newEntry(name, new Uint8Array(await (await f.blob()).arrayBuffer())));
    onProgress?.(++k, total);
  }
  if (!out.length) throw new Error('No hay fotos elegidas.');
  return buildZip(out);
}
export function descargar(blob, nombre) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
// Quita del índice del paquete las partes que no existen (PptxGenJS anuncia patrones de más).
export const sinSobrantes = (ct, hay) => ct.replace(/<Override\b[^>]*PartName="\/([^"]+)"[^>]*>/g, (m, p) => hay.has(p) ? m : '');
const xmlEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Termina el paquete: fotos reales en lugar de las imágenes mínimas, marcadores de imagen (tipo "pic")
// en los diseños y en los espacios sin foto, y sin entradas de carpeta (algunas nubes fallan al abrirlas).
async function finishDeck(buffer, slots, photos = new Map()) {
  const g = await openZip(new Blob([buffer]));
  const byName = new Map(g.entries.map(e => [e.name, e]));
  const text = async e => (await readEntry(g, e)).text();
  const layouts = new Map();   // archivo del diseño -> { n, idxs }
  for (const e of g.entries) {
    if (!/^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(e.name)) continue;
    const xml = await text(e), m = xml.match(/<p:cSld name="BT_FOTOS_(\d+)">/);
    if (m) layouts.set(e.name, { n: +m[1], xml, idxs: [...xml.matchAll(/<p:ph\s+idx="(\d+)"/g)].map(x => x[1]) });
  }
  const byN = new Map([...layouts.entries()].map(([path, l]) => [l.n, { ...l, file: path.split('/').pop() }]));
  // Primera pasada: qué archivo de medios corresponde a cada foto.
  const media = new Map(), slideXml = new Map(), changed = new Set();
  for (const e of g.entries) {
    const m = e.name.match(/^ppt\/slides\/slide(\d+)\.xml$/);
    if (!m) continue;
    let xml = await text(e);
    if (!xml.includes('descr="BT')) { slideXml.set(e.name, xml); continue; }
    const relsXml = await text(byName.get(`ppt/slides/_rels/slide${m[1]}.xml.rels`));
    const relTarget = new Map([...relsXml.matchAll(/<Relationship\b[^>]*>/g)].map(r => [(r[0].match(/Id="([^"]+)"/) || [])[1], (r[0].match(/Target="([^"]+)"/) || [])[1]]));
    xml = xml.replace(/<p:pic>[\s\S]*?<\/p:pic>/g, pic => {
      const k = (pic.match(/descr="(BT\d+)"/) || [])[1];
      if (!k || !photos.has(k)) return pic;
      const rid = (pic.match(/r:embed="([^"]+)"/) || [])[1];
      const target = relTarget.get(rid);
      if (target) media.set('ppt/media/' + target.split('/').pop(), photos.get(k));
      return pic.replace(/descr="BT\d+"/, `descr="${xmlEsc(photos.get(k).code ? 'Foto ' + photos.get(k).code : 'Foto')}"`);
    });
    slideXml.set(e.name, xml); changed.add(e.name);
  }
  const items = [];
  for (const e of g.entries) {
    if (e.dir) continue;
    if (media.has(e.name)) {
      const ph = media.get(e.name);
      const name = e.name.replace(/\.[a-z]+$/, '.' + MIME_EXT[ph.mime]);
      if (name !== e.name) throw new Error('Tipo de imagen inesperado en ' + e.name);
      if (ph.raw) items.push({ name, zip: ph.raw.zip, entry: ph.raw.entry });                // mismos bytes, sin recomprimir
      else items.push(newEntry(name, new Uint8Array(await ph.blob.arrayBuffer())));
      continue;
    }
    if (layouts.has(e.name)) {
      // Tipo "pic", fondo gris claro y texto centrado.
      const xml = layouts.get(e.name).xml.replace(/<p:ph\s+idx="(\d+)"\s+hasCustomPrompt="1"\s*\/>/g, '<p:ph type="pic" idx="$1" hasCustomPrompt="1"/>')
        .replace(/<a:noFill\/><a:ln><\/a:ln><\/p:spPr><p:txBody><a:bodyPr wrap="square" rtlCol="0">/g,
          '<a:solidFill><a:srgbClr val="E6E6E6"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="square" rtlCol="0" anchor="ctr">')
        .replace(/<a:lvl1pPr indent="0" marL="0">/g, '<a:lvl1pPr indent="0" marL="0" algn="ctr">');
      items.push(newEntry(e.name, xml));
      continue;
    }
    const m = e.name.match(/^ppt\/slides\/slide(\d+)\.xml$/);
    if (m) {
      let xml = slideXml.get(e.name);
      const slot = slots.get(+m[1]);
      if (slot) {
        const l = byN.get(slot.n);
        // Cada marcador lleva su posición (así sirve aunque la diapositiva pase a otra presentación)
        // y se llama como el archivo esperado: Nombre Crudos_01, _02… (continúa en la siguiente diapositiva).
        const ph = slot.espacios.map((b, k) => k < slot.from ? '' : `<p:sp><p:nvSpPr><p:cNvPr id="${900 + k}" name="${xmlEsc(slot.base + '_' + String(slot.offset + k + 1).padStart(2, '0'))}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="pic" idx="${l.idxs[k]}"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(b.x * 914400)}" y="${Math.round(b.y * 914400)}"/><a:ext cx="${Math.round(b.w * 914400)}" cy="${Math.round(b.h * 914400)}"/></a:xfrm></p:spPr></p:sp>`).join('');
        // Quita los cuadros de texto que PptxGenJS copia del diseño y pone los marcadores de imagen.
        xml = xml.replace(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*?<p:ph\b[\s\S]*?<\/p:sp>/g, '').replace('</p:spTree>', ph + '</p:spTree>');
      }
      if (slot || changed.has(e.name)) { items.push(newEntry(e.name, xml)); continue; }
    }
    if (e.name === '[Content_Types].xml') { items.push(newEntry(e.name, sinSobrantes(await text(e), new Set(byName.keys())))); continue; }
    items.push({ name: e.name, zip: g, entry: e });
  }
  items.sort((x, y) => (y.name === '[Content_Types].xml') - (x.name === '[Content_Types].xml'));
  return buildZip(items);
}

