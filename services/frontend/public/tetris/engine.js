// The rules: no DOM, no sound, no clock. The app calls the moves and step(ms), then reads `events`.
// A race is a game whose state has `junk`: rows on their way from rivals, as [{ n, hole }]. Its level goes by time, not lines.
const COLS = 10, ROWS = 40, HIDDEN = 20;          // rows above HIDDEN are the unseen space over the well
const CLEAR_MS = 260, LOCK_MS = 500, MAX_RESETS = 15, SOFT_MS = 40, TOP_LEVEL = 20;
const UP = 1, RIGHT = 2, DOWN = 4, LEFT = 8;      // which neighbours a cell is joined to
const KINDS = 'IOTSZJL', JUNK = 128;                // a cell is its kind and joins, or JUNK
const RACE_LEVEL_MS = 45000, MAX_RISE = 8;
// Junk rows for a rival, for clearing n rows at once. A full T-spin sends double its rows.
const junkFor = (n, spin = '') => (spin === 'spin' ? 2 * n : [0, 0, 1, 2, 4][n]);
const BOXES = {
  I: ['....', 'XXXX', '....', '....'], O: ['XX', 'XX'], T: ['.X.', 'XXX', '...'], S: ['.XX', 'XX.', '...'],
  Z: ['XX.', '.XX', '...'], J: ['X..', 'XXX', '...'], L: ['..X', 'XXX', '...'],
};
// SHAPES[kind][turn] is four [x, y, joins] cells.
const SHAPES = Object.fromEntries(Object.entries(BOXES).map(([kind, box]) => {
  const n = box.length;
  let cells = box.flatMap((row, y) => [...row].flatMap((c, x) => (c === 'X' ? [[x, y]] : [])));
  const turns = [];
  for (let t = 0; t < 4; t++) {
    const has = (x, y) => cells.some(c => c[0] === x && c[1] === y);
    turns.push(cells.map(([x, y]) => [x, y, has(x, y - 1) * UP | has(x + 1, y) * RIGHT | has(x, y + 1) * DOWN | has(x - 1, y) * LEFT]));
    cells = cells.map(([x, y]) => [n - 1 - y, x]);
  }
  return [kind, turns];
}));
// Super Rotation System kicks for a clockwise turn out of each state, y pointing up. Anticlockwise is the same negated.
const KICKS = [[[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]]];
const KICKS_I = [[[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]], [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]], [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]]];

const gravityMs = level => 800 * 0.8 ** (Math.min(level, TOP_LEVEL) - 1);

class Game {
  constructor({ startLevel = 1, random = Math.random } = {}) {
    this.random = random;
    this.events = [];
    this.s = { grid: Array.from({ length: ROWS }, () => Array(COLS).fill(0)), queue: [], hold: null, held: false,
      piece: null, startLevel, score: 0, lines: 0, combo: -1, chain: false, clearing: null, clearT: 0,
      fallT: 0, lockT: 0, resets: 0, lowest: 0, turned: 0, count: 0, over: false };
    this.spawn();
  }
  static load(state, random = Math.random) {
    const g = Object.create(Game.prototype);
    g.random = random; g.events = []; g.s = state;
    return g;
  }
  get level() { return this.s.startLevel + Math.floor(this.s.junk ? this.s.t / RACE_LEVEL_MS : this.s.lines / 10); }
  emit(type, data) { this.events.push({ type, ...data }); }

  fill() {
    while (this.s.queue.length < 7) {
      const bag = [...KINDS];
      for (let i = 6; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      this.s.queue.push(...bag);
    }
  }
  spawn(kind) {
    const s = this.s;
    if (!kind) { this.fill(); kind = s.queue.shift(); this.fill(); }
    s.piece = { kind, turn: 0, x: kind === 'O' ? 4 : 3, y: HIDDEN - 2 };
    s.fallT = s.lockT = s.resets = s.turned = 0;
    s.lowest = s.piece.y;
    s.count++;
    if (!this.fits(s.piece)) return this.end();
    if (this.fits({ ...s.piece, y: s.piece.y + 1 })) s.lowest = ++s.piece.y;
  }
  end() { this.s.over = true; this.emit('over'); }

  solid(x, y) { return x < 0 || x >= COLS || y >= ROWS || (y >= 0 && this.s.grid[y][x] !== 0); }
  fits(p) { return SHAPES[p.kind][p.turn].every(([x, y]) => !this.solid(p.x + x, p.y + y)); }
  get active() { return !this.s.over && !this.s.clearing; }
  get grounded() { return !this.fits({ ...this.s.piece, y: this.s.piece.y + 1 }); }
  ghostY() { const p = { ...this.s.piece }; while (this.fits(p)) p.y++; return p.y - 1; }

  // A move that touches the pile buys more time before the piece sets, up to a limit.
  place(p, wasGrounded) {
    const s = this.s;
    s.piece = p;
    if (p.y > s.lowest) { s.lowest = p.y; s.resets = 0; s.lockT = 0; }
    else if ((wasGrounded || this.grounded) && s.resets < MAX_RESETS) { s.resets++; s.lockT = 0; }
  }
  shift(dx) {
    if (!this.active) return false;
    const p = { ...this.s.piece, x: this.s.piece.x + dx };
    if (!this.fits(p)) return false;
    this.place(p, this.grounded);
    this.s.turned = 0;
    this.emit('move');
    return true;
  }
  rotate(dir) {
    if (!this.active) return false;
    const from = this.s.piece, turn = (from.turn + dir + 4) % 4;
    const table = from.kind === 'I' ? KICKS_I : KICKS;
    const kicks = from.kind === 'O' ? [[0, 0]] : dir > 0 ? table[from.turn] : table[turn].map(([x, y]) => [-x, -y]);
    for (let i = 0; i < kicks.length; i++) {
      const p = { ...from, turn, x: from.x + kicks[i][0], y: from.y - kicks[i][1] };
      if (!this.fits(p)) continue;
      this.place(p, this.grounded);
      this.s.turned = i + 1;
      this.emit('rotate');
      return true;
    }
    return false;
  }
  fall() {
    const p = { ...this.s.piece, y: this.s.piece.y + 1 };
    if (!this.fits(p)) return false;
    this.place(p, false);
    this.s.turned = 0;
    return true;
  }
  softStep() {
    if (!this.active || !this.fall()) return false;
    this.s.fallT = 0;
    this.s.score++;
    return true;
  }
  drop() {
    if (!this.active) return false;
    const from = this.s.piece.y, to = this.ghostY();
    if (to > from) this.s.turned = 0;
    this.s.score += 2 * (to - from);
    this.s.piece = { ...this.s.piece, y: to };
    this.emit('drop', { from, piece: this.s.piece });
    this.lock(true);
    return true;
  }
  hold() {
    const s = this.s;
    if (!this.active || s.held) return false;
    const kind = s.hold;
    s.hold = s.piece.kind;
    s.held = true;
    this.emit('hold');
    this.spawn(kind);
    return true;
  }

  // '' or 'spin' or 'mini', by the three-corner rule.
  spin() {
    const { piece: p, turned } = this.s;
    if (p.kind !== 'T' || !turned) return '';
    const corner = i => this.solid(p.x + [0, 2, 2, 0][i % 4], p.y + [0, 0, 2, 2][i % 4]);
    if ([0, 1, 2, 3].filter(corner).length < 3) return '';
    return (corner(p.turn) && corner(p.turn + 1)) || turned === 5 ? 'spin' : 'mini';
  }
  lock(dropped = false) {
    const s = this.s, p = s.piece, spin = this.spin(), level = this.level;
    const cells = SHAPES[p.kind][p.turn].map(([x, y, j]) => [p.x + x, p.y + y, j]);
    for (const [x, y, j] of cells) s.grid[y][x] = KINDS.indexOf(p.kind) + 1 | j << 3;
    this.emit('lock', { cells, dropped });
    s.held = false;
    const rows = s.grid.flatMap((row, y) => (row.every(Boolean) ? [y] : []));
    const n = rows.length;
    let points = { '': [0, 100, 300, 500, 800], mini: [100, 200, 400], spin: [400, 800, 1200, 1600] }[spin][n] * level;
    let backToBack = false;
    if (n) {
      if (s.junk) this.attack(junkFor(n, spin));
      const hard = n === 4 || spin !== '';
      backToBack = hard && s.chain;
      if (backToBack) points *= 1.5;
      s.chain = hard;
      s.combo++;
      points += 50 * s.combo * level;
    } else s.combo = -1;
    const allClear = n > 0 && s.grid.every((row, y) => rows.includes(y) || row.every(c => !c));
    if (allClear) points += 2000 * level;
    s.score += points;
    if (n || spin) this.emit('score', { n, spin, points, backToBack, combo: s.combo, allClear, rows });
    if (!n && cells.every(([, y]) => y < HIDDEN)) return this.end();
    if (!n) return this.rise() ? this.spawn() : this.end();
    s.piece = null;
    s.clearing = rows;
    s.clearT = 0;
  }
  // A clear first cancels junk on its way here, and only what is left over goes to a rival.
  attack(rows) {
    const { junk } = this.s;
    while (rows && junk.length) { rows--; if (!--junk[0].n) junk.shift(); }
    if (rows) this.emit('send', { rows });
  }
  // Pushes waiting junk up from the floor. False when that lifts the pile out of the top.
  rise() {
    const { junk, grid } = this.s;
    let room = MAX_RISE, risen = 0, fits = true;
    while (junk?.length && room) {
      const { hole } = junk[0];
      if (!--junk[0].n) junk.shift();
      if (grid.shift().some(Boolean)) fits = false;
      grid.push(Array.from({ length: COLS }, (_, x) => (x === hole ? 0 : JUNK)));
      room--; risen++;
    }
    if (risen) this.emit('junk', { rows: risen });
    return fits;
  }
  collapse() {
    const s = this.s, before = this.level;
    for (const y of s.clearing) {
      if (y > 0) s.grid[y - 1] = s.grid[y - 1].map(c => c & ~(DOWN << 3));
      if (y < ROWS - 1) s.grid[y + 1] = s.grid[y + 1].map(c => c & ~(UP << 3));
    }
    s.lines += s.clearing.length;
    s.grid = s.grid.filter((_, y) => !s.clearing.includes(y));
    while (s.grid.length < ROWS) s.grid.unshift(Array(COLS).fill(0));
    s.clearing = null;
    if (this.level > before) this.emit('level', { level: this.level });
    this.spawn();
  }

  step(ms, soft = false) {
    const s = this.s;
    if (s.over) return;
    if (s.junk) {
      const before = this.level;
      s.t += ms;
      if (this.level > before) this.emit('level', { level: this.level });
    }
    if (s.clearing) {
      s.clearT += ms;
      if (s.clearT >= CLEAR_MS) this.collapse();
      return;
    }
    const every = soft ? Math.min(SOFT_MS, gravityMs(this.level)) : gravityMs(this.level);
    s.fallT = Math.min(s.fallT, every) + ms;        // the wait so far in a slow fall is one row, however fast the next
    while (s.fallT >= every) {
      if (!this.fall()) { s.fallT = 0; break; }
      s.fallT -= every;
      if (soft) s.score++;
    }
    if (!this.grounded) return;
    s.fallT = 0;
    s.lockT += ms;
    if (s.lockT >= LOCK_MS) this.lock();
  }
}
window.Game = Game;
