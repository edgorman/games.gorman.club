/* A globe on a canvas, with no words on it. Maps are drawn by scripts/places-maps.mjs, whose top describes them.

   const g = Globe(canvas, { colours, tap, drawn, still })   colours() gives the palette. tap(id) hears about a press on a place, or null for
                        nothing. drawn() runs after each new picture. still: it can't be turned by hand
   g.world(map)         every country, for the parts of the globe that no answer covers
   g.show(map, state)   the places to name, or null for a plain globe. state(id) is '', 'got', 'missed' or 'about'
   g.room(box)          the part of the canvas that nothing covers: { top, right, bottom, left } in pixels from its edges
   g.space() g.home()   fly out to the whole globe, which turns, or in to the view of the places
   g.name(id)           a place has been named: fly there, light it up, and come back a moment later
   g.reveal(ids)        colour in the places that were missed, one after another
   g.party()            every place has been named
   g.goto(id)           fly to a place and stay
   g.at(id)             where a place is on the canvas, as [x, y], or null round the back
   g.shown              are there places on it?
   g.hold()             stop where it is
   g.from(g.cam)        start where another globe is
   g.moved              has the player turned the globe away from its view?
   g.draw(now)          called for every frame by the page. It does nothing when nothing has changed */
window.Globe = (canvas, { colours, tap = () => {}, drawn = () => {}, still = false }) => {
  const RAD = Math.PI / 180, SMALL = 6, STAY = 1500, CELL = 30; // px, ms, and the degrees at which wide places are cut
  const c = canvas.getContext('2d'), calm = matchMedia('(prefers-reduced-motion:reduce)');
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n)), ease = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
  let world = [], hidden = new Set(), group = null, state = () => '', born = 0;
  let w = 0, h = 0, dpr = 1, room = { top: 0, right: 0, bottom: 0, left: 0 }, dirty = true, last = 0;
  let cam = { lon: -30, lat: 18, r: 120 }, flight = null, base = null, backAt = 0, spin = true, resting = 0, push = null; // cam.r is degrees from the middle to the edge of the room
  const lit = new Map(), waves = []; // lit: when each place last changed

  /* ---- places as arrows from the middle of the globe ---- */
  const arrow = (lon, lat) => { const p = lat * RAD, l = lon * RAD; return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)]; };
  function ring(steps, q, open) { // open: a line, whose end doesn't join its start
    const flat = [], round = []; let x = 0, y = 0;
    for (let i = 0; i < steps.length; i += 2) { x += steps[i]; y += steps[i + 1]; flat.push([x * q, y * q]); }
    const cut = (a, b) => a[0] === b[0] && Math.abs(a[0] / CELL - Math.round(a[0] / CELL)) < 1e-6 || a[1] === b[1] && Math.abs(a[1] / CELL - Math.round(a[1] / CELL)) < 1e-6;
    // x, y, z and whether a line is drawn to here. Long sides follow the parallels, so they get points on the way.
    flat.forEach((b, i) => {
      if (open && !i) return round.push(...arrow(...b), 0);
      const a = flat[(i || flat.length) - 1], n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / 2), line = cut(a, b) ? 0 : 1;
      for (let k = 1; k <= n; k++) round.push(...arrow(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n), line);
    });
    const mid = [0, 0, 0]; for (let i = 0; i < round.length; i += 4) { mid[0] += round[i]; mid[1] += round[i + 1]; mid[2] += round[i + 2]; }
    const size = Math.hypot(...mid) || 1; mid.forEach((n, i) => { mid[i] = n / size; });
    let far = 1; for (let i = 0; i < round.length; i += 4) far = Math.min(far, mid[0] * round[i] + mid[1] * round[i + 1] + mid[2] * round[i + 2]);
    return { flat, at: new Float64Array(round), mid, reach: Math.acos(clamp(far, -1, 1)) };
  }
  const shapes = (map, all) => Object.entries(all || {}).map(([id, rings]) => ({ id, rings: rings.map(r => ring(r, map.q, map.lines)) }));

  /* ---- the camera ---- */
  const free = () => ({ x: (room.left + w - room.right) / 2, y: (room.top + h - room.bottom) / 2, w: Math.max(60, w - room.left - room.right), h: Math.max(60, h - room.top - room.bottom) });
  const px = r => Math.min(free().w, free().h) / 2 / (r >= 90 ? r / 90 : Math.sin(r * RAD)); // the globe's radius on the screen
  function fit([lon, lat, across, up]) { // the r at which a view just fits the room
    const f = free(), need = across >= 90 ? Math.min(f.w, f.h) / 2 * .93 : Math.min(f.w / 2 / Math.sin(across * RAD), f.h / 2 / Math.sin(up * RAD)), ratio = Math.min(f.w, f.h) / 2 / need;
    return { lon, lat, r: ratio >= 1 ? ratio * 90 : Math.asin(ratio) / RAD };
  }
  function fly(to, ms = 1000) {
    push = null; if (calm.matches || !w) { cam = { ...cam, ...to }; flight = null; dirty = true; return; }
    const turn = ((to.lon - cam.lon + 540) % 360 + 360) % 360 - 180, a = arrow(cam.lon, cam.lat), b = arrow(to.lon, to.lat);
    const apart = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)) / RAD;
    // Pull back on the way to somewhere out of sight.
    flight = { from: { ...cam }, to, turn, lift: clamp(Math.log(Math.max(1, apart / Math.max(cam.r, to.r))), 0, 1.2), at: performance.now(), ms: ms * (1 + Math.min(1, apart / 90) * .5) };
  }
  const whole = () => group.view[2] >= 90, overview = () => base || (group ? { ...fit(group.view), ...(whole() ? { lon: cam.lon } : {}) } : { ...cam, lat: 18, r: 100 });
  const dot = () => SMALL * clamp(k * group.view[2] * RAD / 150, .5, 1); // smaller dots on a smaller map, so that they don't cover it
  const place = id => { const [lon, lat, r] = group.points[id], all = overview().r; return { lon, lat, r: clamp(r * 6, all * (free().h < 380 ? .75 : .42), all * .85) }; }; // in a short space it hardly zooms, so the rest stays in view

  /* ---- drawing ---- */
  let sin0, cos0, sinL, cosL, k, cx, cy, seen;
  const put = v => { const a = v[0] * cosL + v[1] * sinL; return [cx + k * (v[1] * cosL - v[0] * sinL), cy - k * (cos0 * v[2] - sin0 * a), sin0 * v[2] + cos0 * a]; };
  const inView = r => { const a = r.mid[0] * cosL + r.mid[1] * sinL; return Math.acos(clamp(sin0 * r.mid[2] + cos0 * a, -1, 1)) - r.reach < seen; };
  function trace(fill, line, rings) {
    for (const r of rings) {
      if (!inView(r)) continue;
      const { at } = r; let started = false, pen = false, lx = 0, ly = 0;
      for (let i = 0; i < at.length; i += 4) {
        const a = at[i] * cosL + at[i + 1] * sinL, z = sin0 * at[i + 2] + cos0 * a; let x = at[i + 1] * cosL - at[i] * sinL, y = cos0 * at[i + 2] - sin0 * a;
        if (z < 0) { const d = Math.hypot(x, y) || 1; x /= d; y /= d; } // round the back: slide it to the edge
        x = cx + k * x; y = cy - k * y;
        if (started && Math.abs(x - lx) + Math.abs(y - ly) < .8 && z >= 0) continue;
        if (started) fill.lineTo(x, y); else { fill.moveTo(x, y); started = true; }
        if (line) { if (z < 0) pen = false; else if (pen && at[i + 3]) line.lineTo(x, y); else { line.moveTo(x, y); pen = true; } }
        lx = x; ly = y;
      }
      if (started) fill.closePath();
      if (line && pen && at[3]) { const [x, y, z] = put([at[0], at[1], at[2]]); if (z > 0) line.lineTo(x, y); }
    }
  }
  const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');

  function draw(now) {
    const ow = canvas.clientWidth, oh = canvas.clientHeight; if (!ow || !oh) { last = 0; return; }
    const ratio = Math.min(2, devicePixelRatio || 1);
    if (ow !== w || oh !== h || ratio !== dpr) { w = ow; h = oh; dpr = ratio; canvas.width = w * dpr; canvas.height = h * dpr; if (home && !flight) cam = { ...cam, ...overview() }; dirty = true; }
    const gone = last ? Math.min(60, now - last) : 16; last = now;
    if (flight) {
      const t = clamp((now - flight.at) / flight.ms, 0, 1), e = ease(t), { from, to, turn, lift } = flight;
      cam = { lon: from.lon + turn * e, lat: from.lat + (to.lat - from.lat) * e, r: Math.exp(Math.log(from.r) * (1 - e) + Math.log(to.r) * e + lift * Math.sin(Math.PI * t)) };
      if (t === 1) flight = null; dirty = true;
    } else if (push) {
      cam.lon += push.lon * gone; cam.lat = clamp(cam.lat + push.lat * gone, -85, 85); push.lon *= .94 ** (gone / 16); push.lat *= .94 ** (gone / 16); dirty = true;
      if (Math.hypot(push.lon, push.lat) * k < .001) push = null;
      base = { ...cam };
    } else if (spin && !fingers.size && now > resting && !calm.matches) { cam.lon += gone * .006; if (base) base = { ...cam }; dirty = true; }
    if (backAt && now > backAt) { backAt = 0; fly(overview(), 1100); }
    if (lit.size) dirty = true;
    if (!dirty) return; dirty = false;

    const f = free(), p = colours(), age = calm.matches ? 1 : clamp((now - born) / 700, 0, 1), line = clamp(.5 + 30 / cam.r / 10, .6, 1.4);
    sin0 = Math.sin(cam.lat * RAD); cos0 = Math.cos(cam.lat * RAD); sinL = Math.sin(cam.lon * RAD); cosL = Math.cos(cam.lon * RAD);
    k = px(cam.r); cx = f.x; cy = f.y;
    const corner = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)); seen = corner < k ? Math.asin(corner / k) : Math.PI / 2;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); c.lineJoin = 'round';
    // the air, the sea and its light
    if (k < corner) { const air = c.createRadialGradient(cx, cy, k * .96, cx, cy, k * 1.18); air.addColorStop(0, p.air); air.addColorStop(1, p.air.slice(0, 7) + '00'); c.fillStyle = air; c.beginPath(); c.arc(cx, cy, k * 1.18, 0, 7); c.fill(); }
    c.save(); c.beginPath(); c.arc(cx, cy, k, 0, 7); c.clip();
    const sea = c.createRadialGradient(cx - k * .35, cy - k * .4, 0, cx, cy, k * 1.05); sea.addColorStop(0, p.shallow); sea.addColorStop(1, p.sea); c.fillStyle = sea; c.fillRect(0, 0, w, h);
    c.beginPath(); // lines of longitude and latitude
    const gap = cam.r > 40 ? 15 : cam.r > 12 ? 10 : 5, wide = Math.min(90, seen / RAD + gap), span = Math.min(180, wide / Math.max(.15, Math.cos(Math.min(85, Math.abs(cam.lat) + Math.min(wide, 60)) * RAD)));
    const way = (steps, at) => { let pen = false; for (let i = 0; i <= steps; i++) { const [x, y, z] = put(arrow(...at(i / steps))); if (z > 0) { if (pen) c.lineTo(x, y); else c.moveTo(x, y); pen = true; } else pen = false; } };
    for (let lon = Math.ceil((cam.lon - span) / gap) * gap; lon <= cam.lon + span; lon += gap) way(30, t => [lon, clamp(cam.lat - wide, -90, 90) * (1 - t) + clamp(cam.lat + wide, -90, 90) * t]);
    for (let lat = Math.max(-75, Math.ceil((cam.lat - wide) / gap) * gap); lat <= Math.min(75, cam.lat + wide); lat += gap) way(60, t => [cam.lon - span + 2 * span * t, lat]);
    c.strokeStyle = p.grid; c.lineWidth = 1; c.stroke();

    const paint = (all, fill, stroke, width) => { const body = new Path2D(), edge = stroke && new Path2D(); for (const s of all) trace(body, edge, s.rings); if (fill) { c.fillStyle = fill; c.fill(body, 'evenodd'); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(edge); } };
    if (group?.over) { // plates lie over sea and land alike, with the coasts drawn on top
      paint(group.places, null); for (const s of group.places) shape(s, now, p, line, age);
      c.globalAlpha = .5; paint(world, null, p.edge, .8); c.globalAlpha = 1;
    } else {
      paint(world.filter(s => !hidden.has(s.id)), p.land);
      if (group) {
        if (age < 1) paint([...group.near, ...group.places], p.land);
        c.globalAlpha = age; for (const s of [...world.filter(s => !hidden.has(s.id)), ...group.near]) paint([s], null, p.border, line * .7); /* one at a time, because one long line is slow */ paint(group.near, p.land, p.border, line * .7); c.globalAlpha = 1;
        for (const s of group.places) if (!state(s.id)) shape(s, now, p, line, age);
        for (const s of group.places) if (state(s.id)) shape(s, now, p, line, age);
      }
    }
    const dusk = c.createRadialGradient(cx - k * .25, cy - k * .3, k * .5, cx, cy, k); dusk.addColorStop(0, p.dusk.slice(0, 7) + '00'); dusk.addColorStop(1, p.dusk); c.fillStyle = dusk; c.fillRect(0, 0, w, h);
    c.restore();
    if (group && !still) marks(now, p, age);
    if (age < 1) dirty = true; // still fading in
    for (const [id, l] of lit) if (now > l.at + 900) lit.delete(id);
    drawn();
  }
  const tint = (id, p) => ({ got: p.got, missed: p.missed, about: p.about })[state(id)] || p.open;
  function shape(s, now, p, line, age) {
    const l = lit.get(s.id), t = l ? clamp((now - l.at) / 900, 0, 1) : 1, on = state(s.id), body = new Path2D(), edge = new Path2D();
    if (!s.rings.some(inView)) return;
    trace(body, edge, s.rings);
    c.save(); c.globalAlpha = age;
    if (t > 0 && t < 1 && on === 'got') { // it lifts off the globe and settles back
      const [x, y] = put(arrow(...group.points[s.id])), up = 1 + Math.min(.1, 6 / (group.points[s.id][2] * RAD * k)) * Math.sin(Math.PI * Math.min(1, t * 1.5)); c.translate(x, y); c.scale(up, up); c.translate(-x, -y);
      c.shadowColor = p.shade; c.shadowBlur = 24 * dpr * (1 - t); c.shadowOffsetY = 10 * dpr * (1 - t);
    }
    const flash = l && now < l.at ? (on === 'got' ? p.got : p.open) : on === 'got' ? mix('#ffffff', p.got, clamp(t * 2, 0, 1)) : mix(p.open, tint(s.id, p), clamp(t * 2.5, 0, 1));
    if (group.lines) {
      const wide = Math.max(1, line); c.lineCap = 'round'; c.lineWidth = wide * (on ? 5.2 : 4.2); c.strokeStyle = on === 'got' || on === 'missed' ? p.seam : p.edge; c.stroke(edge); c.shadowColor = 'transparent';
      c.lineWidth = wide * (on ? 3.4 : 2.4); c.strokeStyle = flash; c.stroke(edge); c.restore(); return;
    }
    c.fillStyle = group.over && !on ? p.open + 'b0' : flash; c.fill(body, 'evenodd'); c.shadowColor = 'transparent';
    c.strokeStyle = on === 'got' || on === 'missed' ? p.seam : p.edge; c.lineWidth = line; c.stroke(edge); c.restore();
  }
  // Spots for places too small to see, arrows to the ones out of view, and the ripples of new answers.
  let arrows = [];
  function marks(now, p, age) {
    const f = free(), left = f.x - f.w / 2, top = f.y - f.h / 2; arrows = []; c.globalAlpha = age;
    for (const [id, [lon, lat, r]] of Object.entries(group.points)) {
      const [x, y, z] = put(arrow(lon, lat)), on = state(id), off = z < .05 || x < left + 2 || x > left + f.w - 2 || y < top + 2 || y > top + f.h - 2;
      if (z > 0 && r * RAD * k < dot() && on !== 'about' && !group.lines) {
        const l = lit.get(id), t = l ? clamp((now - l.at) / 900, 0, 1) : 1; c.beginPath(); c.arc(x, y, dot() * (1 + .8 * Math.sin(Math.PI * t) * (t < 1)), 0, 7);
        c.fillStyle = on ? tint(id, p) : p.open; c.fill(); c.strokeStyle = on ? p.seam : p.edge; c.lineWidth = 1.500; c.stroke();
      }
      if (off && !on && !flight && !backAt && !whole()) {
        const angle = Math.atan2(y - f.y, x - f.x), d = Math.min((f.w / 2 - 18) / Math.abs(Math.cos(angle) || 1e-9), (f.h / 2 - 18) / Math.abs(Math.sin(angle) || 1e-9)), ax = f.x + d * Math.cos(angle), ay = f.y + d * Math.sin(angle);
        if (!arrows.some(a => Math.hypot(a.x - ax, a.y - ay) < 30)) arrows.push({ id, x: ax, y: ay, angle });
      }
    }
    for (const a of arrows) {
      c.save(); c.translate(a.x, a.y); c.beginPath(); c.arc(0, 0, 14, 0, 7); c.fillStyle = p.chip; c.fill(); c.rotate(a.angle);
      c.beginPath(); c.moveTo(-3, -5); c.lineTo(3, 0); c.lineTo(-3, 5); c.strokeStyle = p.mark; c.lineWidth = 2.500; c.lineCap = 'round'; c.stroke(); c.restore();
    }
    c.globalAlpha = 1;
    for (let i = waves.length; i--;) {
      const wave = waves[i], t = (now - wave.at) / 1000; if (t > 1) { waves.splice(i, 1); continue; } if (t < 0) { dirty = true; continue; }
      dirty = true; const [x, y, z] = put(wave.v); if (z < 0) continue;
      c.beginPath(); c.arc(x, y, 8 + 70 * (1 - (1 - t) ** 3), 0, 7); c.strokeStyle = p.got; c.globalAlpha = (1 - t) ** 1.5; c.lineWidth = 3 * (1 - t) + .5; c.stroke(); c.globalAlpha = 1;
    }
  }
  const glow = (id, after = 0) => { const at = performance.now() + after; if (!calm.matches) { lit.set(id, { at }); if (state(id) === 'got') waves.push({ v: arrow(...group.points[id]), at }); } dirty = true; };

  /* ---- turning it by hand ---- */
  const fingers = new Map(); let start = null, from = null, trail = [];
  const local = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const under = (x, y) => { // longitude and latitude, or null off the globe
    const a = (x - cx) / k, b = (cy - y) / k, z = Math.sqrt(1 - a * a - b * b); if (Number.isNaN(z)) return null;
    return [cam.lon + Math.atan2(a, z * cos0 - b * sin0) / RAD, Math.asin(clamp(b * cos0 + z * sin0, -1, 1)) / RAD];
  };
  function find(x, y) {
    if (!group) return null;
    const spots = Object.entries(group.points).map(([id, [lon, lat, r]]) => { const [a, b, z] = put(arrow(lon, lat)); return { id, d: z > 0 ? Math.hypot(a - x, b - y) : 1e9, small: r * RAD * k < dot() }; });
    if (group.lines) { // the nearest river within a finger's reach
      let id = null, best = 16;
      for (const s of group.places) for (const { at } of s.rings) for (let i = 4; i < at.length; i += 4) {
        const [a, b, z] = put([at[i - 4], at[i - 3], at[i - 2]]), [m, n] = put([at[i], at[i + 1], at[i + 2]]); if (z < 0) continue;
        const t = clamp(((x - a) * (m - a) + (y - b) * (n - b)) / ((m - a) ** 2 + (n - b) ** 2 || 1), 0, 1), d = Math.hypot(a + t * (m - a) - x, b + t * (n - b) - y);
        if (d < best) { best = d; id = s.id; }
      }
      return id;
    }
    const near = spots.filter(s => s.small && s.d < 18).sort((a, b) => a.d - b.d)[0]?.id;
    const at = under(x, y); if (!at) return near || null; at[0] = ((at[0] + 540) % 360 + 360) % 360 - 180;
    const inside = ({ flat }) => { let is = false; for (let i = 0, j = flat.length - 1; i < flat.length; j = i++) { const [a, b] = flat[i], [m, n] = flat[j]; if (b > at[1] !== n > at[1] && at[0] < (m - a) * (at[1] - b) / (n - b) + a) is = !is; } return is; };
    const on = group.places.find(s => s.rings.filter(inside).length % 2)?.id;
    return near && (state(near) || !state(on)) ? near : on || null; // a dot not named yet doesn't hide a named place beside it
  }
  const mid = () => { const all = [...fingers.values()]; return [all.reduce((s, q) => s + q[0], 0) / all.length, all.reduce((s, q) => s + q[1], 0) / all.length, all.length > 1 ? Math.hypot(all[0][0] - all[1][0], all[0][1] - all[1][1]) : 0]; };
  const hold = () => { from = mid(); trail = []; };
  const settle = () => { flight = null; backAt = 0; push = null; resting = performance.now() + 6000; };
  const zoom = by => { cam.r = clamp(cam.r / by, .4, 120); base = { ...cam }; dirty = true; };
  canvas.addEventListener('mousedown', e => e.preventDefault()); // the answer box keeps its keyboard
  canvas.addEventListener('pointerdown', e => { if (e.button || still) return; canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, local(e)); if (fingers.size === 1) start = { at: local(e), moved: false }; else start.moved = true; hold(); });
  canvas.addEventListener('pointermove', e => {
    if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, local(e));
    if (!start.moved && Math.hypot(local(e)[0] - start.at[0], local(e)[1] - start.at[1]) < 6) return;
    if (!start.moved) { start.moved = true; settle(); hold(); }
    const now = mid(), dx = now[0] - from[0], dy = now[1] - from[1], turn = { lon: -dx / k / Math.max(.2, cos0) / RAD, lat: dy / k / RAD };
    cam.lon += turn.lon; cam.lat = clamp(cam.lat + turn.lat, -85, 85); if (now[2] && from[2]) zoom(now[2] / from[2]);
    trail.push({ ...turn, at: performance.now() }); from = now; base = { ...cam }; resting = performance.now() + 6000; dirty = true;
  });
  const lift = e => {
    if (!fingers.delete(e.pointerId)) return; if (fingers.size) return hold();
    if (!start.moved) { if (e.type !== 'pointerup') return; const [x, y] = local(e), a = arrows.find(b => Math.hypot(b.x - x, b.y - y) < 24); if (a) { settle(); base = place(a.id); fly(base); return; } return tap(find(x, y)); }
    const now = performance.now(), recent = trail.filter(t => now - t.at < 80); if (recent.length > 1 && !calm.matches) push = { lon: recent.reduce((s, t) => s + t.lon, 0) / 80, lat: recent.reduce((s, t) => s + t.lat, 0) / 80 };
  };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', e => { if (still) return; e.preventDefault(); settle(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0015))); }, { passive: false });

  let home = false;
  const lean = () => { if (home && !base && !flight && !backAt) { cam = { ...cam, ...overview() }; dirty = true; } };
  return {
    draw, get moved() { return !!base; }, get shown() { return !!group; }, get cam() { return cam; },
    world(map) { world = shapes(map, map.shapes); dirty = true; },
    show(map, how = () => '') {
      state = how; lit.clear(); waves.length = 0; base = null; backAt = 0; dirty = true;
      hidden = new Set(map ? [...Object.keys(map.shapes), ...Object.keys(map.land || {}), ...(map.hide || [])] : []); born = performance.now();
      group = map && { points: map.points, view: map.view, over: !map.land, lines: map.lines, places: shapes(map, map.shapes), near: shapes(map, map.land) };
    },
    room(box) { if (Object.keys(box).every(side => Math.abs(box[side] - room[side]) < 1)) return; room = box; dirty = true; lean(); if (flight && home && !base && !backAt) flight.to = { ...flight.to, ...overview() }; },
    space() { base = null; backAt = 0; home = false; spin = true; resting = 0; fly({ ...cam, lat: 18, r: 100 }, 1200); },
    hold() { base = null; backAt = 0; flight = null; push = null; home = spin = false; },
    from(to) { cam = { ...to }; dirty = true; },
    home(ms = 1400) { base = null; backAt = 0; home = true; spin = whole(); fly(overview(), ms); },
    name(id) { glow(id); if (calm.matches) return; fly(place(id), 700); backAt = performance.now() + STAY + 700; },
    reveal(ids) { const [lon, lat] = group.view, a = arrow(lon, lat); [...ids].map(id => { const b = arrow(...group.points[id]); return { id, d: a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }; }).sort((x, y) => y.d - x.d).forEach(({ id }, i, all) => glow(id, 300 + i * Math.min(60, 1500 / all.length))); },
    party() { Object.keys(group.points).forEach((id, i, all) => glow(id, 200 + i * 1500 / all.length)); },
    goto(id) { base = place(id); backAt = 0; fly(base, 800); },
    at(id) { if (!group || !k) return null; const [x, y, z] = put(arrow(...group.points[id])); return z > 0 ? [x, y] : null; },
    redraw() { dirty = true; },
  };
};
