/* Draws the maps in public/places/maps from free outline data (docs/decisions/0002-frontend.md). Run it only to change a map:

     mkdir /tmp/maps && cd /tmp/maps && npm init -y && npm i d3-geo polygon-clipping polylabel topojson-client topojson-server topojson-simplify
     N=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
     curl -fO $N/ne_10m_admin_0_countries.geojson -fO $N/ne_10m_admin_0_countries_gbr.geojson -fO $N/ne_10m_admin_0_countries_lakes.geojson \
          -fO $N/ne_10m_admin_1_states_provinces.geojson -fO $N/ne_10m_admin_1_states_provinces_lakes.geojson \
          -fO $N/ne_10m_populated_places.geojson -fO $N/ne_10m_rivers_lake_centerlines.geojson \
          -fO https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_plates.json
     cp <repo>/services/frontend/scripts/places-maps.mjs . && POLYGON_CLIPPING_MAX_QUEUE_SIZE=8000000 node places-maps.mjs . <repo>/services/frontend/public/places/maps

   A map is { q, view, shapes: { id: rings }, points: { id: [lon, lat, r] }, land: { country: rings } }. A ring is [x, y, dx, dy, ...] in
   steps of q degrees. view is the middle of the map and half its width and height, and points are where a place is, with the radius of the
   largest circle that fits there, all in degrees. With lines: true the rings are open lines, and a spot is a point on one. land is the countries nearby that are not answers. world.json has every country's rings, for the rest of the globe. */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { geoArea, geoCentroid, geoContains, geoDistance } from 'd3-geo'
import clipping from 'polygon-clipping'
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

const RAD = Math.PI / 180
/** Where a place is on a flat view of the globe from above `middle`, or null round the back. */
function above([lon, lat], [lon0, lat0]) {
  const l = (lon - lon0) * RAD, p = lat * RAD, p0 = lat0 * RAD
  if (Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l) <= 0.05) return null
  return [Math.cos(p) * Math.sin(l), Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l)]
}
/** The view that just holds these places. */
function frame(coordinates, margin = 1.06) {
  let middle = geoCentroid({ type: 'MultiPoint', coordinates }), half = [0, 0]
  for (let i = 0; i < 8; i++) {
    const at = coordinates.map((c) => above(c, middle)).filter(Boolean), xs = at.map((c) => c[0]), ys = at.map((c) => c[1])
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    half = [(x1 - x0) / 2, (y1 - y0) / 2]
    middle = [middle[0] + Math.asin((x0 + x1) / 2) / RAD / Math.cos(middle[1] * RAD), middle[1] + Math.asin((y0 + y1) / 2) / RAD]
  }
  return [...middle, ...half.map((x) => Math.asin(Math.min(1, x * margin)) / RAD)].map((n) => Math.round(n * 100) / 100)
}

const CELL = 30
/** Cuts a wide polygon on lines every 30 degrees, so that no piece reaches more than a quarter of the way round. globe.js leaves those lines undrawn. */
function cells(polygon) {
  const xs = polygon[0].map((c) => c[0]), ys = polygon[0].map((c) => c[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  if (x1 - x0 < 50 && y1 - y0 < 50) return [polygon]
  const all = []
  for (let x = Math.floor(x0 / CELL) * CELL; x < x1; x += CELL) for (let y = Math.floor(y0 / CELL) * CELL; y < y1; y += CELL) {
    all.push(...clipping.intersection([polygon], [[[x, y], [x + CELL, y], [x + CELL, y + CELL], [x, y + CELL], [x, y]]]))
  }
  return all
}
const encode = (all, q) => all.flatMap(cells).flat().flatMap((ring) => {
  const at = ring.slice(0, -1).map((c) => c.map((n) => Math.round(n / q))).filter(([x, y], i, r) => !i || x !== r[i - 1][0] || y !== r[i - 1][1])
  return at.length < 3 ? [] : [at.flatMap(([x, y], i) => (i ? [x - at[i - 1][0], y - at[i - 1][1]] : [x, y]))]
})

const inside = (c, view, times) => {
  const at = above(c, view)
  return !!at && Math.abs(at[0]) < Math.sin(view[2] * RAD) * times && Math.abs(at[1]) < Math.sin(view[3] * RAD) * times
}

/** Every shape in one go, so that neighbours keep one border between them. */
function outlines(features, detail, needed = () => false, view) {
  const t = presimplify(topology({ all: collect(features) }, 1e6))
  // Far from the view, which a player sees only by turning the globe, less will do.
  if (view) for (const arc of t.arcs) for (const point of arc) if (!inside(point, view, 1.5)) point[2] /= 40
  const small = simplify(t, detail)
  return feature(small, small.objects.all).features.map((f, i) => {
    const bySize = (g) => polygons(g).filter((p) => p[0].length > 3).sort((a, b) => area(b) - area(a))
    const id = f.properties.id, kept = bySize(f.geometry).filter((p, n) => (n === 0 && needed(id)) || id === '_gaps' || area(p) > detail * 3)
    // A place too small for this much detail keeps its true outline.
    if (needed(id) && (!kept.length || area(kept[0]) < detail * 12)) kept.splice(0, kept.length, bySize(features[i].geometry)[0])
    return { id, kept }
  })
}
const SPOTS = { RUS: [45, 57] } // in the part of it that people look at

function draw(name, { features, view, near = [], q, detail = (Math.max(view[2], view[3]) / 260) ** 2, spots, ...rest }) {
  const answers = new Set(features.map((f) => f.properties.id)), shapes = {}, points = {}, land = {}
  const step = q ?? [0.001, 0.002, 0.005, 0.01].findLast((n) => n < Math.max(view[2], view[3]) / 1500) ?? 0.001
  for (const { id, kept } of outlines([...features, ...near], detail, (id) => answers.has(id), view[2] < 90 ? view : undefined)) {
    if (!answers.has(id)) { if (kept.length) land[id] = encode(kept, step); continue }
    const squeeze = Math.cos(kept[0][0][0][1] * RAD), spot = polylabel(kept[0].map((ring) => ring.map(([x, y]) => [x * squeeze, y])), 0.005)
    shapes[id] = encode(kept, step)
    points[id] = [...(spots?.[id] ?? (name === 'europe' && SPOTS[id] || [spot[0] / squeeze, spot[1]])), spot.distance].map((n) => Math.round(n * 1000) / 1000)
  }
  // Vatican City is too small for even one step, so it has a spot and no shape.
  const text = JSON.stringify({ q: step, view, ...rest, points, shapes, ...(near.length ? { land } : {}) })
  writeFileSync(join(to, `${name}.json`), text + '\n')
  console.log(name, Object.keys(shapes).length, `${Math.round(text.length / 1024)} KB`)
}

rmSync(to, { recursive: true, force: true })
mkdirSync(join(to, 'borders'), { recursive: true })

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
// Some disputed ground belongs to no shape in this view, such as the Golan Heights and Abyei. It is plain land.
{
  const all = topology({ world: collect(world), worldly: collect(worldly) }, 1e6), whole = (o) => merge(all, o.geometries).coordinates
  const gaps = clipping.difference(whole(all.objects.worldly), whole(all.objects.world)).filter((p) => area(p) > 0.004)
  world.push(make('_gaps', { type: 'MultiPolygon', coordinates: gaps }))
}
const country = (id) => world.find((f) => f.properties.id === id)
/** The countries near a view that are not among `ids`. */
const beyond = (view, ids) => world.filter((f) => !ids.includes(f.properties.id) && polygons(f.geometry).some((p) => p[0].some((c) => inside(c, view, 1.5))))
{
  const q = 0.02, all = outlines(world.filter((f) => f.properties.id !== '_gaps'), 0.02).filter(({ kept }) => kept.length)
  const text = JSON.stringify({ q, shapes: Object.fromEntries(all.map(({ id, kept }) => [id, encode(kept, q)])) })
  writeFileSync(join(to, 'world.json'), text + '\n')
  console.log('world', all.length, `${Math.round(text.length / 1024)} KB`)
}

/* ---- US states ---- */
{
  const lakes = (name) => read(`ne_10m_admin_${name}_lakes.geojson`).features
  const states = lakes('1_states_provinces').filter((f) => f.properties.adm0_a3 === 'USA').map((f) => make((f.properties.name === 'District of Columbia' ? '_' : '') + f.properties.name.toLowerCase().replaceAll(' ', '-'), f.geometry))
  // The 48 that touch fill the view. Alaska and Hawaii are where they belong, a turn of the globe away.
  const view = frame([[-124.7, 48.4], [-124.4, 40.3], [-117.1, 32.5], [-97.2, 25.9], [-80.4, 25.1], [-67, 44.8], [-95.2, 49.4]])
  draw('us-states', { view, hide: ['USA'], features: states.filter((f) => f.properties.id[0] !== '_'), near: [...states.filter((f) => f.properties.id[0] === '_'), ...lakes('0_countries').filter((f) => code(f) === 'CAN').map((f) => make('CAN', f.geometry)), country('MEX')] })
}

/* ---- Europe ---- */
const EUROPE = 'ALB AND AUT BLR BEL BIH BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN ISL IRL ITA KOS LVA LIE LTU LUX MLT MDA MCO MNE NLD MKD NOR POL PRT ROU RUS SMR SRB SVK SVN ESP SWE CHE UKR GBR VAT'
{
  const ids = EUROPE.split(' '), view = frame([[-23, 63], [-9.5, 37], [34.5, 34.6], [14.4, 35.6], [24.5, 34.8], [26, 71.2], [40, 55]])
  draw('europe', { view, features: ids.map(country), near: beyond(view, ids) })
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
  const britain = read('ne_10m_admin_1_states_provinces.geojson').features.filter((f) => f.properties.adm0_a3 === 'GBR'), districts = britain.filter((f) => f.properties.geonunit === 'England')
  const others = group(britain.filter((f) => f.properties.geonunit !== 'England'), (f) => f.properties.geonunit)
  const england = group(districts, ({ properties: p }) => county.get(`${p.name} (${p.type_en})`) ?? county.get(p.name) ?? (p.region === 'Greater London' ? 'greater-london' : p.name.toLowerCase().replaceAll(' ', '-')))
  const view = frame([[-5.75, 49.95], [1.77, 52], [-2, 55.82]])
  draw('english-counties', { view, hide: ['GBR'], features: england, near: [...beyond(view, ['GBR']), ...others.map((f) => make(`_${f.properties.id}`, f.geometry))] })
}

/* ---- tectonic plates: Bird's 2003 model, with its microplates joined to the plate they are usually drawn with ---- */
const PLATES = {
  african: 'AF', antarctic: 'AN SL', arabian: 'AR', australian: 'AU KE TO NI WL MO SB SS NB NH FT CR BR MN', caribbean: 'CA PM', cocos: 'CO RI', eurasian: 'EU SU TI YA AM AT AS BU ON BS MS BH',
  indian: 'IN', 'juan-de-fuca': 'JF', nazca: 'NZ GP JZ EA', 'north-american': 'NA OK', pacific: 'PA CL', 'philippine-sea': 'PS MA', scotia: 'SC SW', somali: 'SO', 'south-american': 'SA AP ND',
}
{
  const plate = new Map(Object.entries(PLATES).flatMap(([id, codes]) => codes.split(' ').map((c) => [c, id])))
  draw('tectonic-plates', { view: [0, 10, 90, 90], q: 0.05, features: group(read('PB2002_plates.json').features, (f) => plate.get(f.properties.Code)) })
}

/* ---- capitals: each country, with its spot at the capital ---- */
const CAPITAL_AT = { // the ones that Natural Earth has no place, or another place, for
  BDI: [29.925, -3.428], GNQ: [10.823, 1.589], NRU: [166.921, -0.547], PLW: [134.624, 7.5], PSX: [35.204, 31.903],
}
const CAPITAL_NAME = { BEN: 'Porto-Novo', BOL: 'Sucre', CIV: 'Yamoussoukro', ISR: 'Jerusalem', JPN: 'Tokyo', LKA: 'Sri Jayawardenepura Kotte', MMR: 'Naypyidaw', MYS: 'Kuala Lumpur', NLD: 'Amsterdam', TZA: 'Dodoma', ZAF: 'Pretoria' }
{
  const spots = { ...CAPITAL_AT }, best = {}
  for (const { properties: p, geometry: g } of read('ne_10m_populated_places.geojson').features) {
    const id = { SSD: 'SDS' }[p.ADM0_A3] ?? p.ADM0_A3, rank = p.NAME === CAPITAL_NAME[id] ? 2 : p.FEATURECLA === 'Admin-0 capital' ? 1 : 0
    if (rank > (best[id] ?? 0) && !CAPITAL_AT[id]) { best[id] = rank; spots[id] = g.coordinates }
  }
  const has = (f) => f.properties.id[0] !== '_' && spots[f.properties.id] && !['SAH', 'GUF', 'SOL'].includes(f.properties.id)
  draw('capitals', { view: [10, 20, 90, 90], q: 0.02, detail: 0.02, spots, features: world.filter(has), near: world.filter((f) => !has(f)) })
}

/* ---- rivers, by their numbers in Natural Earth, where one river has a name in each country ---- */
const RIVERS = {
  amazon: [2, 183], 'amu-darya': [199, 195], amur: [72, 93], brahmaputra: [51, 47, 42, 31], colorado: [163], columbia: [64, 103], congo: [45, 43, 41, 37], danube: [25, 38, 50], darling: [86, 82], dnieper: [116, 121],
  don: [277], elbe: [160], euphrates: [62, 69, 65], ganges: [55], indus: [56, 63], irrawaddy: [138, 125], irtysh: [44, 29, 30], lena: [12], limpopo: [336], loire: [178, 178000], mackenzie: [34], magdalena: [126],
  mekong: [46, 40], mississippi: [3, 156], missouri: [8, 7], murray: [54, 97], niger: [59], nile: [4, 19, 17, 16, 14, 9, 5], ob: [24, 114], ohio: [92, 80], orange: [98, 222], orinoco: [75], 'paraná': [99, 36], paraguay: [36],
  rhine: [150, 140, 105, 151], 'rhône': [255], 'rio-grande': [110], salween: [153, 146, 134], 'são-francisco': [104], seine: [129], 'st-lawrence': [23, 154], 'syr-darya': [170], tigris: [135, 120], ural: [111], vistula: [166],
  volga: [68], yangtze: [1, 18, 15, 13, 11], yellow: [66, 95], yenisei: [113, 145], yukon: [53], zambezi: [70],
}
const DRAWN = { 'st-lawrence': [[-74.7, 45], [-74.1, 45.25], [-73.55, 45.5], [-73.15, 46], [-72.55, 46.33], [-71.9, 46.6], [-71.2, 46.82], [-70.4, 47.2]] } // the stretch the data leaves out
{
  const lines = (g) => (g.type === 'LineString' ? [g.coordinates] : g.coordinates), all = read('ne_10m_rivers_lake_centerlines.geojson').features.filter((f) => f.geometry), q = 0.02
  const features = Object.entries(RIVERS).map(([id, numbers]) => {
    // The data calls the Paraguay, down to where it joins the Paraná, by the other's name
    const mine = all.filter((f) => numbers.includes(f.properties.rivernum)).flatMap((f) => lines(f.geometry).filter((line) => f.properties.rivernum !== 36 || line[0][1] > -27 === (id === 'paraguay')))
    return make(id, { type: 'MultiLineString', coordinates: [...mine, ...(DRAWN[id] ? [DRAWN[id]] : [])] })
  })
  const small = simplify(presimplify(topology({ all: collect(features) }, 1e6)), 0.004), shapes = {}, points = {}
  for (const { properties: { id }, geometry } of feature(small, small.objects.all).features) {
    const ends = lines(geometry), dots = ends.flat(), middle = geoCentroid(geometry)
    const spot = dots.reduce((a, b) => (geoDistance(a, middle) < geoDistance(b, middle) ? a : b))
    points[id] = [...spot, Math.max(...dots.map((c) => geoDistance(c, spot))) / RAD / 3].map((n) => Math.round(n * 1000) / 1000)
    shapes[id] = ends.map((line) => line.map((c) => c.map((n) => Math.round(n / q))).filter((c, i, r) => !i || c[0] !== r[i - 1][0] || c[1] !== r[i - 1][1])).filter((line) => line.length > 1)
      .map((line) => line.flatMap(([x, y], i) => (i ? [x - line[i - 1][0], y - line[i - 1][1]] : [x, y])))
  }
  const text = JSON.stringify({ q, view: [10, 20, 90, 90], lines: true, points, shapes, land: {} })
  writeFileSync(join(to, 'rivers.json'), text + '\n')
  console.log('rivers', Object.keys(shapes).length, `${Math.round(text.length / 1024)} KB`)
}
/* ---- the neighbours of a country, printed too as the table in public/places/sets.js ---- */
const ISLANDS = new Set(['IDN', 'MYS']) // the map takes in all of these, not only the largest part
const MISSED = [['BWA', 'ZMB'], ['ISR', 'SYR']] // a border of 150 metres, and the one the Golan Heights hide
{
  const t = topology({ all: collect(world) }, 1e6), beside = neighbors(t.objects.all.geometries), table = {}
  world.forEach((f, i) => { table[f.properties.id] = new Set(beside[i].map((j) => world[j].properties.id).filter((id) => id[0] !== '_')) })
  for (const [a, b] of MISSED) { table[a].add(b); table[b].add(a) }
  const chosen = Object.entries(table).filter(([id, all]) => id[0] !== '_' && !['GUF', 'KOS', 'PSX', 'SAH'].includes(id) && all.size >= 3).sort(([a], [b]) => (a < b ? -1 : 1))
  for (const [id, all] of chosen) {
    const parts = [...country(id).geometry.coordinates].sort((a, b) => geoArea({ type: 'Polygon', coordinates: b }) - geoArea({ type: 'Polygon', coordinates: a }))
    const view = frame((ISLANDS.has(id) ? parts : [parts[0]]).flatMap((p) => p[0]), 1.5), ids = [id, ...all]
    draw(`borders/${id}`, { view, home: id, features: ids.map(country), near: beyond(view, ids) })
  }
  console.log(chosen.map(([id, all]) => `  ${id}: '${[...all].sort().join(' ')}',`).join('\n'))
}
