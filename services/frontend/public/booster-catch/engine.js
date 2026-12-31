/* BOOSTER. The rules and flight of Booster Catch, with no drawing, so tests can fly it.
   Metres, seconds and radians. x is 0 at the centre of the pad, y is 0 at its surface, and a lean above 0 is to the right.
   Any change to plan() or the flight alters every daily, past ones too.

   Booster.plan(random, level, biome)   a flight's conditions, from repeatable random numbers
   Booster.start(plan)                  the state at the start, plain data that can be saved
   Booster.guide(state)                 the lean whose burn takes off the sideways speed over the pad: 0 once above it and falling straight
   Booster.wedge(state)                 { best, lo, hi }: the guide's lean, and the drags either side of it that follow it.
                                        On a level with no wedge all three are 0, so a drag is the lean
   Booster.steer(angle, wedge)          the lean to hold for a drag at this angle from straight down
   Booster.brake(state)                 how many engines' thrust, held from here, touches down within the level's limit, or 0 while it is too soon to burn
   Booster.step(state, input)           moves one STEP on. input is { aim, burn }: aim is the lean to hold, or null for none, and
                                        burn is how many engines' thrust, 0 or MIN to MAX. The engines swivel towards aim
   state.tilt                           which way the thrust pushes, as a lean
   state.end                            once it is over: { how, points, gentle, centre, spare, speed, off, lean } */
window.Booster = (() => {
  const STEP = 1 / 60, G = 9.81;
  const TALL = 46, WIDE = 5, HALF = TALL / 2;
  const ENGINE = 14.5;                        // what one engine gives an empty booster, in m/s²
  const TANK = 0.35;                          // a full tank's weight, next to an empty booster
  const DRAG = 5.8e-4, FINS = 1e-3;
  const MIN = 0.4, MAX = 3;                   // an engine can't burn at less than this share of its thrust, and there are three
  const PAD = 32;                             // from the middle of the pad to its edge
  const FAST = 60, HIGH = 650;                // above this speed and this height it stays in line with its path
  const MARGIN = Math.PI / 12;                // a drag within this angle of the guide's, either side, follows the guide
  const WIDEST = Math.PI * 5 / 12;            // over the pad the wedge opens out to its edges, but no further than this either side of straight down
  const GIMBAL = Math.PI / 6;                 // how far the engines swivel to push where they are aimed while the booster still turns
  const GUIDE = .44;                          // the most the guide leans, in radians
  const LIGHT = 1.3;                          // how many engines' thrust brake() has to need before it says to light them, high up
  const SAFE = .6;                            // brake() aims to touch down at this share of the level's limit
  // down and side are the fastest it can touch down, in m/s, and leaning more than tip it falls over.
  // wedge: drags near the guide's lean follow it. line: the page draws brake()'s thrust.
  const LEVELS = {
    easy: { fuel: 56, wind: 2, away: 100, rights: true, down: 20, side: 10, tip: .26, wedge: true, line: true },
    normal: { fuel: 32, wind: 12, away: 280, rights: true, down: 15, side: 10, tip: .14, wedge: true },
    hard: { fuel: 30, wind: 18, away: 300, rights: false, down: 10, side: 10, tip: .14 },
  };
  const BIOMES = ['sea', 'coast', 'desert', 'forest', 'snow', 'canyon', 'volcano']; // the pad at sea is a ship's deck
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function plan(random, level = 'normal', biome = 'any') {
    const L = LEVELS[level], between = (lo, hi) => lo + random() * (hi - lo), side = () => random() < .5 ? -1 : 1;
    const picked = BIOMES[Math.floor(random() * BIOMES.length)], angle = side() * between(.45, 1), speed = between(180, 205);
    const p = {
      level, biome: biome === 'any' ? picked : biome, x: 0, y: between(2350, 2650),
      vx: Math.sin(angle) * speed, vy: -Math.cos(angle) * speed, lean: -angle, // engines first, in line with its path
      wind: side() * between(.15, 1) * L.wind, gust: between(0, 6.28),
      swell: between(.8, 2), roll: between(0, 6.28),
      hour: random(),                                                          // for the sky only
    };
    const miss = side() * between(.35, 1) * L.away, coast = start(p); // how far from the pad it would hit if nobody flew it
    while (!coast.end) step(coast, { aim: null, burn: 0 });
    p.x = miss - coast.x;
    return p;
  }
  const start = p => ({ plan: p, t: 0, x: p.x, y: p.y, vx: p.vx, vy: p.vy, a: p.lean, w: 0, tilt: p.lean, one: 0, fuel: LEVELS[p.level].fuel, end: null });

  // The deck of a ship rides the swell. Everything else stands still.
  const deck = s => s.plan.biome === 'sea' ? s.plan.swell * Math.sin(s.t * .9 + s.plan.roll) : 0;
  const deckSpeed = s => s.plan.biome === 'sea' ? s.plan.swell * .9 * Math.cos(s.t * .9 + s.plan.roll) : 0;
  const windAt = s => s.plan.wind * (.45 + .55 * clamp(s.y / 900, 0, 1)) * (1 + .3 * Math.sin(s.t * .7 + s.plan.gust));
  const weight = s => 1 + TANK * s.fuel / LEVELS[s.plan.level].fuel;
  // A point on the booster's centre line, so many metres up from its engines.
  const along = (s, up) => [s.x + (up - HALF) * Math.sin(s.a), s.y + (up - HALF) * Math.cos(s.a)];
  const height = s => Math.min(along(s, 0)[1], along(s, TALL)[1]) - Math.abs(Math.sin(s.a)) * WIDE / 2 - deck(s);
  // How much height a full burn started now would need, for the marker beside the height.
  const stopping = s => { const v = Math.max(0, -s.vy); return v * v / 2 / (3 * ENGINE / weight(s) - G) + v * .25; };

  function finish(s, how) {
    const ok = how === 'landed', off = Math.abs(s.x), lean = Math.abs(s.a);
    const down = Math.abs(s.vy - deckSpeed(s)), speed = Math.hypot(s.vx, down);
    const gentle = ok ? Math.round(300 * (1 - clamp((speed - 1) / LEVELS[s.plan.level].down, 0, 1)) + 100 * (1 - clamp(lean / LEVELS[s.plan.level].tip, 0, 1))) : 0;
    const centre = ok ? Math.round(400 * (1 - clamp((off - 1) / (PAD - 1), 0, 1))) : 0;
    const left = s.fuel / LEVELS[s.plan.level].fuel, spare = ok ? Math.round(200 * clamp(left / .4, 0, 1)) : 0;
    s.end = { how, points: ok ? Math.max(1, gentle + centre + spare) : 0, // 0 always means a crash
      gentle, centre, spare, speed, off, lean, left };
    if (ok) { s.vx = s.vy = s.w = 0; s.one = 0; }
  }
  const soft = s => Math.abs(s.vy - deckSpeed(s)) <= LEVELS[s.plan.level].down && Math.abs(s.vx) <= LEVELS[s.plan.level].side;

  function check(s) {
    const low = height(s), sea = s.plan.biome === 'sea';
    if (Math.abs(s.x) <= PAD && low <= 0) finish(s, low < -9 ? 'missed' : !soft(s) ? 'fast' : low < -1 ? 'missed' : // drifted in under the deck of the ship
      Math.abs(s.a) > LEVELS[s.plan.level].tip ? 'leaning' : 'landed');
    else if (low <= (sea ? -9 : 0)) finish(s, 'missed');
    else if (Math.abs(s.x) > 3500 || s.y > 3600) finish(s, 'lost');
  }

  function guide(s) {
    const h = Math.max(0, height(s)), off = -s.x - s.vx * .9, far = Math.abs(off), low = clamp((h - 100) / 200, 0, 1); // 0 near the ground, 1 high up
    const near = Math.sign(off) * Math.min(38, Math.sqrt(.44 * far), far * .35), high = clamp(-s.x / Math.max(3, h / Math.max(-s.vy, 40) * .8), -130, 130);
    const most = GUIDE * clamp(.12 + h / 90, 0, 1); // nearly upright by the time it lands
    return clamp((near + (high - near) * low - s.vx) * .045, -most, most);
  }
  function wedge(s) {
    if (!LEVELS[s.plan.level].wedge) return { best: 0, lo: 0, hi: 0 };
    const best = guide(s), h = Math.max(.1, height(s)), over = clamp((PAD - Math.abs(s.x)) / 8, 0, 1); // opens over the first 8 m of pad
    const edge = way => Math.min(WIDEST, Math.atan2(PAD + way * s.x, h)); // flames that reach the right edge need a lean to the left
    const lo = best - MARGIN, hi = best + MARGIN;
    return { best, lo: lo + (Math.min(lo, -edge(-1)) - lo) * over, hi: hi + (Math.max(hi, edge(1)) - hi) * over };
  }
  // The guide's lean inside the wedge, then smoothly out to a quarter turn, so leaving it never jerks.
  function steer(angle, { best, lo, hi }) {
    if (angle >= lo && angle <= hi) return best;
    const side = angle > hi ? 1 : -1, end = side * Math.PI / 2, from = side > 0 ? hi : lo;
    return best + clamp((angle - from) / (end - from), 0, 1) * (end - best);
  }
  function brake(s) {
    const fall = deckSpeed(s) - s.vy, end = LEVELS[s.plan.level].down * SAFE, air = DRAG * s.vy * Math.abs(s.vy) / 2; // the air helps less as it slows, so half of it counts
    const need = (G + air + (fall * Math.abs(fall) - end * end) / 2 / Math.max(3, height(s))) * weight(s) / ENGINE / Math.cos(guide(s));
    return need < MIN || need < LIGHT && s.one < .1 && height(s) > 150 ? 0 : need; // burning sooner runs the tank dry
  }

  function step(s, input) {
    if (s.end) return s;
    const L = LEVELS[s.plan.level], burn = s.fuel > 0 && input.burn > 0 ? clamp(input.burn, MIN, MAX) : 0;
    s.t += STEP;
    s.one += clamp(burn - s.one, -STEP * 14, STEP * 14); // engines take a moment to light and to stop
    s.fuel = Math.max(0, s.fuel - s.one * STEP);
    const wind = windAt(s), rx = s.vx - wind, speed = Math.hypot(rx, s.vy), push = s.one * ENGINE / weight(s);
    const path = Math.atan2(-s.vx, -s.vy), hold = clamp((speed - FAST) / 20, 0, 1) * clamp((height(s) - HIGH) / 60, 0, 1);
    // held in line with its path, the air slows it sideways less than its lean alone would, so it keeps coming in at an angle
    const fins = FINS * s.vy * s.vy * Math.sin(clamp(s.a - path * hold * .5, -.6, .6)) * (s.vy < 0 ? 1 : 0);
    const rest = L.rights ? path * hold : path; // where it turns to with nobody steering
    const aim = input.aim ?? (L.rights && hold === 0 ? 0 : s.a);
    s.tilt = s.a + clamp(aim - s.a, -GIMBAL, GIMBAL);
    s.vx += (push * Math.sin(s.tilt) - DRAG * speed * rx + fins) * STEP;
    s.vy += (push * Math.cos(s.tilt) - DRAG * speed * s.vy - G) * STEP;
    const grip = .9 + .35 * Math.min(1, s.one) + .5 * Math.min(1, speed / 130);
    if (L.rights || input.aim !== null || hold > .5) s.w += clamp(((input.aim ?? rest) - s.a) * 5 - s.w * 3.6, -grip, grip) * STEP;
    else s.w -= s.w * .5 * STEP;
    s.a += s.w * STEP; s.x += s.vx * STEP; s.y += s.vy * STEP;
    check(s);
    return s;
  }
  return { STEP, G, MIN, MAX, TALL, PAD, FAST, HIGH, MARGIN, WIDEST, GIMBAL, LEVELS, BIOMES, plan, start, guide, wedge, steer, brake, step, deck, deckSpeed, height, along, windAt, stopping };
})();
