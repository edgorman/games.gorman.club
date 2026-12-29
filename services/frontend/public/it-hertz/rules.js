/* RULES. What It Hertz asks and how it scores, with nothing about the screen or the sound. All pitches are whole Hz.
   Hertz.round(range, random)   { target, start }: the pitch to remember, and where the slider begins
   Hertz.daily(day, random)     the round everyone gets on that day. random is Menu.random
   Hertz.off(target, guess)     the score: how many Hz apart they are. Lower is better
   Hertz.band(off)              which row of BANDS a score belongs to */
window.Hertz = (() => {
  const RANGES = { low: ['Low', 110, 330], middle: ['Middle', 220, 880], high: ['High', 660, 1760], wide: ['Wide', 110, 1760] };
  const BANDS = [[0, '0', 'Spot on'], [3, '1–3', 'So close it hertz'], [10, '4–10', 'Sharp ears'], [25, '11–25', 'Pretty close'], [50, '26–50', 'In the area'], [Infinity, '51+', 'That one hertz']];
  function round(range, random) {
    const [, low, high] = RANGES[range], size = high - low, any = () => low + Math.round(random() * size);
    const target = low + Math.round(size * (.04 + random() * .92)); // never so near an end that the slider's stop gives it away
    let start = any();
    while (Math.abs(start - target) < size * .12) start = any();
    return { target, start };
  }
  return {
    RANGES, BANDS, WAITS: [1, 3, 5, 10], DAILY: { range: 'middle', wait: 3 },
    round,
    daily: (day, random) => round('middle', random('it-hertz/' + day)),
    off: (target, guess) => Math.abs(target - guess),
    band: off => BANDS.findIndex(([most]) => off <= most),
  };
})();
