// Uso: node armar.js  (junta avisos propios + el mapa de Santa Rosa + el registro de la UNLPam y escribe ../alquileres.html)
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const FECHA = '2026-12-05';
const AVISOS = 'avisos-2026-12-05.jsonl';
const UNLPAM = 'unlpam-2026-12-05.json';
// Santa Rosa y Toay se relevan en su propio repo; acá se toma lo que ese mapa ya publicó
const SANTA_ROSA = path.join(DIR, '..', '..', 'alquileres-santa-rosa');
const DORMS = [0, 1, 2];
// Los avisos con fecha de publicación anterior no entran al mapa
const CORTE = '2026-09-01';

const leer = f => fs.readFileSync(path.join(DIR, f), 'utf8');
const consultas = JSON.parse(leer('geo-consultas.json'));
const cache = JSON.parse(leer('geo-cache.json'));
const localidades = JSON.parse(leer('localidades.json'));
const inmobiliarias = JSON.parse(leer('inmobiliarias.json'));
// Ubicaciones corregidas a mano: pisan lo que devolvió el geocodificador (null = sin ubicación)
const correcciones = JSON.parse(leer('geo-correcciones.json'));
const fotos = new Set(fs.readdirSync(path.join(DIR, '..', 'fotos')));
const diasHasta = f => Math.round((Date.parse(FECHA) - Date.parse(f)) / 86400000);
const fechaCorta = f => f.split('-').reverse().slice(0, 2).join('/');

// Avisos repetidos entre inmobiliarias o fuentes: el segundo se marca como duplicado del primero
const DUPLICADOS = {};

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function fechaDeCodigo(sc) {
  let n = 0n;
  for (const c of sc.slice(0, 11)) n = n * 64n + BigInt(B64.indexOf(c));
  return new Date(Number((n >> 23n) + 1314220021721n)).toISOString().slice(0, 10);
}

// Suma expensas, municipales, tasas e impuestos con monto; ignora montos alternativos (con cochera, rebajado desde, total)
function gastos(nota) {
  if (!nota) return { monto: 0, sinDato: false };
  let monto = 0;
  const re = /\$\s?([\d.]+)/g;
  let m;
  while ((m = re.exec(nota))) {
    const antes = nota.slice(Math.max(0, m.index - 30), m.index).toLowerCase();
    const despues = nota.slice(m.index, m.index + 25).toLowerCase();
    if (/(desde|con cochera|con muebles|total|estimado):?\s*$/.test(antes)) continue;
    if (/^\s*$/.test(antes)) continue;
    if (/cochera\)/.test(despues)) continue;
    monto += +m[1].replace(/\./g, '');
  }
  const nombraGastos = /expensa|municipal|tasa|impuest|servicios/i.test(nota.replace(/sin expensas/i, ''));
  return { monto, sinDato: nombraGastos && monto === 0 };
}

function distancia(a, b) {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

function localidad(nombre) {
  const l = localidades[nombre];
  if (!l) throw new Error(`La localidad ${nombre} no está en localidades.json: corré node geocodificar.js`);
  return l;
}

function ubicar(f) {
  const c = consultas[f.id];
  let g = c ? cache[JSON.stringify(c)] : null;
  if (f.id in correcciones) g = correcciones[f.id];
  else if (c && g === undefined) throw new Error(`Falta geocodificar ${f.id}: corré node geocodificar.js`);
  f.lat = g ? g.lat : null;
  f.lon = g ? g.lon : null;
  f.precision = g ? g.precision : null;
}

const sumarDias = (f, n) => new Date(Date.parse(f) + n * 86400000).toISOString().slice(0, 10);
// Clasificados: entran si se publicaron hasta 10 días antes del relevamiento en que se los vio
// y quedan 10 días más desde ese relevamiento (ultima_vez). Después salen como vencidos.
const DIAS_CLASIFICADO = 10;

const filas = [];
for (const l of leer(AVISOS).split('\n').filter(x => x.trim())) {
  const r = JSON.parse(l);
  if (r.excluir) continue;
  if (r.dorm != null && !DORMS.includes(r.dorm)) continue;
  if (!r.localidad) throw new Error(`Aviso sin localidad: ${l}`);
  localidad(r.localidad);
  if (r.clasificado) {
    if (!r.fecha || !r.ultima_vez || !r.anunciante) throw new Error(`Clasificado sin fecha, ultima_vez o anunciante: ${l}`);
    if (diasHasta(r.fecha) - diasHasta(r.ultima_vez) > DIAS_CLASIFICADO) throw new Error(`Clasificado publicado más de ${DIAS_CLASIFICADO} días antes de verse: ${l}`);
    r.vence = sumarDias(r.ultima_vez, DIAS_CLASIFICADO);
    if (FECHA > r.vence && r.estado === 'disponible') r.estado = 'vencido';
  }
  const ficha = r.clasificado ? { nombre: r.anunciante, web: null } : inmobiliarias[r.cuenta];
  if (!ficha) throw new Error(`La cuenta ${r.cuenta} no está en inmobiliarias.json`);
  if (!r.sc && !r.url) throw new Error(`Aviso sin código de Instagram ni url: ${l}`);
  if (r.web === 'no_figura' && r.estado === 'disponible') r.estado = 'retirado';
  const id = r.sc || r.id;
  if (!id) throw new Error(`Aviso sin id: ${l}`);
  const fecha = r.fecha || (r.fuente === 'Instagram' && r.sc ? fechaDeCodigo(r.sc) : null);
  // Sin web propia no hay dónde confirmar que siga disponible: dos meses sin que la inmobiliaria lo vuelva a mostrar
  // le ponen la etiqueta, pero sigue en el mapa
  if (fecha && fecha < CORTE) throw new Error(`Aviso publicado antes del ${CORTE}: sacalo o marcalo con "excluir": ${l}`);
  const ultimo = [fecha, r.visto].filter(Boolean).sort().pop();
  const sospecha = !r.clasificado && r.estado === 'disponible' && !ficha.web && ultimo && diasHasta(ultimo) > 60
    ? `la inmobiliaria lo mostró por última vez el ${fechaCorta(ultimo)}, hace más de dos meses, y no tiene web donde confirmar que siga disponible` : null;
  if (r.clasificado) r.cuenta = 'clasificados';
  const foto = fotos.has(`alq_${r.cuenta}_${id}.jpg`) ? `fotos/alq_${r.cuenta}_${id}.jpg` : null;
  const f = { ...r, id, fecha, sospecha, nombre: ficha.nombre, foto,
    link: r.url || (r.origen ? `https://www.instagram.com/${ficha.instagram}/` : `https://www.instagram.com/p/${r.sc}/`) };
  ubicar(f);
  const gs = gastos(f.precio_nota);
  f.gastos = gs.monto;
  f.gastosSinDato = gs.sinDato;
  f.total = f.precio ? f.precio + gs.monto : null;
  f.duplicadoDe = DUPLICADOS[f.id] || null;
  f.tipo = { depto: 'Depto', casa: 'Casa', duplex: 'Dúplex' }[f.tipo] || f.tipo;
  for (const k of ['sc', 'anunciante']) delete f[k];
  filas.push(f);
}

// Santa Rosa y Toay: los avisos disponibles y el registro de bajas que ya calculó ese repo, con su ubicación y sus fotos
const htmlSR = fs.readFileSync(path.join(SANTA_ROSA, 'alquileres.html'), 'utf8');
function constante(nombre) {
  const i = htmlSR.indexOf(`const ${nombre} = `);
  if (i < 0) throw new Error(`No encuentro ${nombre} en el mapa de Santa Rosa`);
  const desde = i + nombre.length + 9;
  return JSON.parse(htmlSR.slice(desde, htmlSR.indexOf('\n', desde)).trim().replace(/;$/, ''));
}
const fechaSR = htmlSR.match(/Relevado el (\d+ de \w+ de \d{4})/)[1];
const fichasSR = JSON.parse(fs.readFileSync(path.join(SANTA_ROSA, 'datos', 'webs.json'), 'utf8'));
const nombreSR = cuenta => fichasSR[cuenta]?.nombre || cuenta;
for (const r of constante('DATOS')) {
  if (r.dorm != null && !DORMS.includes(r.dorm)) continue;
  const clasificado = r.fuente !== 'Instagram';
  const f = { ...r, id: clasificado ? `sr-${r.id}` : r.id, nombre: clasificado ? r.cuenta : nombreSR(r.cuenta),
    cuenta: clasificado ? 'clasificados' : r.cuenta, relevamiento: 'santa-rosa' };
  if (clasificado) f.clasificado = true;
  delete f.clave;
  if (r.foto) {
    const destino = path.join(DIR, '..', r.foto);
    if (!fs.existsSync(destino)) fs.copyFileSync(path.join(SANTA_ROSA, r.foto), destino);
  }
  filas.push(f);
}
const registroSR = constante('ALQUILADOS').filter(r => r.dormitorios === '' || DORMS.includes(+r.dormitorios))
  .map(r => ({ ...r, inmobiliaria: nombreSR(r.inmobiliaria), fuente: r.fuente || '' }));

for (const f of filas) f.metros = f.lat != null ? distancia(localidad(f.localidad), f) : null;

const ids = filas.map(f => f.id);
const repetido = ids.find((x, i) => ids.indexOf(x) !== i);
if (repetido) throw new Error(`id repetido: ${repetido}`);

function zona(f) {
  if (f.metros == null) return 'Sin ubicación';
  if (f.metros <= 600) return 'Microcentro';
  if (f.metros <= 1500) return 'Centro';
  return f.metros <= 3000 ? 'Barrios cercanos' : 'Barrios alejados';
}

// Registro habitacional de la UNLPam: capa aparte, sin fecha de publicación y sin los teléfonos de la planilla
const unlpam = JSON.parse(leer(UNLPAM));
const registroUNLPam = unlpam.filas.map(r => {
  localidad(r.localidad);
  const f = { ...r, fuente: 'Registro UNLPam', nombre: 'Registro habitacional UNLPam', link: unlpam.planilla };
  ubicar(f);
  f.metros = f.lat != null ? distancia(localidad(f.localidad), f) : null;
  return f;
});

// Lo alquilado o reservado sale del mapa y queda en alquilados.csv con la fecha en que se lo vio así por primera vez
const SALEN = ['alquilado', 'reservado', 'retirado', 'vencido'];
const propias = filas.filter(f => !f.relevamiento);
const fuera = new Set(propias.filter(f => SALEN.includes(f.estado)).map(f => f.id));
const disponibles = filas.filter(f => !fuera.has(f.id) && !fuera.has(f.duplicadoDe));

const COLUMNAS = ['id', 'estado', 'detectado', 'publicado', 'inmobiliaria', 'fuente', 'tipo', 'dormitorios', 'direccion', 'localidad', 'zona', 'metros_plaza', 'alquiler', 'gastos', 'total', 'enlace'];
const csvPath = path.join(DIR, 'alquilados.csv');
const celda = v => /[",\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? '');
function leerCsv(texto) {
  const filasCsv = [];
  let fila = [], campo = '', comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ',') { fila.push(campo); campo = ''; }
    else if (c === '\n') { fila.push(campo); filasCsv.push(fila); fila = []; campo = ''; }
    else if (c !== '\r') campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filasCsv.push(fila); }
  const [cab, ...resto] = filasCsv;
  return resto.map(r => Object.fromEntries(cab.map((k, j) => [k, r[j]])));
}
const leido = fs.existsSync(csvPath) ? leerCsv(fs.readFileSync(csvPath, 'utf8')) : [];
const claveRegistro = f => `${f.cuenta}/${f.id}`;
const porClave = new Map(propias.filter(f => !f.duplicadoDe).map(f => [claveRegistro(f), f]));
// Una reserva que se cayó o un aviso que volvió a su web sale del registro; una reserva o un retiro que pasó a alquilado se actualiza
const provisorio = r => ['reservado', 'retirado', 'vencido'].includes(r.estado);
const caidas = leido.filter(r => provisorio(r) && porClave.get(r.id)?.estado === 'disponible');
const registro = leido.filter(r => !caidas.includes(r));
const confirmadas = registro.filter(r => provisorio(r) && porClave.get(r.id)?.estado === 'alquilado');
for (const r of confirmadas) { r.estado = 'alquilado'; r.detectado = FECHA; }
const yaRegistrados = new Set(registro.map(r => r.id));
const nuevos = propias.filter(f => fuera.has(f.id) && !f.duplicadoDe && !yaRegistrados.has(claveRegistro(f))).map(f => ({
  id: claveRegistro(f), estado: f.estado, detectado: FECHA, publicado: f.fecha || '', inmobiliaria: f.nombre, fuente: f.fuente, tipo: f.tipo,
  dormitorios: f.dorm ?? '', direccion: f.direccion || '', localidad: f.localidad, zona: zona(f), metros_plaza: f.metros ?? '',
  alquiler: f.precio ?? '', gastos: f.gastos || '', total: f.total ?? '', enlace: f.link
}));
registro.push(...nuevos);
fs.writeFileSync(csvPath, [COLUMNAS.join(','), ...registro.map(r => COLUMNAS.map(k => celda(r[k])).join(','))].join('\n') + '\n');

// Ficha de cada inmobiliaria con la cantidad de avisos cargados en este relevamiento
const conteo = {};
for (const f of filas.filter(f => !f.clasificado)) {
  conteo[f.cuenta] = conteo[f.cuenta] || { disponibles: 0, total: 0 };
  conteo[f.cuenta].total++;
  if (!fuera.has(f.id)) conteo[f.cuenta].disponibles++;
}
const fichasSRusadas = Object.entries(fichasSR).map(([id, i]) => ({ id, nombre: i.nombre, instagram: id, web: i.web, localidad: 'Santa Rosa y Toay' }));
const fichas = [...Object.entries(inmobiliarias).map(([id, i]) => ({ id, ...i })), ...fichasSRusadas]
  .map(i => ({ ...i, avisos: conteo[i.id]?.total || 0, disponibles: conteo[i.id]?.disponibles || 0 }))
  .sort((a, b) => b.disponibles - a.disponibles || a.nombre.localeCompare(b.nombre, 'es'));

const usadas = new Set([...disponibles, ...registroUNLPam].map(f => f.localidad));
const plazas = Object.fromEntries(Object.entries(localidades).filter(([n]) => usadas.has(n)));

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fechaLarga = f => { const [a, m, d] = f.split('-'); return `${+d} de ${MESES[m - 1]} de ${a}`; };
const html = leer('plantilla.html')
  .replace('/*DATOS*/[]', JSON.stringify(disponibles))
  .replace('/*UNLPAM*/[]', JSON.stringify(registroUNLPam))
  .replace('/*ALQUILADOS*/[]', JSON.stringify([...registro, ...registroSR]))
  .replace('/*INMOBILIARIAS*/[]', JSON.stringify(fichas))
  .replace('/*LOCALIDADES*/{}', JSON.stringify(plazas))
  .replace(/__FECHA__/g, fechaLarga(FECHA))
  .replace(/__FECHA_SR__/g, fechaSR)
  .replace(/__FECHA_UNLPAM__/g, fechaLarga(unlpam.descargado))
  .replace(/__PLANILLA_UNLPAM__/g, unlpam.planilla)
  .replace(/__PAGINA_UNLPAM__/g, unlpam.pagina)
  .replace(/__CUENTAS__/g, fichas.length);
fs.writeFileSync(path.join(DIR, '..', 'alquileres.html'), html);

const n = disponibles.length, ubic = disponibles.filter(f => f.lat).length;
const porDorm = d => disponibles.filter(f => f.dorm === d && !f.duplicadoDe).length;
console.log(`${fichas.length} inmobiliarias en la base`);
console.log(`${n} avisos disponibles (${porDorm(0)} monoambientes, ${porDorm(1)} de 1 dormitorio, ${porDorm(2)} de 2), ${ubic} en el mapa, ${n - ubic} sin ubicación, ${disponibles.filter(f => f.foto).length} con foto`);
for (const loc of Object.keys(plazas)) console.log(`  ${loc}: ${disponibles.filter(f => f.localidad === loc).length} avisos, ${registroUNLPam.filter(f => f.localidad === loc).length} del registro UNLPam`);
console.log(`Registro UNLPam: ${registroUNLPam.length} filas, ${registroUNLPam.filter(f => f.lat).length} en el mapa`);
for (const r of nuevos) console.log(`nuevo ${r.estado}: ${r.direccion || 'sin dirección'} (${r.inmobiliaria}), ${r.localidad}, ${r.alquiler || 'sin precio'}`);
for (const r of confirmadas) console.log(`pasó a alquilado: ${r.direccion} (${r.inmobiliaria})`);
for (const r of caidas) console.log(`vuelve al mapa: ${r.direccion} (${r.inmobiliaria})`);
