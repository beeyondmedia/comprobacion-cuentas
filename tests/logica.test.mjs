import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerBase, indexar, esNumero, nombrePpt, medidasArte, medidasTexto, leerMedidas, comprimir, descomprimir, partir, zona } from '../js/base.js';
import { leerPlan, armarSitios, planValidador } from '../js/plan.js';
import { asignar, estadoSitio, gruposDeZip, gruposDeReporte, avance } from '../js/fotos.js';
import { acomodo } from '../js/ppt.js';
import { idCarpeta, leerCarpeta } from '../js/drive.js';
import { readXlsx } from '../js/xlsx.js';
import { buildZip, newEntry, openZip } from '../js/zip.js';

const H = ['ID', 'Owner device', 'Code', 'Name', 'Resolution', 'Formats', 'Description Device', 'State', 'City', 'Address', 'Latitude', 'Longitude', 'Price Base Spot'];
const filas = leerBase([[], H,
  ['10', 'Uno Devices', 'A', 'Avenida Sol 100', '800x400', 'jpg', '', 'Jalisco', 'GDL', 'Av. Sol 100, Centro', '20.1', '-103.1', '99.5'],
  ['11', 'Via Verde Devices', 'VV1', '867', '510x1550', 'jpg', 'Se requieren dos medidas Tipo A 510x1550 y Tipo B 510x1300 \nTamaño en metros: Tipo A 1.92 x 7.68 m', 'Mexico City', 'X', 'Blvd. Luna 57', '19.3', '-99.2', '80'],
  ['12', 'Via Verde Devices', 'X', 'VV 656 Col Tipo B Circulando Sur-Norte', '510x1550', 'jpg', '', 'Mexico City', 'X', 'Anillo Perif. , Pinos', '19.3860659', '-99.1903135', '80'],
  ['13', 'Otro Devices', 'Y', 'VV Col 656', '320x960', 'jpg', '', 'Mexico City', 'X', 'Blvd. s/n', '19.38618', '-99.19026', '80'],
  ['14', 'Metro Devices', 'Z', 'L3 - ZAPATA - PANEL', '1536x576', 'jpg', '', 'Mexico City', 'X', 'Metro', '19.37', '-99.16', '80']]);
const base = indexar(filas);

test('la base no conserva precios', () => assert.ok(!JSON.stringify(filas).includes('99.5')));
test('nombre numérico → dirección; los demás conservan su nombre', () => {
  for (const n of ['867', 'VV 656', 'VV Col 656', 'VV 656 Col Tipo B Circulando Sur-Norte']) assert.ok(esNumero(n), n);
  for (const n of ['Insurgentes 363', 'VV_0008_PÓRTICO SAN PEDRO', 'L3 - ZAPATA', '133B_Puente', 'CEDROS']) assert.ok(!esNumero(n), n);
  assert.equal(nombrePpt('867', 'Blvd. Luna 57'), 'Blvd. Luna 57'); assert.equal(nombrePpt('867', ''), '867');
});
test('medidas según el comentario de la base', () => {
  const t = (a, b) => medidasTexto(medidasArte(a, b));
  assert.equal(t('510x1550', base.porId.get('11').nota), '510x1550 (Tipo A) / 510x1300 (Tipo B)');
  assert.equal(t('3120x1248', 'Medida Total a entregar en Pixeles: 3,120 x 1,248 px'), '3120x1248');
  assert.equal(t('2048x1792', 'Total: 2048 x 1792\nCara 1 y 3: 384x1792    Cara 2 y 4:  640x1792'), '2048x1792');
  assert.equal(t('2560x1728', '640x1728 por cara'), '2560x1728');
  assert.equal(t('168x424', 'LATERALES (BASE x ALTURA): 168x424 px\nCOPETE 1 (BASE x ALTURA): 256x128 px'), '168x424 (LATERALES) / 256x128 (COPETE 1)');
  assert.equal(t('768x384', 'Especificaciones técnicas: 768 x 384 px // 4,60 x 2,30 mts'), '768x384');
  assert.deepEqual(leerMedidas('510x1550 (Tipo A) / 510 x 1300'), [{ w: 510, h: 1550, et: 'Tipo A' }, { w: 510, h: 1300, et: '' }]);
});
const plan = leerPlan([[, 'No.', 'ESTADO', 'CIUDAD', 'MO', 'id', 'DIRECCIÓN', , 'SPECS PX', 'LATITUDE', 'LONGITUDE'], [, 'UBER EATS'],
  [, '1', 'Jalisco', 'GDL', 'Uno', '10', 'Avenida Sol 100', 'Calle…', '800 x 400'], [, '2', 'Mexico City', '', 'VV', '11', '867', '', '510x1550'], [],
  [, 'No', 'ESTADO', 'CIUDAD', 'MO', 'id', 'Name', , 'SPECS PX'], [, '1', 'Mexico City', '', 'Metro', , 'L3 - Zapata - Panel', '', '1536 x 576'], [, , , , , , , , , '352']]);
const sitios = armarSitios(plan, base);
test('plan con dos tablas, por ID y por nombre', () => {
  assert.deepEqual(sitios.map(s => [s.id, s.por, s.ppt]), [['10', 'id', 'Avenida Sol 100'], ['11', 'id', 'Blvd. Luna 57'], ['14', 'nombre', 'L3 - ZAPATA - PANEL']]);
});
test('dos soportes en el mismo punto: decide la medida', () => {
  const f = px => armarSitios(leerPlan([['ESTADO', 'UBICACIÓN', 'DIRECCIÓN', 'LATITUD', 'LONGITUD', 'SPECS PX'], ['VECI'], ['Mexico City', 'VV 656', 'Anillo', '19.3860659', '-99.1903135', px]]), base)[0];
  assert.equal(f('510 x 1550 / 510 x 1300').id, '12'); assert.equal(f('510x1550').ppt, 'Anillo Perif., Pinos'); assert.equal(f('320x960').id, '13'); assert.equal(f('999x999').id, '');
});
test('soporte repetido en el plan tiene su propia clave', () => assert.deepEqual(armarSitios([plan[0], plan[0]], base).map(s => s.k), ['b10', 'b10~2']));
const g = (key, nombre, estado, n = 1) => ({ key, nombre, estado, ruta: [], otros: 0, fotos: Array.from({ length: n }, (_, i) => ({ id: key + i, nombre: i + '.jpg' })) });
test('carpetas: exactas solas, parecidas por confirmar, varias al mismo sitio', () => {
  const G = [g('a', 'AVENIDA SOL 100', 'Jalisco', 2), g('b', 'Sol 100', 'Jalisco'), g('c', 'VV 867', 'CDMX'), g('d', 'Avenida Sol 100', 'Nuevo León')];
  const r = asignar(sitios, G, {});
  assert.equal(r.fotos.get('b10').length, 2); assert.equal(r.fotos.get('b11').length, 1);
  assert.deepEqual(r.pendientes.map(p => [p.g.key, p.clara]), [['b', true], ['d', false]]);
  const r2 = asignar(sitios, G, { b: 'b10', d: '-' });
  assert.equal(r2.fotos.get('b10').length, 3); assert.equal(r2.pendientes.length, 0); assert.equal(r2.ignorados.length, 1);
  assert.equal(zona('México'), zona('CDMX'));
});
test('estados', () => {
  assert.equal(estadoSitio(null, 0, 2), 'Sin foto'); assert.equal(estadoSitio(null, 4, 2), 'Por revisar');
  assert.equal(estadoSitio({ fotos: [1] }, 4, 2), 'Incompleta'); assert.equal(estadoSitio({ fotos: [1], marca: 'completa' }, 4, 2), 'Completa');
  assert.equal(estadoSitio({ fotos: [1, 2] }, 4, 2), 'Completa'); assert.equal(estadoSitio({ fotos: [1, 2], marca: 'regresar' }, 4, 2), 'Regresar');
  assert.equal(avance({ sitios: Array.from({ length: 200 }, (_, i) => ({ k: 'k' + i })), seleccion: Object.fromEntries(Array.from({ length: 199 }, (_, i) => ['k' + i, { fotos: [1, 2] }])) }).pct, 99);
});
test('acomodo 4:3, dentro del área y sin encimarse', () => {
  for (let n = 1; n <= 6; n++) { const b = acomodo(n); assert.equal(b.length, n);
    for (const [i, x] of b.entries()) { assert.ok(Math.abs(x.w / x.h - 4 / 3) < 1e-6 && x.x >= 3.7 && x.x + x.w <= 9.6 && x.y >= 0.1 && x.y + x.h <= 5.53, `n=${n}`);
      for (const y of b.slice(i + 1)) assert.ok(x.x + x.w <= y.x + 1e-6 || y.x + y.w <= x.x + 1e-6 || x.y + x.h <= y.y + 1e-6 || y.y + y.h <= x.y + 1e-6, `n=${n}`); } }
});
test('ZIP por carpetas y ZIP con reporte', async () => {
  const z = await openZip(await buildZip(['Uber/Jalisco/Avenida Sol 100/A1.jpg', 'Uber/Jalisco/Avenida Sol 100/A2.JPG', 'Uber/Jalisco/Avenida Sol 100/v.mp4', '__MACOSX/Uber/._A1.jpg'].map(n => newEntry(n, 'x'))));
  const c = gruposDeZip(z); assert.equal(c.length, 1); assert.deepEqual([c[0].nombre, c[0].estado, c[0].fotos.length, c[0].otros], ['Avenida Sol 100', 'Jalisco', 2, 1]);
  const r = gruposDeReporte(z, [['Proveedor', 'Dirección', 'FotoCódigos', 'Estatus'], ['Uno', 'Avenida Sol 100', 'A1, A9', 'leds dañados']]);
  assert.deepEqual([r.grupos[0].fotos.length, r.faltan, r.sinReferencia, r.grupos[0].comentarios], [1, ['A9'], 1, ['leds dañados']]);
});
test('Drive: recorre niveles, pagina y agrupa por carpeta', async () => {
  const D = 'application/vnd.google-apps.folder', arbol = { raizraizraiz: [['e1', 'CDMX', D], ['e2', 'Jalisco', D]], e1: [['u1', 'Palmas 1', D]], e2: [['u2', 'Sol 100', D]], u1: [['f1', '1.jpg', 'image/jpeg'], ['f2', '2.heic', 'image/heic']], u2: [['f3', '3.png', 'image/png'], ['t', 'nota', 'text/plain']] };
  const real = globalThis.fetch; let n = 0;
  globalThis.fetch = async u => { const url = new URL(u); if (!url.searchParams.get('q')) return Response.json({ id: 'raizraizraiz', name: 'Uber', mimeType: D });
    if (++n === 1) return new Response('{}', { status: 503 });
    const ids = [...url.searchParams.get('q').matchAll(/'(\w+)' in/g)].map(m => m[1]), all = ids.flatMap(p => (arbol[p] || []).map(([id, name, mimeType]) => ({ id, name, mimeType, parents: [p] }))), k = +url.searchParams.get('pageToken') || 0;
    return Response.json({ files: all.slice(k, k + 1), nextPageToken: k + 1 < all.length ? String(k + 1) : undefined }); };
  try { const r = await leerCarpeta('raizraizraiz', 't'); assert.deepEqual(r.grupos.map(g => [g.nombre, g.estado, g.fotos.length, g.otros]).sort(), [['Palmas 1', 'CDMX', 1, 1], ['Sol 100', 'Jalisco', 1, 0]]); }
  finally { globalThis.fetch = real; }
  assert.equal(idCarpeta('https://drive.google.com/drive/u/0/folders/1AbC-def_GHIjkl?usp=sharing'), '1AbC-def_GHIjkl'); assert.equal(idCarpeta('hola'), '');
});
test('Excel: textos compartidos, en línea, entidades y celdas salteadas', async () => {
  const f = await buildZip([newEntry('xl/workbook.xml', '<workbook><sheets><sheet name="A &amp; B" sheetId="1" r:id="r1"/></sheets></workbook>'), newEntry('xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="r1" Target="worksheets/s.xml"/></Relationships>'),
    newEntry('xl/sharedStrings.xml', '<sst><si><t>uno</t></si><si><r><t>d</t></r><r><t xml:space="preserve">os &lt;</t></r></si></sst>'), newEntry('xl/worksheets/s.xml', '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" s="2"/><c r="AA1" t="s"><v>1</v></c></row><row r="2"/><row r="3"><c r="B3" t="inlineStr"><is><t>x</t></is></c><c r="C3"><v>5</v></c></row></sheetData></worksheet>')]);
  const h = await readXlsx(f), r = await h[0].rows(); assert.equal(h[0].name, 'A & B'); assert.equal(r[0][0], 'uno'); assert.equal(r[0][26], 'dos <'); assert.equal(r[1].length, 0); assert.deepEqual([r[2][1], r[2][2]], ['x', '5']);
});
test('base comprimida en partes', async () => { const p = partir(await comprimir(filas), 50); assert.ok(p.length > 1); assert.deepEqual(await descomprimir(p), JSON.parse(JSON.stringify(filas))); });
test('plan para el validador', () => { const v = planValidador('X', sitios); assert.deepEqual(v.reqs.map(q => q.nombre).sort(), ['1536×576 px', '510×1300 px', '510×1550 px', '800×400 px']); });

test('PPT ya hecha: reconoce ubicaciones y decide sin repetir fotos', async () => {
  const { reconocer, decidir } = await import('../js/pptbase.js');
  const S = [{ k: 'b1', ppt: 'Eje 5 Sur #920', nombre: 'Eje 5 Sur #920', dir: 'Calle Uno 1' }, { k: 'b2', ppt: 'Calle Dos 2', nombre: '867', dir: 'Calle Dos 2' }, { k: 'b3', ppt: 'Igual', nombre: 'Igual', dir: '' }, { k: 'b4', ppt: 'Igual', nombre: 'Igual', dir: '' }];
  const d = (path, textos, fotos = [], x = {}) => ({ path, textos, fotos: fotos.map(nombre => ({ nombre })), otras: 0, ...x });
  const p = { diaps: [d('a', ['TESTIGOS']), d('b', ['TESTIGOS', 'EJE 5 SUR # 920'], ['1.jpg']), d('c', ['2. Calle Dos 2'], []), d('e', ['Igual'], ['x']), d('f', ['Otra cosa'], ['y'])] };
  const r = reconocer(p, S);
  assert.deepEqual([...r.de].map(([k, l]) => [k, l.map(x => x.path)]), [['b1', ['b']], ['b2', ['c']], ['b3', []], ['b4', []]]);
  assert.deepEqual(r.dudas.map(x => x.d.path), ['e', 'f']); assert.equal(r.dudas[0].sug.length, 2);
  assert.deepEqual(reconocer(p, S, { e: 'b4', f: '-' }).dudas, []);
  const e = (...n) => n.map(n => ({ id: n, n })), D = r.de.get('b1');
  assert.equal(decidir([], e('1.jpg')).tipo, 'falta'); assert.equal(decidir(r.de.get('b2'), e('1.jpg')).modo, 'reemplazar'); assert.equal(decidir(r.de.get('b2'), []).modo, 'nada');
  assert.equal(decidir(D, e('1.jpg')).tipo, 'igual'); assert.deepEqual(decidir(D, e('1.jpg', '2.jpg')).nuevas, e('2.jpg')); assert.equal(decidir(D, e('2.jpg')).modo, 'reemplazar');
  assert.equal(decidir([d('z', [], [''])], e('2.jpg')).modo, 'nada'); assert.equal(decidir([d('z', [], [''])], e('2.jpg'), 'agregar').modo, 'agregar');
});

test('fechas del plan, estatus y datos que se pueden guardar en Firestore', async () => {
  const { fechasDe, fechasTxt } = await import('../js/ui.js'), { estadoSitio, ESTATUS } = await import('../js/fotos.js'), { sitio } = await import('../js/plan.js');
  assert.deepEqual(fechasDe('14/12/26 - 28/02/27'), { ini: '2026-12-14', fin: '2027-02-28' }); assert.deepEqual(fechasDe('diciembre'), { ini: '', fin: '' });
  assert.equal(fechasTxt({ ini: '2026-12-14', fin: '2026-12-31' }), '14 al 31 de diciembre'); assert.equal(fechasTxt({}), '');
  const e = (sel, n) => ESTATUS[estadoSitio(sel, n, 2)], f = [{ id: 1 }, { id: 2 }];
  assert.deepEqual([e(null, 0), e(null, 3), e({ fotos: f }, 3), e({ fotos: f, marca: 'revision' }, 3), e({ marca: 'completa' }, 0), e({ fotos: f, marca: 'regresar' }, 3), e({ marca: 'nohay' }, 0)], ['Pendiente', 'En revisión', 'Comprobado', 'En revisión', 'Comprobado', 'Con observaciones', 'Con observaciones']);
  const v = Object.fromEntries(['id', 'nom', 'dir', 'edo', 'cd', 'prov', 'px', 'fmt', 'lat', 'lng', 'per'].map(x => [x, '']));
  for (const s of [sitio(v, null), sitio(v, { d: { id: '1', nom: 'A', px: '10x20' }, por: 'manual' })]) assert.ok(!Object.values(s).includes(undefined), JSON.stringify(s));
});

test('index.html tiene las huellas al día (npm run huellas)', async () => {
  const { conVersion } = await import('../huellas.mjs'), fs = await import('node:fs');
  assert.equal(fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), conVersion());
});

test('Drive: lee todas las carpetas aunque no venga "parents", y con subcarpetas', async () => {
  const { leerCarpeta } = await import('../js/drive.js'), { asignar } = await import('../js/fotos.js');
  const D = 'application/vnd.google-apps.folder', A = { raiz: [] }, n = 43;
  for (let e = 0; e < 5; e++) { A.raiz.push(['e' + e, ['CDMX', 'Jalisco', 'Puebla', 'Sonora', 'Nuevo León'][e], D]); A['e' + e] = []; }
  for (let i = 0; i < n; i++) { A['e' + i % 5].push(['u' + i, 'SITIO UNICO ' + (100 + i), D]); if (i % 10) A['u' + i] = [['f' + i, 'a.jpg']]; else { A['u' + i] = [['s' + i, 'Noche', D]]; A['s' + i] = [['f' + i, 'a.jpg']]; } }
  const antes = globalThis.fetch;
  globalThis.fetch = async u => { u = new URL(u); const q = u.searchParams.get('q'); if (!q) return Response.json({ id: 'raiz', name: 'Uber', mimeType: D });
    const L = [...q.matchAll(/'(\w+)' in/g)].flatMap(m => A[m[1]] || []), p = +(u.searchParams.get('pageToken') || 0);
    return Response.json({ files: L.slice(p, p + 4).map(([id, name, mimeType = 'image/jpeg']) => ({ id, name, mimeType })), ...(p + 4 < L.length ? { nextPageToken: String(p + 4) } : {}) }); };
  try {
    const r = await leerCarpeta('raiz', 't'); assert.equal(r.grupos.length, n); assert.equal(r.fotos, n);
    const sitios = Array.from({ length: n }, (_, i) => ({ k: 'k' + i, nombre: 'SITIO UNICO ' + (100 + i), ppt: 'SITIO UNICO ' + (100 + i), dir: '', edo: '' })), a = asignar(sitios, r.grupos);
    assert.equal(a.pendientes.length, 0); assert.ok([...a.fotos.values()].every(f => f.length === 1));
  } finally { globalThis.fetch = antes; }
});

test('acomodo de 1 a 15 fotos: completas, dentro del área y sin encimarse', async () => {
  const { acomodoFotos, MAX_POR_DIAP } = await import('../js/ppt.js'); assert.equal(MAX_POR_DIAP, 15);
  const mezclas = [[4 / 3], [3 / 4], [9 / 16], [16 / 9], [1], [3 / 4, 4 / 3], [9 / 16, 3, 1]];
  for (const mz of mezclas) for (let n = 1; n <= 15; n++) { const P = Array.from({ length: n }, (_, i) => mz[i % mz.length]), L = acomodoFotos(P).cajas; assert.equal(L.length, n);
    L.forEach((a, i) => { assert.ok(a.x >= 3.779 && a.x + a.w <= 9.541 && a.y >= 0.129 && a.y + a.h <= 5.496, `${mz} ${n}/${i}`); assert.ok(Math.abs(a.w / a.h - P[i]) < 1e-6);
      L.slice(i + 1).forEach(b => assert.ok(a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6, `encima ${mz} ${n}`)); }); }
  assert.equal(acomodoFotos([3 / 4, 3 / 4], 4).espacios.length, 4); assert.equal(acomodoFotos([], 2).espacios.length, 2);
});

test('fotos sueltas: se separan por el nombre del archivo', async () => {
  const { asignar } = await import('../js/fotos.js');
  const S = [['a', 'Reforma 222', '', 'CDMX', '1001'], ['b', 'Reforma 22', '', 'CDMX', '1002'], ['c', '867', 'Blvd. Luna 57', 'CDMX', '1003'], ['d', 'Plaza Sol', '', 'Jalisco', '1004'], ['e', 'Plaza Sol', '', 'Sonora', '1005'], ['f', 'L3 - ZAPATA - PANEL', '', 'CDMX', '1006'], ['g', 'Blvd. Frontera 2430 (R)', '', 'Baja California', '1832138']]
    .map(([k, nombre, dir, edo, id]) => ({ k, nombre, ppt: dir || nombre, planNom: nombre, dir, edo, id }));
  const G = (ruta, fotos, key = 'd:' + ruta.join('/')) => ({ key, nombre: ruta.at(-1) || 'Raíz', ruta, estado: '', otros: 0, fotos: fotos.map(n => ({ id: key + n, nombre: n })) });
  const ver = (g, eq) => { const a = asignar(S, g, eq); return { n: Object.fromEntries(S.map(s => [s.k, a.fotos.get(s.k).length])), p: a.pendientes.map(x => `${x.g.nombre}:${x.g.fotos.length}`), a }; };
  let r = ver([G([], ['Reforma 222.jpg', 'REFORMA 222_01.jpg', 'Reforma 222 (2).JPG', 'reforma_222 noche 3.jpg', 'Reforma 22 1.jpg', 'Reforma 22-2.jpeg', 'VV 867_1.jpg', '867 (2).png', 'Copia de 3. L3 - Zapata - Panel_02.jpg', 'Jalisco - Plaza Sol 1.jpg', 'Sonora_Plaza Sol_2.jpg', '1832138_1.jpg', 'Reforma 222_20261214_103000.jpg', 'Plaza Sol 5.jpg', 'IMG_2034.jpg', 'WhatsApp Image 2026-12-14 at 10.30.00 AM.jpeg', '20261214_103000.jpg', 'Frontera 2430 (1).jpg', 'Frontera 2430 (2).jpg', 'Juarez 45.jpg', 'Juarez 62.jpg'])]);
  assert.deepEqual(r.n, { a: 5, b: 2, c: 2, d: 1, e: 1, f: 1, g: 1 }); assert.deepEqual(r.p.sort(), ['Frontera 2430:2', 'Juarez 45:1', 'Juarez 62:1', 'Plaza Sol:1', 'Fotos sin nombre de sitio:3'].sort());
  const fr = r.a.pendientes.find(x => x.g.nombre === 'Frontera 2430'); assert.equal(fr.sug[0].s.k, 'g');
  assert.equal(ver([G([], ['Frontera 2430 (1).jpg'])], { [fr.g.key]: 'g' }).n.g, 1);   // la confirmación se recuerda
  const sinN = r.a.pendientes.find(x => x.g.nombre === 'Fotos sin nombre de sitio').g.key, r2 = ver([G([], ['Reforma 222_1.jpg', 'IMG_2034.jpg'])], { [sinN]: '-' });
  assert.deepEqual([r2.n.a, r2.p.length, r2.a.ignorados[0].fotos.length], [1, 0, 1]);   // ignorar las que no tienen nombre no toca a las demás
  r = ver([G(['Jalisco'], ['Plaza Sol 1.jpg', 'Plaza Sol 2.jpg']), G(['Sonora'], ['Plaza Sol.jpg'])]); assert.deepEqual([r.n.d, r.n.e, r.p.length], [2, 1, 0]);
  r = ver([G(['CDMX', 'Reforma 222'], ['Reforma 22_1.jpg', 'IMG_1.jpg']), G(['CDMX', 'Zapata'], ['IMG_1.jpg', 'foto 2.jpg']), G(['Entrega 1'], ['Reforma 22_1.jpg', 'Reforma 222_1.jpg'])]);
  assert.deepEqual([r.n.a, r.n.b, r.p], [3, 1, ['Zapata:2']]);   // la carpeta de un sitio manda sobre el nombre del archivo
});

test('fotos agregadas a mano cuentan para el estatus', async () => {
  const { estadoSitio, numFotos } = await import('../js/fotos.js'), f = [{ id: 1 }];
  assert.equal(numFotos({ fotos: f, extra: 3 }), 4); assert.equal(numFotos(null), 0);
  assert.deepEqual([{ fotos: f }, { fotos: f, extra: 1 }, { extra: 2 }, { extra: 1 }, { extra: 0 }, { extra: 5, marca: 'regresar' }].map(s => estadoSitio(s, 0, 2)), ['Incompleta', 'Completa', 'Completa', 'Incompleta', 'Sin foto', 'Regresar']);
});

test('contar fotos de una PPT: ubicación por texto y estatus', async () => {
  const { relacionar, conConteo } = await import('../js/pptcuenta.js'), { estadoSitio } = await import('../js/fotos.js');
  const S = [['a', 'Reforma 222', 'CDMX', '1832138'], ['b', 'Reforma 22', 'CDMX', '2'], ['c', 'Plaza Sol Central', 'Jalisco', '3'], ['d', 'Plaza Sol Central', 'Sonora', '4']].map(([k, ppt, edo, id], i) => ({ k, n: i + 1, ppt, nombre: ppt, dir: '', edo, id }));
  const D = [['Reforma 222'], ['1. reforma 22'], ['Plaza Sol Central', 'Jalisco'], ['Plaza Sol Central'], ['ID 1832138'], ['Entrega Reforma 222 diciembre'], ['Reforma 222', 'Reforma 22'], ['Otra cosa']].map((textos, i) => ({ i: i + 1, textos, sitio: '', fotos: 2 }));
  const r = relacionar(D, S), n = k => r.de.get(k).map(d => d.i);
  assert.deepEqual([n('a'), n('b'), n('c'), n('d')], [[1, 5, 6], [2], [3], []]); assert.deepEqual(r.dudas.map(x => [x.d.i, x.elegida, x.varios]), [[4, '', false], [6, 'a', false], [7, '', true], [8, '', false]]);
  const r2 = relacionar(D, S, { 4: 'd', 6: '' }); assert.deepEqual([r2.de.get('d').length, r2.de.get('a').map(d => d.i)], [1, [1, 5]]);
  const f = [{ id: 1 }, { id: 2 }], e = (sel, n, t) => { const v = conConteo(sel, n, 3, t, 'x', 'hoy'); return [v.fotos.length + v.extra, estadoSitio(v, 0, 3)]; };
  assert.deepEqual([e(null, 3), e({ fotos: f, extra: 5 }, 4), e({ fotos: f }, 1), e(null, 1), e(null, 1, true), e({ marca: 'nohay' }, 3), e({ marca: 'regresar' }, 3), e(null, 0, true)],
    [[3, 'Completa'], [4, 'Completa'], [2, 'Incompleta'], [1, 'Incompleta'], [1, 'Completa'], [3, 'Completa'], [3, 'Regresar'], [0, 'Sin foto']]);
});
