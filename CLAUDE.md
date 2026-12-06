# Alquileres La Pampa

Mapa provincial de alquileres de monoambientes, 1 y 2 dormitorios en La Pampa, pensado para jóvenes que buscan dónde vivir, con foco en estudiantes de la UNLPam. Junta avisos publicados por inmobiliarias (Instagram, páginas de Facebook y webs), portales y clasificados de diarios, más el registro habitacional de la UNLPam. La página es `alquileres.html`; se arma con `node datos/armar.js`. Mismo sistema e identidad visual que `../alquileres-santa-rosa` y `../alquileres-viedma`.

El mapa solo difunde lo que ya está publicado y enlaza a la fuente: no alquila, no cobra ni intermedia. Ese aviso está en la pestaña "Qué es este mapa" y no se saca.

## Fuentes

Solo fuentes públicas: inmobiliarias y corredores, sus webs y redes abiertas, portales, clasificados de diarios digitales y de papel, y Facebook Marketplace (desde el 5/12/2026). Nada de grupos de Facebook.

Se relevan las localidades de unos 5.000 habitantes o más: Santa Rosa, General Pico, Toay, General Acha, Eduardo Castex, 25 de Mayo, Intendente Alvear, Realicó, Victorica, Guatraché, Macachín, Ingeniero Luiggi, Catriló y Quemú Quemú. Lo que aparezca de otras localidades también entra.

- **Santa Rosa y Toay** no se relevan acá: armar.js lee los avisos disponibles y el registro de bajas de `../alquileres-santa-rosa/alquileres.html` (constantes `DATOS` y `ALQUILADOS`), deja afuera los de 3 dormitorios o más (los que no dicen cuántos tienen entran como "sin dato", igual que los propios) y copia las fotos a `fotos/`. Para actualizarlos, primero se actualiza y se arma ese repo.
- **Resto de la provincia**: cada vez se revisan todas las fuentes de cada inmobiliaria de `datos/inmobiliarias.json`, con las mismas reglas de Viedma:
  1. Posteos, historias y destacadas de Instagram, nuevos y ya cargados (pie editado con "ALQUILADO", "RESERVADO", comentarios donde contestan "ya se alquiló").
  2. Web propia, si tiene: `"web":"figura"` o, si no figura y `cruce` es `sí`, `"web":"no_figura"` (armar.js lo pasa a `retirado`).
  3. Página de Facebook de la inmobiliaria (no grupos ni Marketplace): `fuente` `Facebook`, `id` con prefijo `fb-`, `url` al posteo y `fecha` del posteo. Muchas inmobiliarias de localidades chicas publican solo ahí, a veces en placas sin dirección. Facebook solo se lee con sesión iniciada: usar el Chrome de Rodri.
  4. Portales: `fuente` con el nombre del portal, `id` con prefijo (`zp-`, `ml-`, `ap-`) y `url` al aviso.
  5. Clasificados de diarios: entran si se publicaron hasta 10 días antes del relevamiento y quedan 10 días más desde `ultima_vez`. Llevan `"clasificado":true`, `anunciante`, `fecha` y `ultima_vez`.
  6. Facebook Marketplace, con el Chrome de Rodri. Se abre `facebook.com/marketplace/category/propertyrentals?sortBy=creation_time_descend&latitude=<lat>&longitude=<lon>&radius=10&exact=false` con las coordenadas de `localidades.json` (no cambia la ubicación guardada de la cuenta). Entra como clasificado: `fuente` `Marketplace`, `id` `mp-<número>`, `anunciante` `Particular` (nunca el nombre de quien publica) y `contacto` `Mensaje por Marketplace`. Las publicaciones de alquiler no muestran la fecha; el HTML de `/marketplace/item/<id>/` trae `publish_time` solo en una de cada cuatro. Como la lista viene ordenada por fecha, las que tienen `publish_time` sirven de referencia: una publicación entra si está por encima de una referencia de los últimos 10 días, y lleva como `fecha` la de la referencia que le sigue, con el rango aclarado en `detalle`. Las que quedan entre una referencia nueva y una vieja no entran. Si la publicación es de una inmobiliaria, se busca su cuenta y el aviso se carga desde ahí; Marketplace muestra precios de relleno ("$450", "$1.111"), que no se copian. Los clasificados de Marketplace de Santa Rosa y Toay se cargan en este repo, no en el de Santa Rosa. Sin fotos: las URL de las imágenes no se pueden sacar del navegador.
- **Registro habitacional UNLPam**: planilla pública enlazada desde https://www.unlpam.edu.ar/beneficios-estudiantes/registro-habitacional. Se baja como CSV, se guarda en `datos/unlpam-AAAA-MM-DD.json` **sin teléfonos ni contactos** y se muestra como capa aparte (sin corte de fecha, porque la planilla no tiene fechas). `dorm` es 0 solo cuando el tipo dice monoambiente; el resto queda `null`. El id `unlpam-N` es el número de fila de la planilla: en cada descarga nueva hay que revisar las consultas `unlpam-*` de `geo-consultas.json` contra las filas nuevas, porque si la UNLPam agrega o borra filas, la ubicación queda pegada a otra propiedad.

En el mapa entran avisos publicados desde el 1 de septiembre de 2026 (constante `CORTE` de armar.js, que corta el armado si encuentra uno anterior sin `"excluir":true`). Solo entra una inmobiliaria a `inmobiliarias.json` si tiene al menos un alquiler de vivienda probado con una URL (`prueba`). Si un aviso aparece en varias fuentes, va una sola fila; si dos inmobiliarias publican la misma unidad, la segunda va en `DUPLICADOS` de armar.js. Sin web propia, un aviso con más de dos meses desde la publicación o desde `visto` lleva la etiqueta "Sospecha de alquilado".

## Dónde buscar inmobiliarias

Google Maps ("inmobiliaria <localidad> La Pampa") da la lista más completa, con la web de cada una. El padrón del Colegio de Martilleros (https://www.colegiomartilleros.com.ar/padron-martilleros-y-corredores-de-comercio/) trae nombre, dirección y teléfono por localidad, sin web ni redes. Instagram muestra sin sesión los últimos 12 posteos de cada perfil.

Revisadas el 5/12/2026 sin alquileres de vivienda publicados (volver a mirarlas en cada relevamiento, no tienen ficha):

- General Pico: Chico, Gaccio (solo un 3 dormitorios), Cañada, Notre, Rochetti, Bertino (web con datos de prueba), Langostura, Delvalle, Marco Inversiones. Sin web ni redes encontradas: Tomaselli, Habitat, Acosta, Tolosa, Llopard, Boga, Paulucci, Rimoldi, Fossati, Catini.
- Intendente Alvear: Chapaleufú (Instagram, solo ventas y locales), Inmocentro (Facebook sin actividad desde 2024), Dominici (Facebook activo, sin alquileres), Gina Pepa, Alvora.
- Macachín: Pedro Huerta (Facebook, último posteo de agosto), Servicios Profesionales (sin actividad desde 2025), Duilio Strauss.
- Realicó: Joaquín Fortuna (Facebook, campos y ventas; también tiene oficina en Castex y Macachín). El resto del padrón no tiene web ni redes.
- Victorica y Quemú Quemú: los matriculados del padrón no tienen web ni redes encontradas.
- Guatraché: SGA Estudio Inmobiliario (Instagram, ventas y remates). Stork, Kette y Botta, sin web ni redes.
- Catriló: Segura Rodríguez Inversiones (web, ventas y loteos), Rodrigo García (Instagram sin actividad desde enero de 2026).

Marketplace, el 5/12/2026: sin alquileres de vivienda de los últimos 10 días en Realicó, Intendente Alvear, Victorica, Macachín, Guatraché, Ingeniero Luiggi, Catriló, Quemú Quemú, Eduardo Castex y General Acha (lo que hay es alquiler por día, locales y pedidos de gente que busca).

## Datos

- `datos/avisos-AAAA-MM-DD.jsonl`: un aviso por línea, mismos campos que en Viedma; `localidad` es obligatoria y tiene que estar en `localidades.json`.
- `datos/inmobiliarias.json`: ficha de cada inmobiliaria con `localidad` además de los campos de Viedma.
- `datos/localidades.json`: punto de referencia (plaza o centro) y límites de cada localidad. `geocodificar.js` suma solo las que faltan y recorta los límites a unos 6 km del centro, porque OSM a veces devuelve todo el ejido; las plazas de Santa Rosa y General Pico están cargadas a mano.
- `datos/alquilados.csv`: registro de lo que salió del mapa. Lo mantiene armar.js; no se edita a mano.
- Direcciones nuevas: en `geo-consultas.json` cada consulta lleva `l` (localidad) y una de `a` (dirección), `x` (`[calle, esquina]` o `[calle, entre, y]` para mitad de cuadra) o `p` (barrio). En General Pico las calles numeradas se escriben solo con el número (`"7"`, `"104"`). Después, `node datos/geocodificar.js`. Correcciones a mano en `geo-correcciones.json`.
- Al cambiar de fecha de relevamiento, actualizar `FECHA`, `AVISOS` y `UNLPAM` en armar.js.
- No inventar datos: lo que no se lee en la fuente va como `null` o `[FALTA DATO]`.
