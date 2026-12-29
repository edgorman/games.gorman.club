/* BOOSTER. The rules and flight of Booster Catch, with no drawing, so tests can fly it.
   Metres, seconds and radians. x is 0 at the centre of the target, y is 0 at its surface, and a lean above 0 is to the right.
   Any change to plan() or the flight alters every daily, past ones too.

   Booster.plan(random, level, target)  a flight's conditions, from repeatable random numbers
   Booster.start(plan)                  the state at the start, plain data that can be saved
   Booster.step(state, input)           moves one STEP on. input is { aim, burn }: aim is the lean to hold, or null for none, and
                                        burn is how many engines' thrust, 0 or MIN to MAX
   state.end                            once it is over: { how, points, gentle, centre, spare, speed, off, lean } */
window.Booster = (() => {
  const STEP = 1 / 60, G = 9.81;
  const TALL = 46, WIDE = 5, HALF = TALL / 2;
  const ENGINE = 14.5;                        // what one engine gives an empty booster, in m/s²
  const TANK = 0.35;                          // a full tank's weight, next to an empty booster
  const DRAG = 5.8e-4, FINS = 1e-3;
  const MIN = 0.4, MAX = 3;                   // an engine can't burn at less than this share of its thrust, and there are three
  const ARMS = 88, PINS = 40;                 // the height of the tower's arms, and of the pins they hold on the booster
  const TOWER = { left: 17, right: 29, top: 124 };
  const SOFT = { down: 8, side: 4, lean: 0.14 };
  const LEVELS = {
    easy: { fuel: 44, wind: 5, away: 160, rights: true },
    normal: { fuel: 32, wind: 12, away: 280, rights: true },
    hard: { fuel: 26, wind: 20, away: 380, rights: false },
  };
  const TARGETS = { pad: { half: 32 }, ship: { half: 28 }, tower: { half: 9 } };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function plan(random, level = 'normal', target = 'any') {
    const L = LEVELS[level], between = (lo, hi) => lo + random() * (hi - lo), side = random() < .5 ? -1 : 1;
    const picked = ['pad', 'ship', 'tower'][Math.floor(random() * 3)];
    const goal = target === 'any' ? picked : target;
    const x = (goal === 'tower' ? -1 : side) * between(.35, 1) * L.away; // the tower's open side is on the left
    return {
      level, target: goal, x, y: between(1700, 2000),
      vx: between(-28, 28), vy: -between(70, 100),
      lean: (random() < .5 ? -1 : 1) * between(1.2, 1.75), // on its side, so it has to be swung engines first
      wind: (random() < .5 ? -1 : 1) * between(.15, 1) * L.wind, gust: between(0, 6.28),
      swell: between(.8, 2), roll: between(0, 6.28),
      hour: random(),                                      // for the sky only
    };
  }
  const start = p => ({ plan: p, t: 0, x: p.x, y: p.y, vx: p.vx, vy: p.vy, a: p.lean, w: 0, one: 0, fuel: LEVELS[p.level].fuel, end: null });

  // The deck of a ship rides the swell. Everything else stands still.
  const deck = s => s.plan.target === 'ship' ? s.plan.swell * Math.sin(s.t * .9 + s.plan.roll) : 0;
  const deckSpeed = s => s.plan.target === 'ship' ? s.plan.swell * .9 * Math.cos(s.t * .9 + s.plan.roll) : 0;
  const windAt = s => s.plan.wind * (.45 + .55 * clamp(s.y / 900, 0, 1)) * (1 + .3 * Math.sin(s.t * .7 + s.plan.gust));
  const weight = s => 1 + TANK * s.fuel / LEVELS[s.plan.level].fuel;
  // A point on the booster's centre line, so many metres up from its engines.
  const along = (s, up) => [s.x + (up - HALF) * Math.sin(s.a), s.y + (up - HALF) * Math.cos(s.a)];
  const height = s => Math.min(along(s, 0)[1], along(s, TALL)[1]) - Math.abs(Math.sin(s.a)) * WIDE / 2 - deck(s);
  // How much height a full burn started now would need, for the marker beside the height.
  const stopping = s => { const v = Math.max(0, -s.vy); return v * v / 2 / (3 * ENGINE / weight(s) - G) + v * .25; };

  function finish(s, how) {
    const ok = how === 'landed' || how === 'caught', off = Math.abs(s.x), lean = Math.abs(s.a);
    const down = Math.abs(s.vy - deckSpeed(s)), speed = Math.hypot(s.vx, down), half = TARGETS[s.plan.target].half;
    const gentle = ok ? Math.round(300 * (1 - clamp((speed - 1) / 8, 0, 1)) + 100 * (1 - clamp(lean / SOFT.lean, 0, 1))) : 0;
    const centre = ok ? Math.round(400 * (1 - clamp((off - 1) / (half - 1), 0, 1))) : 0;
    const left = s.fuel / LEVELS[s.plan.level].fuel, spare = ok ? Math.round(200 * clamp(left / .4, 0, 1)) : 0;
    s.end = { how, points: gentle + centre + spare, gentle, centre, spare, speed, off, lean, left };
    if (ok) { s.vx = s.vy = s.w = 0; s.one = 0; }
  }
  const soft = s => Math.abs(s.vy - deckSpeed(s)) <= SOFT.down && Math.abs(s.vx) <= SOFT.side;

  function check(s, before) {
    const { target } = s.plan, half = TARGETS[target].half, low = height(s), upright = Math.cos(s.a) > 0;
    if (target === 'tower') {
      const pins = along(s, PINS)[1];
      if (before > ARMS && pins <= ARMS && Math.abs(s.x) <= half && upright) return finish(s, !soft(s) ? 'fast' : Math.abs(s.a) > SOFT.lean ? 'leaning' : 'caught');
      for (const up of [0, HALF, TALL]) {
        const [x, y] = along(s, up);
        if (y < TOWER.top && x + WIDE / 2 > TOWER.left && x - WIDE / 2 < TOWER.right) return finish(s, 'tower');
      }
      if (low <= 0) finish(s, 'missed');
    } else if (Math.abs(s.x) <= half) {
      if (low <= 0 && low > -9) finish(s, !soft(s) ? 'fast' : Math.abs(s.a) > SOFT.lean ? 'leaning' : 'landed');
      else if (low <= -9) finish(s, 'missed');
    } else if (low <= (target === 'ship' ? -9 : 0)) finish(s, 'missed');
    if (!s.end && (Math.abs(s.x) > 1600 || s.y > 3000)) finish(s, 'lost');
  }

  function step(s, input) {
    if (s.end) return s;
    const L = LEVELS[s.plan.level], burn = s.fuel > 0 && input.burn > 0 ? clamp(input.burn, MIN, MAX) : 0, pins = along(s, PINS)[1];
    s.t += STEP;
    s.one += clamp(burn - s.one, -STEP * 14, STEP * 14); // engines take a moment to light and to stop
    s.fuel = Math.max(0, s.fuel - s.one * STEP);
    const wind = windAt(s), rx = s.vx - wind, speed = Math.hypot(rx, s.vy), push = s.one * ENGINE / weight(s);
    const fins = FINS * s.vy * s.vy * Math.sin(clamp(s.a, -.6, .6)) * (s.vy < 0 ? 1 : 0);
    s.vx += (push * Math.sin(s.a) - DRAG * speed * rx + fins) * STEP;
    s.vy += (push * Math.cos(s.a) - DRAG * speed * s.vy - G) * STEP;
    const grip = .9 + .35 * Math.min(1, s.one) + .5 * Math.min(1, speed / 130);
    if (L.rights || input.aim !== null) s.w += clamp(((input.aim ?? 0) - s.a) * 5 - s.w * 3.6, -grip, grip) * STEP;
    else s.w -= s.w * .5 * STEP;
    s.a += s.w * STEP; s.x += s.vx * STEP; s.y += s.vy * STEP;
    check(s, pins);
    return s;
  }
  return { STEP, G, MIN, MAX, TALL, WIDE, ARMS, PINS, TOWER, SOFT, LEVELS, TARGETS, plan, start, step, deck, height, along, windAt, stopping };
})();
