# Comprobación por cuenta · Beeyond

App web para los testigos fotográficos de cada cuenta (empieza con Uber): cruza el plan con la base de soportes, toma las fotos de Google Drive o de un ZIP, permite elegirlas y genera la presentación. Incluye el validador de artes con las medidas de la base.

- **Página:** GitHub Pages. **Datos y acceso:** Firebase, plan gratuito (Spark). No hay servidor propio.
- **Demostración:** agrega `?demo` al final del link. Usa datos inventados y todo se queda en tu navegador. Si `js/config.js` está vacío, la app siempre abre así.
- **Nunca subas a este repositorio** la base, los planes ni las fotos: si es público, cualquiera los vería. `.gitignore` ya bloquea Excel, PPT y ZIP.

## Uso

1. **Base de soportes:** sube *Devices Full Data* (Excel). La comparten todas las cuentas; se reemplaza cuando haya una versión nueva. No se guardan precios ni alcances.
2. **Control › Nueva campaña:** nombre, periodo, fechas y plan. Si dejas las fechas vacías se toman del plan. Cada renglón se enlaza con la base por **ID**; si no trae, por **nombre** idéntico y, si no, por **coordenadas y medida**. Lo que no es claro queda "Sin enlazar" para escribir su ID. Sin plan, se agregan las ubicaciones desde la base.
3. **Fotos** (en carpetas por ubicación, o sueltas con el nombre del sitio en el archivo: `Reforma 222_1.jpg`)**:** pega el link de la carpeta de Drive (`Campaña / Estado / Ubicación / fotos`) o sube un ZIP. El ZIP puede traer esas mismas carpetas, o ser el de Media Nitro con su reporte (columnas *Dirección* y *FotoCódigos*). Las carpetas con nombre distinto al plan se confirman una vez.
4. **Elegir:** clic en la foto; el número es el orden en la PPT. En *Editar campaña* se define cuántas fotos se piden.
5. **Entrega:** PPT, Google Slides o ZIP de fotos renombradas. La calidad puede ser **Ligera** (fotos reducidas a 1600 px) o **Normal** (resolución original).

### Usar una PPT ya hecha

En *Entrega* se puede cargar una presentación `.pptx` (de la app, de PowerPoint o descargada de Google Slides; panorámica 16:9). La app reconoce cada ubicación por su nombre o dirección y entrega **una copia** actualizada:

- agrega las ubicaciones que faltan, en el orden del plan;
- completa las que no tienen fotos;
- en las que ya tienen, agrega solo las fotos nuevas. Si las fotos no las puso la app, no puede saber si son las mismas: las deja igual hasta que elijas *Agregar* o *Cambiar*.

Al completar una diapositiva se rearma con el diseño estándar; si tenía textos agregados a mano, esos no pasan. Las demás diapositivas no se tocan.

**Nombre en la PPT:** el *Name* de la base. Si es solo un número (Vía Verde: `867`, `VV 656 Col Tipo B…`), va la dirección. Se puede corregir a mano por ubicación.

**Medidas de arte:** columna *Resolution* más lo que diga *Description Device*. Si el comentario da una medida total, se usa esa; si pide varias (Tipo A / Tipo B, laterales y copetes), cada una es un arte. Se pueden corregir en *Editar ubicaciones*.

## Menú

- **Control:** *Avance* (porcentaje por campaña, media owner, estado y espacio), *Control* (una fila por ubicación, con palomita, comentario y exportación a Excel) y *Campañas* (editar, duplicar, eliminar, archivar y cambiar sus ubicaciones). Eliminar es solo para administradores.
- **Comprobación:** elegir fotos, PPT y entrega.
- **Validador de artes:** se elige una campaña o se sube un plan en Excel; no hace falta crear la campaña.

| Estatus | Significa |
|---|---|
| Pendiente | No hay fotos en su carpeta |
| En revisión | Hay fotos y faltan por elegir |
| Comprobado | Elegidas las que se piden, o marcado a mano |
| Con observaciones | Marcado "Regresar" o "No hay" |

El número de *Fotos* se puede editar: son las elegidas en la app más las que se agregaron por fuera, y cuenta para el estatus.

*Contar fotos de una PPT* lee una presentación hecha a mano, cuenta las fotos de cada ubicación y, al guardar, actualiza el número y el estatus.

La columna *PPT* dice Sí cuando las fotos actuales de la ubicación ya salieron en una PPT; si cambian después, vuelve a No.

## Instalación (una sola vez)

Hazla con una cuenta **@beeyondmedia.com**.

1. **Firebase:** en <https://console.firebase.google.com> crea un proyecto (sin Analytics). Agrega una **app web** y copia los valores de `firebaseConfig` en `js/config.js`.
2. **Authentication › Método de acceso › Google › Habilitar.** En *Configuración › Dominios autorizados* agrega el dominio de tu página (`TU-USUARIO.github.io`).
3. **API de Drive:** en <https://console.cloud.google.com> elige el mismo proyecto › *APIs y servicios › Biblioteca* › **Google Drive API** › Habilitar. En *Google Auth Platform › Público* elige **Interno** si aparece (solo cuentas de la empresa, sin revisión de Google). Si solo permite *Externo*, déjalo en **Prueba** y agrega los correos del equipo como usuarios de prueba; Google mostrará un aviso de "app no verificada".
4. **Firestore Database › Crear** (modo producción). En **Reglas**, pega `firestore.rules` y publica.
5. **GitHub › Settings › Pages:** *Deploy from a branch*, `main`, `/ (root)`.
6. Entra a la página **antes que nadie**: la primera persona del dominio queda como administradora. La cuenta Uber se crea sola; da de alta al equipo y sube la base.

Permisos de Drive que pide: leer archivos (para ver las fotos) y crear archivos propios (para *Crear en Google Slides*). La app nunca modifica ni borra las fotos.

## Límites

- Google Slides convierte presentaciones de hasta 100 MB: usa calidad *Ligera*.
- Fotos JPG, PNG y WEBP. Las HEIC y los videos se cuentan, pero no se pueden usar.
- La conexión con Drive dura cerca de una hora; después se presiona *Sincronizar*.
- Las fotos elegidas quedan guardadas, pero las imágenes no: para generar la entrega hay que volver a conectar Drive o cargar el ZIP.

## Desarrollo

Sin compilación. `npm test` corre las pruebas (Node 22). Antes de publicar un cambio, corre `npm run huellas`. Local: `python3 -m http.server 8000`.

| Archivo | Qué hace |
|---|---|
| `js/base.js` · `js/plan.js` · `js/fotos.js` | Base y medidas · plan y enlace · relación de fotos y estados |
| `js/drive.js` · `js/ppt.js` · `js/xlsx.js` · `js/zip.js` | Drive y Slides · presentación · lectores |
| `js/pptbase.js` | Actualiza una PPT ya hecha |
| `js/main.js` · `js/control.js` · `js/ui.js` | Pantallas · Avance, Control y Campañas · piezas comunes |
| `js/pptcuenta.js` | Contar fotos de una PPT hecha a mano |
| `js/xlsxout.js` | Exportar a Excel |
| `js/backend-firebase.js` · `js/backend-demo.js` | Datos reales · demostración |
| `validador/` | Validador de artes; recibe las medidas de la app |
