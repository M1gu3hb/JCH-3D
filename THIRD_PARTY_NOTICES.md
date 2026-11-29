# Recursos de terceros

## Three.js r160

Motor incluido en public/assets/vendor/three.min.js. Fuente: https://github.com/mrdoob/three.js/tree/r160

Copyright 2010-2023 Three.js Authors. SPDX-License-Identifier: MIT.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Cargador GLB y decodificador meshopt

public/assets/vendor/GLTFLoader.min.js empaqueta, para el Three.js global del proyecto:

- **GLTFLoader** de Three.js r160 (examples/jsm/loaders/GLTFLoader.js). Copyright 2010-2023 Three.js Authors. SPDX-License-Identifier: MIT (mismo texto de licencia de arriba).
- **MeshoptDecoder** de meshoptimizer (https://github.com/zeux/meshoptimizer), incluido en Three.js r160 (examples/jsm/libs/meshopt_decoder.module.js). Copyright 2016-2023 Arseny Kapoulkine. SPDX-License-Identifier: MIT (mismo texto de licencia de arriba).

## Objetos 3D

Los modelos de public/assets/props (futbolito, hockey de aire, televisor retro, equipo de DJ, mesa de dulces, pastel y trono) se generaron con Meshy (https://www.meshy.ai) para este proyecto, y se redujeron y comprimieron con Blender y glTF-Transform. Su uso queda sujeto a los términos del plan de Meshy con el que se generaron.

## Modelo y texturas

La propuesta GLB original de Salón Encanto se recuperó del visor HTML proporcionado por Miguel Huerta Bautista y se conserva comprimida sin modificar su contenido. El Salón de los Espejos se modeló a partir del video y las fotos del propio salón; el mural de cerezos, la cascada, la madera y la celosía son recortes o trazos de ese material. El mural y la geometría anterior se conservaron del proyecto de Salón Encanto. No se otorga una licencia adicional sobre esos recursos.

## Pruebas

Playwright se usa únicamente en desarrollo y conserva su licencia Apache-2.0. No se distribuye dentro del visor ni del HTML offline.
