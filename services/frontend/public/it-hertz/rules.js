/* RULES. What It Hertz asks and how it rates, with nothing about the screen or the sound. All pitches are whole Hz.
   Hertz.round(range, count, random)  [{ target, start }, ...]: each pitch to remember, and where its slider begins
   Hertz.daily(day, random)           the round everyone gets on that day. random is Menu.random
   Hertz.off(target, guess)           how many Hz apart they are
   Hertz.rate(off)                    100 for none, then 12.5 less each time 1 + off doubles, so 0 from 255 Hz
   Hertz.score(pairs)                 a round's rating: the average for its [target, guess] pairs, as a whole number
   Hertz.band(off)                    which row of BANDS a pitch belongs to. They double in the same way */
window.Hertz = (() => {
  const RANGES = { low: ['Low', 110, 330], middle: ['Middle', 220, 880], high: ['High', 660, 1760], wide: ['Wide', 110, 1760] };
  const BANDS = [[0, '0', 'Spot on'], [3, '1–3', 'So close it hertz'], [7, '4–7', 'Sharp ears'], [15, '8–15', 'Pretty close'], [31, '16–31', 'In the area'], [63, '32–63', 'A bit off'], [Infinity, '64+', 'That one hertz']];
  const DAILY = { range: 'middle', wait: 3, count: 5 };
  const off = (target, guess) => Math.abs(target - guess), rate = hz => Math.max(0, 100 - 12.5 * Math.log2(1 + hz));
  function round(range, count, random) {
    const [, low, high] = RANGES[range], size = high - low, far = (a, b) => Math.abs(a - b) >= size * .12;
    const list = [];
    while (list.length < count) {
      const target = low + Math.round(size * (.04 + random() * .92)); // never so near an end that the slider's stop gives it away
      if (list.length && !far(target, list.at(-1).target)) continue;
      let start; do start = low + Math.round(random() * size); while (!far(start, target));
      list.push({ target, start });
    }
    return list;
  }
  return {
    RANGES, BANDS, DAILY, WAITS: [1, 3, 5, 10], COUNTS: [3, 5, 10],
    round, off, rate,
    daily: (day, random) => round(DAILY.range, DAILY.count, random('it-hertz/' + day)),
    score: pairs => Math.round(pairs.reduce((sum, [target, guess]) => sum + rate(off(target, guess)), 0) / pairs.length),
    band: hz => BANDS.findIndex(([most]) => hz <= most),
  };
})();
