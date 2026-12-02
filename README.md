# JCH 3D

Estudio de eventos de Jardines Club Hípico. Proyecto de **Miguel Huerta Bautista (@M1gu3hb)**.

Editor: https://jch3d.vercel.app/ · Propuesta: https://jch3d.vercel.app/presentacion/

## Diseñar y organizar

- Selector superior de **Salón Encanto / Salón de los Espejos**. Cada salón conserva su montaje, título, invitados, programa y presupuesto por separado.
- **Salón de los Espejos medido**: planta, niveles y alturas salen de un levantamiento por fotogrametría del video del salón (docs/salon-espejos.md). Incluye pista, loseta, plataformas, escenario, escalera, mezanine, nicho de espejos, zona roja, barra y techos inclinados. Las cortinas vino van en **tres tramos** (izquierda del escenario, escenario y mesa principal), cada uno recogido o extendido por separado; visillos y mezanine también tienen opciones en la pestaña Salón. La **mesa principal** va en el hueco de la plataforma norte, junto al escenario.
- Salón Encanto a escala: pista móvil de 7.30 × 5 m, escenario izquierdo de 20 × 3 m, rampa, acceso tipo trajinera y texturas de pasto sintético y mural.
- Cinco pestañas: **Mesas · Montaje · Objetos · Salón · Evento**. La interfaz funciona con ratón y con dedos, en computadora y tableta.
- Mesas redondas, rectangulares y cuadradas, y **mesa principal** con silla alta al centro. Tamaño, altura, giro y sillas Tiffany editables una a una o todas a la vez.
- **Montaje** por evento o por mesa: mantel (con o sin, color), camino de mesa (liso, seda, cuadros, rayas y más, con colores propios), centros de mesa (torre metálica, ramos, candelabro, esfera, árbol…) con flores recoloreables, vajilla, cubiertos, copas y servilletas. Hay paletas listas y se puede ocultar todo el montaje.
- **Objetos**: futbolito, hockey de aire, cabina de fotos retro, cabina y equipo de DJ, bocinas, mesa de dulces, mesa de pastel, trono, letras XV, periqueras, salas lounge, biombos y más. Se arrastran, giran, escalan y se colocan en la planta baja o en el mezanine.
- Numeración M1…MN según las mesas presentes. Los IDs internos se conservan para importaciones, deshacer y asignaciones; una mesa nueva nunca reutiliza el ID de una borrada, así los invitados de una mesa eliminada no reaparecen en la nueva.
- Sillas alrededor, en un lado, dos lados opuestos o con cantidades por lado. Arcos circulares. Posición y giro de cada silla mediante selector y diagrama.
- Arrastre de mesas, objetos y pista; planta, entrada, cotas y avisos de cruces con muros, columnas, escalones y otros muebles.
- Deshacer/rehacer, duplicar, PNG, JSON y lista CSV.
- Invitados por grupo, confirmaciones, asignación a lugares libres, exceso de capacidad, buscador, CSV y lista para imprimir/PDF.
- Programa y pendientes con hora, presupuesto con pagos, invitados esperados y notas de montaje.
- Mis eventos y respaldo completo para llevar distribución y organización a otro dispositivo.

## Presentaciones

**Compartir** guarda una instantánea del montaje y entrega un **enlace corto**: `https://jch3d.vercel.app/<nombre>`. El nombre lo eliges tú. Quien lo abre ve esa versión aunque después edites la distribución. Invitados, notas y presupuesto **no se incluyen**.

- **Clave de administrador.** La primera vez que compartes defines la clave; después se pide para crear, reemplazar o borrar enlaces. Se guarda cifrada (bcrypt) en la base y hay límite de intentos.
- **Vista previa en WhatsApp.** Cada enlace lleva una imagen de 1200 × 630 del render, con título y descripción (Open Graph).
- **Vista del cliente.** "Ir a…" lleva a la entrada, pista, escenario, mesa principal, dulces, cabina de fotos, juegos, bar, mezanine y a cada mesa; giro automático, recorrido, planta, recorrido a pie que sigue los niveles del piso, luces y sombras. En Espejos el piso y los espejos reflejan el propio salón. En Espejos la vista abre dentro del salón con una barra deslizable de lugares (Entrada, Pista, Escenario y DJ, Mesa principal, Mesas, Mesa de dulces, Cabina de fotos, Juegos, Bar, Mezanine, Aérea y Planta) y los modos **Libre** (moverte mirando alrededor), **Caminar** (joysticks en pantalla; sigue los niveles y no atraviesa muros ni columnas) y **Recorrido** (12 paradas por dentro que se ajustan a las mesas y objetos colocados: no pasan sobre ellos ni les tapan la vista). El botón **Ambiente** cambia la luz al momento: Gala dorada (por defecto en Espejos), Noche azul, Rosa, Esmeralda, Atardecer, Velas, Neón, Fiesta, Estudio (por defecto en Encanto), Luz natural y Cálida; Noche azul, Neón y Fiesta admiten «Luces en movimiento» (apagado en celulares y con movimiento reducido). El ambiente elegido al compartir viaja en el enlace.
- **Imagen de vista previa validada.** Debe ser un JPEG real de hasta unos 300 KB; si no lo es, el enlace usa la imagen general del salón. La base valida lo mismo y ya no permite que una petición inválida fije la clave (migración `20261130021906_jch3d_enlaces_endurecer_guardar`, aplicada).
- **Solicitar edición** abre WhatsApp con un mensaje listo hacia el número del salón.

Los enlaces viven en Supabase (esquema privado `jch3d`, una sola función pública `jch3d_rpc`); detalles en docs/compartir.md. Los enlaces anteriores con `#jch=…` siguen abriendo.

El visor web guarda recursos visitados mediante service worker para reabrirlos cuando estén en caché.

## Datos y compatibilidad

Eventos y organización se guardan **en este navegador/dispositivo**. Actualmente no hay sincronización multiusuario ni servidor de invitados. Descarga respaldos para conservarlos y transferirlos. Se mantiene la clave anterior salon-encanto-maqueta-v1.

Se importan JSON anteriores de Encanto3D. Si el archivo no contiene venue, se interpreta como Encanto. Los archivos nuevos incluyen venue (encanto o espejos), y opcionalmente `decor` (montaje), `props` (objetos), `venueOptions` (tres tramos de cortinas, visillos, mezanine). Los respaldos del evento llevan además `_jch.tableIdMark` (el ID de mesa más alto usado). Los montajes de Espejos hechos con el salón estimado anterior no se cargan en el salón medido, porque sus coordenadas ya no corresponden. Abrir un respaldo o evento cambia al salón correcto. La distribución mantiene version: 1; los campos nuevos de sillas son opcionales. El respaldo añade _jch con metadatos y organización. Las versiones anteriores recuperan la distribución compatible, pero no conocen los ajustes nuevos.

Espejos: https://jch3d.vercel.app/presentacion/?salon=espejos. Levantamiento y aproximaciones: docs/salon-espejos.md.

La propuesta original de Encanto tiene **23 mesas y 226 sillas**; la de Espejos, **14 mesas y 110 lugares** (13 mesas de 8 y la mesa principal de 6). El GLB y sus texturas se conservan íntegros en public/assets/models/encanto-propuesta.glb.gz. Extracción: gzip -dk public/assets/models/encanto-propuesta.glb.gz. El JSON editable está junto al modelo. **Abrir propuesta en el editor** carga ese montaje.

Las dimensiones principales provienen del encargo. Alturas, rampa, cubierta, acceso y posiciones arquitectónicas aproximan las fotografías; el modelo no sustituye un levantamiento.

## Desarrollo y pruebas

Requiere Node.js 22 o superior.

1. npm ci
2. npm run dev
3. Abre http://localhost:4173/

Se usa JavaScript y Three.js locales, sin CDN durante la ejecución. El build es un script de Node.

Verificación:

1. npm run check
2. npm run build
3. npx playwright install --with-deps chromium
4. npm test

Las pruebas levantan su servidor y verifican WebGL, controles, gestos, JSON anteriores, presentaciones compartidas, montaje, objetos y organización. `node tests/share-links.cjs` y `node tests/share-extra.cjs` prueban los enlaces cortos contra un servidor simulado (`npm test` corre ambos). La suite `modelo-datos` revisa el salón medido, la validación, el montaje y que el recorrido se ajuste a lo colocado. CHROMIUM_PATH permite usar otro Chromium instalado. Reportes y capturas: artifacts/. GitHub Actions ejecuta la misma secuencia en cada push y PR.

Vercel construye dist/ con npm run build; vercel.json configura cabeceras, caché y la ruta `/:nombre` de los enlaces cortos (funciones en api/). Rama de producción: main de M1gu3hb/JCH-3D.

## Estructura y expansión

| Ruta | Responsabilidad |
| --- | --- |
| src/venues.js | Registro de salones: medidas, niveles, obstáculos, vistas y opciones |
| src/venue-espejos.js | Salón de los Espejos medido: planta, niveles, geometría y puntos de interés |
| src/model.js | Validación, geometría compartida, Tiffany, números y GLB |
| src/decor.js | Montaje de mesa: mantel, caminos, centros, vajilla |
| src/props.js | Catálogo de objetos (procedurales y GLB) |
| src/editor.js | Selección, edición, movimientos, colisiones y persistencia |
| src/editor-ui.js | Eventos guardados, historial, metadatos y compartir |
| src/event-tools.js | Sillas y organización |
| src/share.js · src/share-ui.* | Enlaces cortos, clave y diálogo de compartir |
| src/viewer.* | Presentación, puntos de interés, luces y recorrido |
| api/ | Funciones de Vercel: página del enlace con Open Graph e imagen de vista previa |
| supabase/migrations/ | Esquema y función de los enlaces |
| scripts/ | Build y servidor; `plano-espejos.cjs <acomodo.json> <carpeta> [nombre]` genera el plano imprimible (SVG, PDF carta y PNG) del Salón de los Espejos |
| public/assets/ | Three.js, cargador GLB, modelos, objetos y texturas |
| docs/editor-original.html | Editor anterior íntegro de producción |
| docs/editor-legacy-v1.html | Versión inicial para pruebas |
| tests/ | Regresión y flujos con Playwright |

Para otro salón crea su archivo (como src/venue-espejos.js), regístralo en src/venues.js y extiende la validación y el selector. No se incluyen recintos aún sin modelar. Mantén la geometría compartida entre editor, GLB y presentación.

Three.js conserva su licencia MIT. Modelo y fotografías son los recursos proporcionados para este proyecto; los objetos 3D de public/assets/props se generaron con Meshy para este proyecto. Véase THIRD_PARTY_NOTICES.md.
