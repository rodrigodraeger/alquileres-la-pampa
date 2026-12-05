// Uso: node geocodificar.js  (lee geo-consultas.json, guarda resultados en geo-cache.json y suma localidades nuevas a localidades.json)
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const UA = 'relevamiento-alquileres-la-pampa/1.0';

const consultas = JSON.parse(fs.readFileSync(path.join(DIR, 'geo-consultas.json'), 'utf8'));
const cachePath = path.join(DIR, 'geo-cache.json');
const cache = fs.existsSync(cachePath) ? JSON.parse(fs.readFileSync(cachePath, 'utf8')) : {};
const locPath = path.join(DIR, 'localidades.json');
const localidades = JSON.parse(fs.readFileSync(locPath, 'utf8'));
const MARGEN = 0.06;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function buscar(params) {
  const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ar&' + params;
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`Nominatim ${r.status} para ${params}`);
  const j = await r.json();
  await sleep(1100);
  return j[0] || null;
}

// Una localidad nueva se ubica por el punto que OSM le da (casi siempre la plaza principal).
// A veces OSM devuelve los límites de todo el ejido, de más de 100 km: se recortan a MARGEN grados alrededor del centro
async function sumarLocalidad(nombre) {
  const j = await buscar('q=' + encodeURIComponent(`${nombre}, La Pampa`));
  if (!j || !['city', 'town', 'village', 'hamlet'].includes(j.addresstype)) throw new Error(`No encuentro la localidad ${nombre} en La Pampa`);
  const [s, n, w, e] = j.boundingbox.map(Number);
  const lat = +j.lat, lon = +j.lon;
  const bbox = { s: Math.max(s, lat - MARGEN), w: Math.max(w, lon - MARGEN), n: Math.min(n, lat + MARGEN), e: Math.min(e, lon + MARGEN) };
  localidades[nombre] = { lat, lon, referencia: `centro de ${nombre}`, bbox };
  fs.writeFileSync(locPath, JSON.stringify(localidades, null, 1));
  console.log(`localidad nueva: ${nombre}`);
}

async function nominatim(q, loc) {
  const { bbox } = localidades[loc];
  const j = await buscar(`bounded=1&viewbox=${bbox.w},${bbox.n},${bbox.e},${bbox.s}&q=` + encodeURIComponent(`${q}, ${loc}, La Pampa`));
  return j ? { lat: +j.lat, lon: +j.lon, tipo: j.addresstype, nombre: j.display_name } : null;
}

// En General Pico y otras localidades las calles son números: "7" tiene que ser "Calle 7" o "Calle 7 Oeste", no 17 ni 107
function patron(s) {
  if (/^\d+( bis)?$/i.test(s.trim())) return `^Calle ${s.trim()}( (Norte|Sur|Este|Oeste))?$`;
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[aá]/gi, '[aá]').replace(/[eé]/gi, '[eé]')
    .replace(/[ií]/gi, '[ií]').replace(/[oó]/gi, '[oó]').replace(/[uú]/gi, '[uú]');
}

async function esquina(a, b, loc) {
  const { bbox } = localidades[loc];
  const bb = `${bbox.s},${bbox.w},${bbox.n},${bbox.e}`;
  const q = `[out:json][timeout:25];way["highway"]["name"~"${patron(a)}",i](${bb})->.a;`
    + `way["highway"]["name"~"${patron(b)}",i](${bb})->.b;node(w.a)(w.b);out;`;
  // Los servidores públicos de Overpass devuelven 502/504 seguido: se prueba el siguiente
  const servidores = ['https://overpass-api.de', 'https://maps.mail.ru/osm/tools/overpass', 'https://overpass.kumi.systems', 'https://overpass.private.coffee'];
  let r = null, estados = [];
  // A veces responden 200 con un XML de error (cupo agotado): eso cuenta como falla
  const sirve = r => r && r.ok && /json/.test(r.headers.get('content-type') || '');
  for (let intento = 0; intento < 3 && !sirve(r); intento++) {
    for (const s of servidores) {
      try {
        r = await fetch(s + '/api/interpreter', {
          method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'data=' + encodeURIComponent(q)
        });
      } catch (e) {
        r = null;
        estados.push(`${s}: ${e.cause ? e.cause.code : e.message}`);
        continue;
      }
      if (sirve(r)) break;
      estados.push(`${s}: ${r.status} ${r.headers.get('content-type')}`);
      await sleep(3000);
    }
  }
  if (!sirve(r)) throw new Error(`Overpass falló para "${a} y ${b}": ${estados.join(', ')}`);
  const j = await r.json();
  await sleep(1500);
  if (!j.elements.length) return null;
  const n = j.elements[0];
  return { lat: n.lat, lon: n.lon };
}

// x: [calle, esquina] o [calle, entre, y]; con tres se ubica a mitad de cuadra
async function interseccion(x, loc) {
  const p = await esquina(x[0], x[1], loc);
  if (x.length === 2) return p && { ...p, tipo: 'esquina', nombre: `${x[0]} y ${x[1]}` };
  const q = await esquina(x[0], x[2], loc);
  if (!p || !q) return null;
  return { lat: (p.lat + q.lat) / 2, lon: (p.lon + q.lon) / 2, tipo: 'cuadra', nombre: `${x[0]} entre ${x[1]} y ${x[2]}` };
}

(async () => {
  for (const c of Object.values(consultas)) if (!localidades[c.l]) await sumarLocalidad(c.l);
  for (const [id, c] of Object.entries(consultas)) {
    const key = JSON.stringify(c);
    if (cache[key] !== undefined) continue;
    let res;
    if (c.a) res = await nominatim(c.a, c.l);
    else if (c.x) res = await interseccion(c.x, c.l);
    else if (c.p) res = await nominatim(c.p, c.l);
    if (res) res.precision = c.a ? (['house', 'building', 'place'].includes(res.tipo) ? 'exacta' : 'calle')
      : c.x ? (res.tipo === 'cuadra' ? 'calle' : 'esquina') : 'barrio';
    cache[key] = res;
    console.log(id, res ? `${res.precision} ${res.lat.toFixed(5)},${res.lon.toFixed(5)}` : 'SIN RESULTADO');
    fs.writeFileSync(cachePath, JSON.stringify(cache, null, 1));
  }
})();
