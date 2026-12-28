/**
 * The weather over a course: typical of England at that time of year, never a forecast. Only the look changes; the wind and
 * the ball don't. Pure rules, drawn by the scene in index.html.
 */
window.Weather = (() => {
  // England, 1991-2020, January first: days with 1 mm of rain, hours of sunshine and days of air frost.
  // https://www.metoffice.gov.uk/research/climate/maps-and-data/location-specific-long-term-averages/gcqrrjbhr
  const WET = [13.1, 11.1, 10.3, 10, 9.6, 10, 10.3, 10.9, 10.1, 12.6, 13.7, 13.5]
  const SUN = [55, 78, 117, 164, 199, 188, 196, 181, 141, 103, 65, 51]
  const FROST = [10.1, 9.6, 6.3, 3, 0.6, 0, 0, 0, 0, 1.1, 4.5, 9.9]
  // Estimates, because the table above has neither: days of snow (some of the wet ones) and of lasting fog.
  const SNOW = [2, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1]
  const FOG = [3, 2, 1, 1, 0, 0, 0, 0, 1, 2, 3, 3]
  const DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  const LIGHT = [257, 278, 367, 415, 484, 497, 500, 453, 381, 331, 266, 243] // hours of daylight at 53 degrees north
  const WORDS = { sun: 'sunshine', cloud: 'cloudy', rain: 'rain', snow: 'snow', fog: 'fog', frost: 'a frosty start' }

  /** A fair number from 0 to 1 for each seed and turn, the same in every browser. */
  function draw(seed, turn) {
    let n = Math.imul(seed ^ 0x5bf03635, 2654435761) + Math.imul(turn + 1, 1597334677)
    n = Math.imul(n ^ (n >>> 15), 2246822519)
    n = Math.imul(n ^ (n >>> 13), 3266489917)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }

  /** The weather for course number `seed` in `month` (0 is January). */
  function on(month, seed) {
    const chance = (days) => days[month] / DAYS[month]
    let kind
    if (draw(seed, 0) < chance(WET)) kind = draw(seed, 1) < SNOW[month] / WET[month] ? 'snow' : 'rain'
    else if (draw(seed, 2) < chance(FOG)) kind = 'fog'
    else if (draw(seed, 3) < chance(FROST)) kind = 'frost'
    else kind = draw(seed, 4) < (SUN[month] / LIGHT[month]) * 1.7 ? 'sun' : 'cloud' // dry days get more than their share of the sun
    return { kind, month, words: WORDS[kind] }
  }

  return { on }
})()
