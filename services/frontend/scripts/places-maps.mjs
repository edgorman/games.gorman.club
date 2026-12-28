/* Draws the maps in public/places/maps from free outline data (docs/decisions/0002-frontend.md). Run it only to change a map:

     mkdir /tmp/maps && cd /tmp/maps && npm init -y && npm i d3-geo d3-geo-projection topojson-client topojson-server topojson-simplify polylabel us-atlas@3
     N=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
     curl -fO $N/ne_10m_admin_0_countries.geojson -fO $N/ne_10m_admin_0_countries_gbr.geojson \
          -fO $N/ne_10m_admin_1_states_provinces.geojson -fO $N/ne_110m_land.geojson \
          -fO https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_plates.json
     cp <repo>/services/frontend/scripts/places-maps.mjs . && node places-maps.mjs . <repo>/services/frontend/public/places/maps

   A map is { w, h, land, lines, shapes: { id: path }, points: { id: [x, y, r] } }. land is what isn't an answer, lines are drawn on top
   of everything, and points are where a name goes, with the radius of the largest circle that fits there. */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { geoArea, geoAzimuthalEqualArea, geoCentroid, geoContains, geoMercator, geoNaturalEarth1 } from 'd3-geo'
import { geoProject } from 'd3-geo-projection'
import polylabel from 'polylabel'
import { feature, merge, neighbors } from 'topojson-client'
import { topology } from 'topojson-server'
import { presimplify, simplify } from 'topojson-simplify'

const [from, to] = process.argv.slice(2)
const read = (name) => JSON.parse(readFileSync(join(from, name), 'utf8'))
const collect = (features) => ({ type: 'FeatureCollection', features })
const make = (id, geometry) => ({ type: 'Feature', properties: { id }, geometry })
const polygons = (geometry) => (!geometry ? [] : geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : [])
const ringArea = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return sum + x * b - a * y }, 0) / 2)
const area = (polygon) => ringArea(polygon[0]) - polygon.slice(1).reduce((sum, ring) => sum + ringArea(ring), 0)

/** Joins features into one for each id that `idOf` gives them. */
function group(features, idOf) {
  const parts = new Map()
  for (const f of features) { const id = idOf(f); if (id) parts.set(id, [...(parts.get(id) ?? []), f]) }
  const t = topology({ all: collect(features) }, 1e6), at = new Map(features.map((f, i) => [f, i]))
  return [...parts].map(([id, all]) => make(id, merge(t, all.map((f) => t.objects.all.geometries[at.get(f)]))))
}

/** Whole units, each point from the one before it: a third of the size of the usual path. */
function trace(polygonList) {
  let d = ''
  for (const ring of polygonList.flat()) {
    const at = ring.slice(0, -1).map((c) => c.map(Math.round)).filter(([x, y], i, all) => !i || x !== all[i - 1][0] || y !== all[i - 1][1])
    if (at.length < 3) continue
    d += `M${at[0]}l${at.slice(1).map(([x, y], i) => `${x - at[i][0]},${y - at[i][1]}`).join(' ').replace(/[ ,]-/g, '-')}z`
  }
  return d
}

/** features are the answers, except those whose id starts with "_", which are land. Already flat ones need no projection. */
function draw(name, { features, projection, w, h, lines, detail = 5, smallest = 6, ...rest }) {
  const flat = projection ? geoProject(collect(features), projection) : collect(features)
  const t = topology({ all: collect(flat.features.filter((f) => polygons(f.geometry).length)) }, 1e5)
  const small = simplify(presimplify(t), detail), all = feature(small, small.objects.all).features
  const shapes = {}, points = {}, land = []
  for (const f of all) {
    const parts = polygons(f.geometry).filter((p) => p[0].length > 3).sort((a, b) => area(b) - area(a))
    const id = f.properties.id, kept = parts.filter((p, i) => (i === 0 && id[0] !== '_') || area(p) >= smallest)
    // A place too small for this much detail keeps its true outline.
    if (!kept.length || area(kept[0]) < 24) {
      if (id[0] === '_') continue
      const whole = polygons(flat.features.find((x) => x.properties.id === id).geometry).sort((a, b) => area(b) - area(a))
      if (!whole.length) throw new Error(`${name}: ${id} is off the map`)
      kept.splice(0, kept.length, whole[0])
    }
    const d = trace(kept)
    if (id[0] === '_') { land.push(d); continue }
    const spot = polylabel(kept[0], 1)
    shapes[id] = d
    points[id] = [...spot, spot.distance].map(Math.round)
  }
  const over = lines && trace(geoProject(lines, projection).features.flatMap((f) => polygons(f.geometry)))
  const text = JSON.stringify({ w, h, ...rest, ...(land.length ? { land: land.join('') } : {}), ...(over ? { lines: over } : {}), shapes, points })
  for (const f of features) if (f.properties.id[0] !== '_' && !points[f.properties.id]) throw new Error(`${name}: ${f.properties.id} is off the map`)
  writeFileSync(join(to, `${name}.json`), text + '\n')
  console.log(name, Object.keys(shapes).length, `${Math.round(text.length / 1024)} KB`)
}

rmSync(to, { recursive: true, force: true })
mkdirSync(join(to, 'borders'), { recursive: true })

/* ---- US states: the Census Bureau's shapes, with Alaska and Hawaii moved in ---- */
{
  const t = read('node_modules/us-atlas/states-albers-10m.json')
  const states = feature(t, t.objects.states).features
  draw('us-states', {
    w: 1950, h: 1220,
    features: states.map((f) => make((f.properties.name === 'District of Columbia' ? '_' : '') + f.properties.name.toLowerCase().replaceAll(' ', '-'), { type: 'MultiPolygon', coordinates: polygons(f.geometry).map((p) => p.map((ring) => ring.map(([x, y]) => [x * 2, y * 2]))) })),
  })
}

/* ---- countries: Natural Earth's British view, with Kosovo ---- */
const HOME = { B35: 'GEO', B37: 'GEO', HKG: 'CHN', MAC: 'CHN', ALD: 'FIN' }
const NOT_COUNTRIES = new Set(['BRT', 'BRI', 'ESB', 'WSB', 'GIB', 'USG', 'MAF', 'SXM', 'IOA', 'CSI', 'PGA', 'SCR', 'CLP', 'ATC', 'ATA'])
const worldly = read('ne_10m_admin_0_countries.geojson').features, code = (f) => f.properties.ADM0_A3
const british = read('ne_10m_admin_0_countries_gbr.geojson').features.filter((f) => code(f) !== 'SRB')
const world = group([...british, ...worldly.filter((f) => ['SRB', 'KOS'].includes(code(f)))], (f) => HOME[code(f)] ?? (NOT_COUNTRIES.has(code(f)) ? `_${code(f)}` : code(f)))
{ // French Guiana is part of France, and 7,000 km from the rest of it
  const france = world.find((f) => f.properties.id === 'FRA'), guiana = (p) => geoContains({ type: 'Polygon', coordinates: p }, [-53, 4])
  world.push(make('GUF', { type: 'MultiPolygon', coordinates: france.geometry.coordinates.filter(guiana) }))
  france.geometry.coordinates = france.geometry.coordinates.filter((p) => !guiana(p))
}
// The Golan Heights belong to neither shape, so the land shows through there.
const under = make('_under', worldly.find((f) => code(f) === 'ISR').geometry)
const other = (features, answers) => [under, ...features.map((f) => (answers.has(f.properties.id) ? f : make(`_${f.properties.id}`, f.geometry)))]

/* ---- Europe ---- */
const EUROPE = 'ALB AND AUT BLR BEL BIH BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN ISL IRL ITA KOS LVA LIE LTU LUX MLT MDA MCO MNE NLD MKD NOR POL PRT ROU RUS SMR SRB SVK SVN ESP SWE CHE UKR GBR VAT'
{
  const w = 2000, h = 1800
  const corners = { type: 'MultiPoint', coordinates: [[-23, 63], [-9.5, 37], [34.5, 34.6], [14.4, 35.6], [24.5, 34.8], [26, 71.2], [46, 54]] }
  const projection = geoAzimuthalEqualArea().rotate([-12, -53]).fitExtent([[28, 28], [w - 28, h - 28]], corners).clipExtent([[0, 0], [w, h]])
  draw('europe', { w, h, projection, features: other(world, new Set(EUROPE.split(' '))) })
}

/* ---- English ceremonial counties, put together from the districts ---- */
const COUNTIES = {
  bedfordshire: 'Luton|Central Bedfordshire|Bedford', berkshire: 'West Berkshire|Wokingham|Bracknell Forest|Royal Borough of Windsor and Maidenhead|Slough|Reading',
  buckinghamshire: 'Milton Keynes|Buckinghamshire', cambridgeshire: 'Cambridgeshire|Peterborough', cheshire: 'Cheshire West and Chester|Cheshire East|Warrington|Halton (Unitary Authority)',
  'city-of-london': 'City', cornwall: 'Cornwall|Isles of Scilly', derbyshire: 'Derbyshire|Derby', devon: 'Devon|Torbay|Plymouth', dorset: 'Dorset|Bournemouth|Poole',
  durham: 'Durham|Hartlepool|Stockton-on-Tees|Darlington', 'east-riding-of-yorkshire': 'East Riding of Yorkshire|Kingston upon Hull', 'east-sussex': 'East Sussex|Brighton and Hove',
  essex: 'Essex|Southend-on-Sea|Thurrock', gloucestershire: 'Gloucestershire|South Gloucestershire', 'greater-manchester': 'Wigan|Stockport|Salford|Bolton|Trafford|Manchester|Oldham|Rochdale|Tameside|Bury',
  hampshire: 'Hampshire|Portsmouth|Southampton', kent: 'Kent|Medway', lancashire: 'Lancashire|Blackpool|Blackburn with Darwen', leicestershire: 'Leicestershire|Leicester',
  lincolnshire: 'Lincolnshire|North Lincolnshire|North East Lincolnshire', merseyside: 'Halton (Metropolitan Borough)|Knowsley|Liverpool|Sefton|Merseyside', 'north-yorkshire': 'North Yorkshire|York|Middlesbrough|Redcar and Cleveland',
  nottinghamshire: 'Nottinghamshire|Nottingham', shropshire: 'Shropshire|Telford and Wrekin', somerset: 'Somerset|North Somerset|Bath and North East Somerset',
  'south-yorkshire': 'Doncaster|Rotherham|Sheffield|Barnsley', staffordshire: 'Staffordshire|Stoke-on-Trent', 'tyne-and-wear': 'North Tyneside|South Tyneside|Sunderland|Gateshead|Newcastle upon Tyne',
  'west-midlands': 'Solihull|Coventry|Birmingham|Sandwell|Dudley|Walsall|Wolverhampton', 'west-yorkshire': 'Calderdale|Kirklees|Leeds|Bradford|Wakefield', wiltshire: 'Wiltshire|Swindon',
}
{
  const county = new Map(Object.entries(COUNTIES).flatMap(([id, names]) => names.split('|').map((name) => [name, id])))
  const districts = read('ne_10m_admin_1_states_provinces.geojson').features.filter((f) => f.properties.adm0_a3 === 'GBR' && f.properties.geonunit === 'England')
  const england = group(districts, ({ properties: p }) => county.get(`${p.name} (${p.type_en})`) ?? county.get(p.name) ?? (p.region === 'Greater London' ? 'greater-london' : p.name.toLowerCase().replaceAll(' ', '-')))
  const w = 1800, h = 2120
  const main = { type: 'MultiPoint', coordinates: [[-5.75, 49.95], [1.77, 52], [-2, 55.82]] }
  const projection = geoMercator().fitExtent([[20, 20], [w - 20, h - 20]], main).clipExtent([[0, 0], [w, h]])
  draw('english-counties', { w, h, projection, features: [...world.filter((f) => ['GBR', 'IRL', 'FRA', 'IMN', 'BEL', 'NLD'].includes(f.properties.id)).map((f) => make(`_${f.properties.id}`, f.geometry)), ...england] })
}

/* ---- tectonic plates: Bird's 2003 model, with its microplates joined to the plate they are usually drawn with ---- */
const PLATES = {
  african: 'AF', antarctic: 'AN SL', arabian: 'AR', australian: 'AU KE TO NI WL MO SB SS NB NH FT CR BR MN', caribbean: 'CA PM', cocos: 'CO RI', eurasian: 'EU SU TI YA AM AT AS BU ON BS MS BH',
  indian: 'IN', 'juan-de-fuca': 'JF', nazca: 'NZ GP JZ EA', 'north-american': 'NA OK', pacific: 'PA CL', 'philippine-sea': 'PS MA', scotia: 'SC SW', somali: 'SO', 'south-american': 'SA AP ND',
}
{
  const plate = new Map(Object.entries(PLATES).flatMap(([id, codes]) => codes.split(' ').map((c) => [c, id])))
  const w = 2000, h = 1040, projection = geoNaturalEarth1().fitExtent([[4, 4], [w - 4, h - 4]], { type: 'Sphere' })
  // d3 reads a ring the other way round as everything outside it.
  const wound = (g) => ({ type: 'MultiPolygon', coordinates: polygons(g).map((p) => (geoArea({ type: 'Polygon', coordinates: p }) > 2 * Math.PI ? p.map((r) => [...r].reverse()) : p)) })
  draw('tectonic-plates', { w, h, projection, lines: read('ne_110m_land.geojson'), features: group(read('PB2002_plates.json').features, (f) => plate.get(f.properties.Code)).map((f) => make(f.properties.id, wound(f.geometry))) })
}

/* ---- the neighbours of a country, printed too as the table in public/places/sets.js ---- */
const ISLANDS = new Set(['IDN', 'MYS']) // the map takes in all of these, not only the largest part
const MISSED = [['BWA', 'ZMB'], ['ISR', 'SYR']] // a border of 150 metres, and the one the Golan Heights hide
{
  const t = topology({ all: collect(world) }, 1e6), beside = neighbors(t.objects.all.geometries), table = {}
  world.forEach((f, i) => { table[f.properties.id] = new Set(beside[i].map((j) => world[j].properties.id).filter((id) => id[0] !== '_')) })
  for (const [a, b] of MISSED) { table[a].add(b); table[b].add(a) }
  const chosen = Object.entries(table).filter(([id, all]) => id[0] !== '_' && !['GUF', 'KOS', 'PSX', 'SAH'].includes(id) && all.size >= 3).sort(([a], [b]) => (a < b ? -1 : 1))
  const w = 2000, h = 1440
  for (const [id, all] of chosen) {
    const home = world.find((f) => f.properties.id === id), parts = [...home.geometry.coordinates].sort((a, b) => geoArea({ type: 'Polygon', coordinates: b }) - geoArea({ type: 'Polygon', coordinates: a }))
    const main = ISLANDS.has(id) ? home.geometry : { type: 'Polygon', coordinates: parts[0] }, [lon, lat] = geoCentroid(main)
    const projection = geoAzimuthalEqualArea().rotate([-lon, -lat]).fitExtent([[w * 0.18, h * 0.18], [w * 0.82, h * 0.82]], main).clipExtent([[0, 0], [w, h]])
    const near = (f) => f.properties.id === '_under' || polygons(f.geometry).some((p) => p[0].some((c) => { const [x, y] = projection(c); return x > -800 && x < w + 800 && y > -800 && y < h + 800 }))
    draw(`borders/${id}`, { w, h, home: id, projection, detail: 14, smallest: 20, features: other(world, new Set([id, ...all])).filter(near) })
  }
  console.log(chosen.map(([id, all]) => `  ${id}: '${[...all].sort().join(' ')}',`).join('\n'))
}
