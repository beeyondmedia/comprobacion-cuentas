// Datos inventados para la demostración: ningún soporte, dirección ni foto es real.
import { armarSitios } from './plan.js';
import { leerBase, indexar } from './base.js';
const H = ['ID', 'Owner device', 'Code', 'Name', 'Venue Type', 'Resolution', 'Formats', 'Spot Seconds', 'Description Device', 'State', 'City', 'Address', 'Latitude', 'Longitude'];
const R = [
  ['9001', 'Vallas Demo Devices', 'V1', 'AVENIDA EJEMPLO 32', 'Billboard', '1440x405', 'jpg, jpeg', '20', '', 'Mexico City', 'Benito Juárez', 'Av. Ejemplo 32, Col. Muestra, CDMX', '19.401', '-99.171'],
  ['9002', 'Via Verde Devices', 'V2', '867', 'Urban Panel', '510x1550', 'jpg', '20', 'Nota: Para cada columna se requieren dos medidas Tipo A 510x1550 y Tipo B 510x1300', 'Mexico City', 'Álvaro Obregón', 'Blvd. de la Demostración 57, Col. Prueba, CDMX', '19.341', '-99.203'],
  ['9003', 'Metro Demo Devices', 'V3', 'L0 - ESTACIÓN PRUEBA - PANEL', 'Subway Platform', '1536x576', 'jpg, png, mp4', '10', '', 'Mexico City', 'Cuauhtémoc', 'Estación Prueba, CDMX', '19.411', '-99.151'],
  ['9004', 'Norte Demo Devices', 'V4', 'Blvd. Frontera 2430 (R)', 'Spectacular', '600x400', 'jpg, jpeg, mp4', '10', '', 'Baja California', 'Tijuana', 'Blvd. Frontera 2430, Tijuana', '32.521', '-117.011'],
  ['9005', 'Occidente Demo Devices', 'V5', 'PLAZA MUESTRA (LANDMARK)', 'Mall', '2048x1792', 'jpg, png', '10', 'Total: 2048 x 1792\nCara 1 y 3: 384x1792    Cara 2 y 4:  640x1792', 'Jalisco', 'Zapopan', 'Av. Muestra 1500, Zapopan', '20.651', '-103.401'],
  ['9006', 'Regio Demo Devices', 'V6', 'CALZADA DE PRUEBA Y AV. MODELO', 'Billboard', '768x448', 'jpg, mp4', '10', '', 'Nuevo León', 'Monterrey', 'Calz. de Prueba 100, Monterrey', '25.661', '-100.331'],
];
export const baseDemo = () => leerBase([H, ...R]);
export function campanaDemo(filas) {
  const plan = R.map((r, i) => ({ no: String(i + 1), id: r[0], nom: r[3], dir: r[11], edo: r[9], cd: r[10], prov: r[1], px: r[5], fmt: r[6], lat: r[12], lng: r[13], per: '', seccion: '' }));
  return { cuenta: 'uber', nombre: 'Uber · Ejemplo', titulo: 'TESTIGOS DE CAMPAÑA UBER', periodo: 'Única', ini: '2026-12-14', fin: '2026-12-31', activo: true, porSitio: 2, porDiap: 2, carpeta: '', carpetaNombre: 'Fotos de ejemplo', sitios: armarSitios(plan, indexar(filas)), equivalencias: {}, seleccion: {}, conteo: {}, creado: new Date().toISOString() };
}
const ESC = [['CDMX', 'AVENIDA EJEMPLO 32', 6], ['CDMX', 'VV 867', 3], ['CDMX', 'L0 - Estacion Prueba - Videowall', 4], ['Baja California', 'Blvd. Frontera 2430 (R)', 5], ['Jalisco', 'Plaza Muestra', 2], ['CDMX', 'Glorieta sin plan 12', 1]];
function dibujar(titulo, i) {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const x = c.getContext('2d'), t = (i * 47 + titulo.length * 13) % 60;
  const g = x.createLinearGradient(0, 0, 0, 620); g.addColorStop(0, `hsl(${205 + t} 45% ${62 - i * 3}%)`); g.addColorStop(1, `hsl(${25 + t} 50% 86%)`); x.fillStyle = g; x.fillRect(0, 0, 1200, 900);
  for (let k = 0; k < 9; k++) { x.fillStyle = `hsl(${210 + t} 12% ${38 + (k * 7 + i * 5) % 22}%)`; const h = 180 + (k * 97 + i * 61) % 230; x.fillRect(k * 140 - 20 - i * 9, 640 - h, 128, h); }
  x.fillStyle = '#4a4d52'; x.fillRect(0, 640, 1200, 260); x.fillStyle = '#e8e3d6'; for (let k = 0; k < 7; k++) x.fillRect(k * 200 + i * 30 - 60, 765, 110, 12);
  const s = 1 - (i % 3) * 0.17, w = 640 * s, h = 300 * s, px = 280 + (i * 71) % 180, py = 170 + (i % 3) * 50;
  x.fillStyle = '#33363b'; x.fillRect(px + w / 2 - 16, py + h, 32, 640 - py - h); x.fillRect(px - 14, py - 14, w + 28, h + 28);
  x.fillStyle = '#12813f'; x.fillRect(px, py, w, h); x.fillStyle = '#fff'; x.font = `600 ${58 * s}px Rubik,Arial`; x.fillText('ARTE DE EJEMPLO', px + 34 * s, py + 130 * s, w - 68 * s); x.font = `${32 * s}px Rubik,Arial`; x.fillText('Foto ' + (i + 1), px + 34 * s, py + 200 * s);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
}
export const gruposDemo = () => ESC.map(([estado, nombre, n]) => ({ key: 'demo:' + nombre, nombre, estado, ruta: [estado, nombre], otros: 0, url: '',
  fotos: Array.from({ length: n }, (_, i) => { let p; return { id: `demo:${nombre}:${i}`, nombre: `${nombre} ${i + 1}.jpg`, blob: () => p ||= dibujar(nombre, i) }; }) }));
