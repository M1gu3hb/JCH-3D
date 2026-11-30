# Salón de los Espejos

Levantamiento del 29 de noviembre de 2026 a partir del recorrido en video del salón vacío (`salón completo.mp4`, 102 s, 1080p) y de las fotos del sitio [M1gu3hb/jardines-club-hipico](https://github.com/M1gu3hb/jardines-club-hipico). Sustituye a la reconstrucción anterior, que era una aproximación hecha solo con fotos y no coincidía con el salón.

## Cómo se midió

1. **Reconstrucción por fotogrametría.** Se extrajeron 611 fotogramas (6 por segundo) y se resolvió la posición de la cámara y una nube de 42 600 puntos con COLMAP. Se registraron 598 fotogramas.
2. **Vertical.** Se obtuvo de los puntos de fuga de las aristas verticales (columnas, marcos de ventanas). Ajustar un plano al piso no sirve en este salón porque tiene varios niveles.
3. **Escala.** Se midió el periodo de la retícula de loseta en la ortofoto del piso: 1 unidad de la reconstrucción = **2.716 m**, con loseta de **33.3 cm**. Se comprobó con la mesa redonda de 1.5 m, las sillas Tiffany y la altura de la cámara (1.5 m).
4. **Planta y alturas.** Cada muro, escalón, columna y nivel se obtuvo ajustando líneas y planos a la nube de puntos y proyectando píxeles del video sobre el modelo.
5. **Comprobación.** El modelo se dibuja desde las mismas posiciones de cámara del video y se compara lado a lado con el fotograma real.

## Lo que salió del levantamiento

- La planta **no es un rectángulo**: es un polígono con los extremos sesgados unos 60°, de unos 29 × 39 m en sus extremos.
- La **entrada está en el extremo sur**, a nivel de alfombra, con una rampa desde la puerta (55 cm más abajo) y una rampa blanca que sube a la loseta.
- **Niveles** (m sobre la alfombra): alfombra 0 · pista de madera 0.03 · loseta y zona roja 0.42 · plataformas y escenario 0.54 · mezanine 2.62.
- **Techos**: nicho de espejos 2.40 · plataformas 3.10 · salón 3.78 con pendiente hacia el mezanine · mezanine 5.00.
- La zona roja está al nivel de la loseta, con rampa roja desde la alfombra del fondo.
- La escalera al mezanine corre a lo largo del muro (z 12.8 → 16.9). El mezanine tiene solo 2 a 2.5 m de fondo.
- Cinco columnas de espejo sobre el borde de la loseta, cada una con una pantalla alta que mira hacia las mesas de la loseta, y cinco en el nicho bajo el mezanine.
- El escenario es una tarima blanca de 4.55 m de frente con celosía de líneas negras y **tres medallones con el emblema del salón**; termina en una esquina (z 15.1) desde donde sigue liso el frente de la plataforma norte.
- **Hueco de la mesa principal**: en la plataforma norte, entre la columna de la esquina del escenario (z 15.0) y la siguiente columna blanca. En el video mide ~4.15 m entre ejes; a petición del salón la columna se dibuja en **z 19.7** (hueco de ~4.6 m). Las otras columnas de esa plataforma siguen en z 23.1 y 27.0. La bocina grande cuelga de la columna de z 23.1, mirando al salón; la otra sigue en la columna sur del escenario.
- **Cortinas vino en tres tramos** sobre un riel al frente de las plataformas, cada tramo con dos paños que se recogen junto a sus columnas: izquierda del escenario (de la columna sur del escenario, por la esquina, a la primera columna blanca de la plataforma de la entrada), boca del escenario, y hueco de la mesa principal (35 cm detrás del canto de la plataforma). Recogidas nunca dejan un paño a media boca.
- El muro de la entrada es blanco, con espejitos cuadrados salpicados y una jardinera corrida con plantas al pie.
- El muro del fondo del mezanine es turquesa.

Las constantes están en `src/venue-espejos.js` (`Y`, `P`, `POLY`, `COLS_Z`). El sistema de coordenadas del modelo es **x: ventanales → espejos**, **z: entrada → barra**.

## Qué representa el modelo

Pisos por nivel (alfombra, madera, loseta de 33.3 cm, zona roja), frentes de plataforma, escenario con frente de celosía y tres medallones, escalones y barandales de madera, ventanales con manguetería y visillos amarrados (sin paisaje detrás: por las ventanas se ve el fondo de la escena), muro sur de cristal con la puerta, muro de espejitos con jardinera, mural de cerezos, escalera, mezanine con pretil, remate de tronco y muro turquesa, nicho de espejos con banca y columnas, muro de piedra con postes, biombos rojos de celosía de hojas, barra con estantes, botellas, cubierta y barriles, fondo iluminado del túnel, columnas de espejo con pantallas, columnas blancas, bocinas, estructura de luces, cortinas vino del escenario y techos inclinados.

Opciones del salón (pestaña **Salón**): cada tramo de cortinas vino (**a la izquierda del escenario**, **del escenario** y **de la mesa principal**) **recogido o extendido** por separado, visillos de los ventanales **amarrados, sueltos o sin visillos**, y mezanine **normal o transparente** para ver el nicho.

## Datos para caminar y para el recorrido

`JCHVenues.walk(layout)`, `tour(layout)` e `inside(layout, x, y, z)` (en Salón Encanto devuelven `null`, `[]` y `true`) los usa la vista del cliente:

- **walk**: altura de ojos (1.62 m), punto de partida recién cruzada la puerta, `height(x, z, y)` (el piso más alto que no supere los pies + 60 cm: niveles, rampas, escalones, la escalera peldaño a peldaño y el mezanine) y `blocked(x, z, y, r)` (muros, columnas, barra, biombos, jardinera, barandales, costado y bajo de la escalera, pretil del mezanine, muro de espejos del nicho y las cortinas extendidas). Plataformas y loseta se suben; bajo el mezanine se camina a nivel de loseta.
- **tour**: 12 paradas por dentro (entrada, dulces, cabina de fotos, pista, escenario, mesa principal, alfombra, barra, loseta, juegos, escalera y vista final) a ~2.3 m sobre el piso. Si hay objetos o mesa principal, mira a su posición real. Se **ajusta a lo colocado**: ninguna parada ni punto de un tramo cae dentro de la huella de una mesa (con sillas) u objeto, ni a menos de 1.3 m de un objeto alto (cabina de fotos, biombos, letras XV, bocinas…), y cada parada tiene vista despejada hacia lo que mira (sin objeto alto a menos de 2.5 m). Una parada que cae mal se aparta; un tramo que cae mal recibe puntos intermedios (sin etiqueta ni pausa) que lo rodean.
- **inside**: dentro del contorno del salón (a más de 15 cm del muro) y bajo el plafón de ese sitio.

Cada parada y cada tramo recto entre paradas (cada 0.25 m) se comprobó dentro del salón y sin cruzar muros ni columnas.

## Aproximaciones que quedan

- Las posiciones de las columnas de espejo del nicho y del biombo rojo pequeño son aproximadas (el video las muestra poco).
- Los espejos reflejan un entorno capturado del propio salón, no un reflejo plano exacto.
- La textura de piedra es genérica.
- El muro turquesa del mezanine lleva en la realidad un mural en un tramo; el video no lo muestra con nitidez y se dejó liso.
- El video no recorre la cocina, los baños ni el túnel de acceso al bar; no están modelados.

Para afinar cualquier medida conviene un video nuevo que muestre esa zona de cerca y de frente.

## Distribución de ejemplo (XV años)

`public/assets/models/espejos-propuesta.json`: 13 mesas cuadradas de 1.20 m con 8 sillas (9 sobre la loseta, alternadas en dos filas para cubrirla, y 4 sobre la alfombra del fondo) y mesa principal de 3.60 m para 6 con silla alta al centro (110 lugares en total), centrada en el hueco junto al escenario, con la mesa plateada detrás y las letras XV iluminadas a su derecha (pasando la columna, pegadas a los ventanales para no tapar los escalones). Cabina y equipo de DJ en el escenario, cabina de fotos sobre la plataforma junto a la entrada, mesa de dulces y pastel a su pie, futbolito y hockey de aire en el nicho, periqueras en el mezanine y junto a la barra. No representa la capacidad máxima del salón.
