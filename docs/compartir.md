# Compartir por enlace corto

`https://jch3d.vercel.app/<nombre>` abre el visor 3D con el montaje guardado y, al pegarlo en WhatsApp, muestra una tarjeta con el render, el título y la descripción (Open Graph).

## Piezas

| Archivo | Qué hace |
| --- | --- |
| `src/share.js` | `JCHShare.remote` (estado, guardar, obtener, listar, borrar, cambiarClave, slugify, urlDe) y `JCHShare.openShareUI()`. Endpoint y llave pública en **un solo lugar**; `window.JCH_RPC_URL` lo sobrescribe. |
| `src/share-ui.js` / `.css` | Diálogo autocontenido (`<dialog>`, estilos `.jsu-`): nombre del enlace, clave, miniatura 1200×630, opciones de la vista, Mis enlaces. |
| `api/_config.js` | Endpoint (sobrescribible con `process.env.JCH_RPC_URL`), llave pública, `rpc()`, validación del nombre. |
| `api/s.js` | `/:slug` → HTML del visor (sale de `src/viewer.html`) con metatags OG, `#presentationData` y `window.__JCH_SLUG`. 404 amable si no existe. |
| `api/og.js` | JPEG de la tarjeta (`/api/og?slug=…&v=<epoch>`, caché inmutable). Sin imagen → 302 a `/assets/og-default.jpg`. |
| `vercel.json` | Rewrite `/:slug` (patrón válido y no reservado) → `/api/s?slug=:slug`. Los archivos estáticos tienen prioridad; lo demás da 404 real. |

**Plantilla de la función.** `api/_page.js` lee `src/viewer.html` (el mismo archivo que se publica en `/presentacion/`) e inyecta metatags y datos en los marcadores `<!--JCH:HEAD-->` y `<!--JCH:DATA-->`. El archivo entra en el paquete de la función con `includeFiles` (y con un `path.join(__dirname, …)` estático que el rastreador de Vercel también detecta). Así la función no depende del orden entre el build estático y el empaquetado de funciones, que Vercel no garantiza.

## Clave de administrador

- La primera vez que se guarda un enlace se crea la clave (mínimo 6 caracteres, con confirmación).
- Se recuerda en el dispositivo (`localStorage` → `jch3d-share-key-v1`) salvo que se desmarque; "Olvidar clave" la borra.
- Si la clave guardada deja de funcionar, se olvida y se vuelve a pedir.

## Vista de cliente

Carga, en este orden: visor offline (GLB incluido) · `#presentationData` (enlace corto) · `#jch=` (enlaces anteriores) · `?salon=` · propuesta por defecto.
"Ir a…" usa `JCHVenues.views(layout)` si existe (coordenadas del modelo; se convierten con `localToWorld` de un grupo con `scale.z = -1`) y, si no, las vistas generales. "Ver mi mesa" añade un punto por mesa (a 3.2 m, a 1.6 m de alto, mirando a la tapa). En Espejos la vista abre dentro del salón con una tira deslizable de lugares y los modos Libre, Caminar (joysticks) y Recorrido. El **ambiente de luz** (once: Gala dorada —por defecto en Espejos—, Noche azul, Rosa, Esmeralda, Atardecer, Velas, Neón, Fiesta, Estudio —por defecto en Encanto—, Luz natural y Cálida) se elige en el diálogo de compartir y viaja en el enlace; los enlaces guardados sin ambiente usan Estudio. "Solicitar edición" abre WhatsApp al número `WHATSAPP_EDICION` de `src/viewer.js`.

## Desarrollo local

```
JCH_RPC_URL=/__mock/rpc npm run dev   # mock en memoria con las mismas operaciones y errores
node tests/share-links.cjs            # levanta su propio servidor con el mock y deja capturas en artifacts/share-links/
```

## Nombres, imagen y pruebas extra

- **Nombre (`slug`)**: `^[a-z0-9][a-z0-9-]{1,59}$` y no reservado. La lista de reservados es la misma en `c_reservados` (SQL), `api/_config.js`, `src/share.js` y la exclusión de `vercel.json`; `tests/share-extra.cjs` falla si divergen.
- **Imagen**: JPEG real en base64 (empieza con `/9j/`), ≤ 300 KB. El cliente y el simulador lo exigen; `api/og.js` sirve sólo JPEG (FF D8 FF) ≤ 320 KB y si no, redirige a la portada.
- **`supabase/migrations/20261130021906_jch3d_enlaces_endurecer_guardar.sql`**: lleva la misma validación al SQL (JPEG real, ≤ 300 KB) y evita que una petición inválida fije la clave. Aplicada en producción el 30 de noviembre de 2026, tras ensayarla en una transacción revertida.
- `node tests/share-extra.cjs`: contrato del simulador igual al SQL, inyección en la página del enlace, metatags, doble clic en Crear enlace.

`public/assets/og-default.jpg` (1200×630) se generó una sola vez con Playwright a partir de un HTML sencillo; es un archivo estático normal.
