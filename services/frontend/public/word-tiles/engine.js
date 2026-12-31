/* WORD TILES. The rules, the words and the computer player, with nothing of the page. Load /menu.js first, for Menu.random.

   A board is a string of 225 squares, row by row: '.' for an empty one, a capital for a tile, and a small letter for a blank
   that stands for it. A hand is a string of capitals, with ? for a blank. A move is [{ at, letter, blank }].

   Tiles.words(text)                  the words, from words.txt: { has(word, common) }, and what the computer needs
   Tiles.start(seed, players)         a new game, which is plain data: { seed, n, turn, idle, board, bag, over, out, players: [{ hand, score, best }] }
                                      n counts the turns, and is what makes two copies of a game the same
   Tiles.check(board, move, words)    { score, words } for a legal move, or { error }
   Tiles.play(game, move, words)      these three take the turn, and answer with what happened, or { error }
   Tiles.swap(game, letters)
   Tiles.pass(game)
   Tiles.finish(game, settle)         ends it early. With settle false, the tiles left in the hands don't change the scores
   Tiles.think(game, words, level)    the computer's turn: { move }, { swap } or { pass: true }

   Friends' games are kept as a seed and the turns taken, and can last a week. A change to the tiles, the bonus squares or the
   order of the bag changes the games being played when it is deployed.
   Tiles.write(turn)                  a turn as text: 'm112C,113a' (a is a blank), 'sQX' or 'p'
   Tiles.replay(seed, players, turns) { game, turns, last }. turns are the ones that fit, up to the first that doesn't, and last is
                                      what happened in the latest: { who, ...what play, swap or pass answered }
   Tiles.follow(held, next, said)     which of two lists of turns a device goes on with. said(i) is the list sent by whoever takes
                                      turn i, or nothing if they have left */
window.Tiles = (() => {
  const SIZE = 15, HAND = 7, MIDDLE = 112, ALL_SEVEN = 50, SWAP_NEEDS = 7
  const TILES = { A: [8, 1], B: [2, 3], C: [3, 3], D: [4, 2], E: [12, 1], F: [2, 4], G: [3, 2], H: [3, 3], I: [8, 1], J: [1, 8], K: [2, 4], L: [5, 1], M: [3, 3], N: [6, 1], O: [7, 1], P: [3, 3], Q: [1, 10], R: [6, 1], S: [5, 1], T: [6, 1], U: [4, 2], V: [1, 5], W: [2, 4], X: [1, 8], Y: [2, 4], Z: [1, 9], '?': [2, 0] } // how many, and what each scores
  const VALUE = Object.fromEntries(Object.entries(TILES).map(([letter, [, value]]) => [letter, value]))
  // One corner of the board, middle row and column included. The rest mirrors it. d and t double or treble a letter, D and T a word.
  const CORNER = ['..d..T..', '.D.....D', 'd....t..', '...D..d.', '....D..d', 'T.t..t..', '...d..d.', '.D..d..D'].map((row, r, rows) => [...row].map((c, i) => c === '.' ? rows[i][r] : c))
  const near = (i) => Math.min(i, SIZE - 1 - i)
  const BONUS = Array.from({ length: SIZE * SIZE }, (_, at) => CORNER[near(Math.floor(at / SIZE))][near(at % SIZE)]).join('')
  const EMPTY = '.'.repeat(SIZE * SIZE)

  /* ---- the words, as a tree with a branch for each next letter ---- */
  const WORD = 1, COMMON = 2, LEADS = 4 // a word ends here, a common one does, or one does further on
  function words(text) {
    const most = text.length + 1, child = new Int32Array(most), next = new Int32Array(most), letter = new Uint8Array(most), flags = new Uint8Array(most)
    const path = [0], last = new Int32Array(most) // last: the newest branch of each, because they arrive in order
    let size = 1, count = 0
    for (let i = 0; i < text.length;) {
      let depth = text.charCodeAt(i++) - 65
      for (let c; (c = text.charCodeAt(i)) >= 97; i++) {
        const from = path[depth++], node = size++
        letter[node] = c - 97
        if (last[from]) next[last[from]] = node; else child[from] = node
        last[from] = node; path[depth] = node
      }
      flags[path[depth]] |= WORD; count++
      if (text[i] === '.') { i++; flags[path[depth]] |= COMMON; for (let d = 0; d <= depth; d++) flags[path[d]] |= LEADS }
    }
    const step = (node, c) => { for (let at = child[node]; at; at = next[at]) if (letter[at] === c) return at; return 0 }
    return {
      count, child: child.slice(0, size), next: next.slice(0, size), letter: letter.slice(0, size), flags: flags.slice(0, size), step,
      has(word, common = false) {
        let node = 0
        for (let i = 0; i < word.length; i++) if (!(node = step(node, word.charCodeAt(i) - 65))) return false
        return !!(flags[node] & (common ? COMMON : WORD))
      },
    }
  }

  /* ---- a move ---- */
  const inside = (row, column) => row >= 0 && row < SIZE && column >= 0 && column < SIZE
  /** The squares of the word through `at`, going along (1) or down (15). `tile` says what is on a square. */
  function run(tile, at, by) {
    const row = Math.floor(at / SIZE), column = at % SIZE, [r, c] = by === 1 ? [0, 1] : [1, 0]
    let i = 0
    while (inside(row + r * (i - 1), column + c * (i - 1)) && tile(at + by * (i - 1))) i--
    const squares = []
    for (; inside(row + r * i, column + c * i) && tile(at + by * i); i++) squares.push(at + by * i)
    return squares
  }

  function measure(board, move) {
    const put = new Map(move.map((tile) => [tile.at, tile]))
    const tile = (at) => put.has(at) ? put.get(at).letter : board[at] === '.' ? '' : board[at].toUpperCase()
    const by = move.length > 1 ? (move[0].at % SIZE === move[1].at % SIZE ? SIZE : 1) : 0
    const runs = by ? [run(tile, move[0].at, by), ...move.map(({ at }) => run(tile, at, by === 1 ? SIZE : 1))] : [run(tile, move[0].at, 1), run(tile, move[0].at, SIZE)]
    let score = move.length === HAND ? ALL_SEVEN : 0
    const made = []
    for (const squares of runs) {
      if (squares.length < 2) continue
      let sum = 0, times = 1
      for (const at of squares) {
        const mine = put.get(at), value = (mine ? mine.blank : board[at] > 'Z') ? 0 : VALUE[tile(at)], bonus = mine ? BONUS[at] : '.'
        sum += value * (bonus === 'd' ? 2 : bonus === 't' ? 3 : 1)
        times *= bonus === 'D' ? 2 : bonus === 'T' ? 3 : 1
      }
      score += sum * times
      made.push({ word: squares.map(tile).join(''), squares })
    }
    return { score, made, main: runs[0] }
  }

  function check(board, move, list) {
    if (!move.length) return { error: 'Put some tiles on the board first.' }
    if (new Set(move.map(({ at }) => at)).size < move.length || move.some(({ at }) => board[at] !== '.')) return { error: 'That square is taken.' }
    const row = ({ at }) => Math.floor(at / SIZE), column = ({ at }) => at % SIZE
    if (!move.every((tile) => row(tile) === row(move[0])) && !move.every((tile) => column(tile) === column(move[0]))) return { error: 'Keep your tiles in one line.' }
    const { score, made, main } = measure(board, move)
    if (move.length > 1 && !move.every(({ at }) => main.includes(at))) return { error: 'Leave no gaps in the line.' }
    if (board === EMPTY) {
      if (!move.some(({ at }) => at === MIDDLE)) return { error: 'The first word goes through the middle.' }
      if (move.length < 2) return { error: 'The first word needs two letters.' }
    } else if (!made.some(({ squares }) => squares.some((at) => board[at] !== '.'))) return { error: 'Join on to a tile that is already there.' }
    const wrong = [...new Set(made.map(({ word }) => word))].filter((word) => !list.has(word))
    if (wrong.length) return { error: `${wrong.join(' and ')} ${wrong.length > 1 ? 'aren’t' : 'isn’t'} in the word list.` }
    return { score, words: made.map(({ word }) => word) }
  }

  /* ---- a game ---- */
  function shuffle(tiles, random) {
    const all = [...tiles]
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]] }
    return all.join('')
  }
  const draw = (game, player) => { const need = HAND - player.hand.length; player.hand += game.bag.slice(0, need); game.bag = game.bag.slice(need) }
  function start(seed, players) {
    const bag = shuffle(Object.entries(TILES).map(([letter, [count]]) => letter.repeat(count)).join(''), Menu.random(seed))
    const game = { seed, n: 0, turn: 0, idle: 0, board: EMPTY, bag, over: false, out: null, players: Array.from({ length: players }, () => ({ hand: '', score: 0, best: 0 })) }
    for (const player of game.players) draw(game, player)
    return game
  }
  /** The hand without those tiles, or null if they aren't all in it. */
  function without(hand, letters) {
    const left = [...hand]
    for (const letter of letters) { const i = left.indexOf(letter); if (i < 0) return null; left.splice(i, 1) }
    return left.join('')
  }
  function next(game, idle) {
    game.n++; game.idle = idle ? game.idle + 1 : 0; game.turn = (game.turn + 1) % game.players.length
    if (game.idle >= game.players.length * 2) finish(game)
  }
  function finish(game, settle = true) {
    if (game.over) return
    game.over = true; game.n++
    if (!settle) return
    const left = game.players.map(({ hand }) => [...hand].reduce((sum, letter) => sum + VALUE[letter], 0))
    game.players.forEach((player, i) => { player.score -= left[i]; if (game.out === i) player.score += left.reduce((a, b) => a + b) })
  }
  function play(game, move, list) {
    const player = game.players[game.turn], hand = without(player.hand, move.map(({ letter, blank }) => blank ? '?' : letter))
    if (hand === null) return { error: 'Those tiles aren’t in your hand.' }
    const result = check(game.board, move, list)
    if (result.error) return result
    const board = [...game.board]
    for (const { at, letter, blank } of move) board[at] = blank ? letter.toLowerCase() : letter
    game.board = board.join(''); player.hand = hand; player.score += result.score; player.best = Math.max(player.best, result.score)
    draw(game, player)
    if (!player.hand) game.out = game.turn
    next(game, false)
    if (game.out !== null) finish(game)
    return { ...result, squares: move.map(({ at }) => at) }
  }
  function swap(game, letters) {
    const player = game.players[game.turn], hand = without(player.hand, letters)
    if (hand === null || !letters.length) return { error: 'Choose which tiles to swap.' }
    if (game.bag.length < SWAP_NEEDS) return { error: `Swapping needs ${SWAP_NEEDS} tiles left in the bag.` }
    player.hand = hand; draw(game, player)
    game.bag = shuffle(game.bag + [...letters].join(''), Menu.random(`${game.seed} ${game.n}`))
    next(game, true)
    return { swapped: letters.length }
  }
  function pass(game) { next(game, true); return { passed: true } }

  /* ---- a game as the turns taken ---- */
  const write = ({ move, swap: letters }) => move ? 'm' + move.map(({ at, letter, blank }) => at + (blank ? letter.toLowerCase() : letter)).join() : letters ? 's' + letters : 'p'
  function read(text) {
    if (text === 'p') return { pass: true }
    if (/^s[A-Z?]{1,7}$/.test(text)) return { swap: text.slice(1) }
    if (!/^m\d{1,3}[A-Za-z](,\d{1,3}[A-Za-z]){0,6}$/.test(text)) return null
    return { move: text.slice(1).split(',').map((tile) => ({ at: parseInt(tile, 10), letter: tile.slice(-1).toUpperCase(), blank: tile.slice(-1) > 'Z' })) }
  }
  const ANY = { has: () => true } // the words were checked when the turn was taken, perhaps with an older list
  function replay(seed, players, turns) {
    const game = start(seed, players), fit = []
    let last = null
    for (const text of turns) {
      const turn = !game.over && typeof text === 'string' && read(text), who = game.turn
      if (!turn) break
      const result = turn.move ? play(game, turn.move, ANY) : turn.swap ? swap(game, turn.swap) : pass(game)
      if (result.error) break
      fit.push(text); last = { who, ...result }
    }
    return { game, turns: fit, last }
  }

  /** The longer list, except that a turn somebody has played on from stays as it was taken, and nobody plays for anybody else. */
  function follow(held, next, said) {
    let at = 0
    while (at < held.length && held[at] === next[at]) at++
    const made = next.findIndex((turn, i) => { const theirs = i >= at && turn !== 'p' && said(i); return theirs && theirs[i] !== turn })
    if (made >= 0) next = next.slice(0, made)
    if (at < held.length && at < next.length) {
      const [mine, theirs] = [held, next].map((turns) => turns[at] !== 'p' && turns[at + 1] && turns[at + 1] !== 'p') // played on from
      if (held[at] !== 'p' && next[at] !== 'p' || mine) return held
      if (theirs || next[at] === 'p' && said(at)?.[at] === 'p') return next // or its player let the skip stand
    }
    // Two as long are a turn and a pass for whoever took it, and every device has to pick the same one.
    return next.length > held.length || next.length === held.length && next.join() < held.join() ? next : held
  }

  /* ---- the computer ---- */
  /** Every move the hand allows, as { move, score }. At most one blank is used, because two take seconds on a phone. */
  function moves(board, hand, list, common) {
    const { child, next: beside, letter, flags, step } = list, found = [], seen = new Set()
    const END = common ? COMMON : WORD, count = new Int8Array(27), codes = Array.from(board, (c) => c === '.' ? -1 : c.toUpperCase().charCodeAt(0) - 65)
    for (const c of hand) count[c === '?' ? 26 : c.charCodeAt(0) - 65]++
    const first = board === EMPTY
    for (const [along, across] of [[1, SIZE], [SIZE, 1]]) for (let line = 0; line < (first ? 1 : SIZE); line++) {
      const from = first ? MIDDLE - 7 * along : line * across, cells = Array.from({ length: SIZE }, (_, i) => from + i * along)
      // Which letters fit each empty square with the tiles on either side of the line, as bits.
      let touches = cells.map((at) => first && at === MIDDLE)
      const fits = cells.map((at, i) => {
        if (codes[at] >= 0) return 0
        const side = (by) => { const out = []; for (let p = at + by; p >= 0 && p < SIZE * SIZE && (across === SIZE || Math.floor(p / SIZE) === Math.floor(at / SIZE)) && codes[p] >= 0; p += by) out.push(codes[p]); return out }
        const before = side(-across).reverse(), after = side(across)
        if (codes[cells[i - 1]] >= 0 || codes[cells[i + 1]] >= 0) touches[i] = true
        if (!before.length && !after.length) return -1
        touches[i] = true
        let node = 0, bits = 0
        for (const c of before) if (!(node = step(node, c)) ) return 0
        for (let at = child[node]; at; at = beside[at]) {
          let end = at
          for (const c of after) if (!(end = step(end, c))) break
          if (end && flags[end] & END) bits |= 1 << letter[at]
        }
        return bits
      })
      const move = []
      const record = () => { const key = move.map((t) => t.at + t.letter + (t.blank ? '?' : '')).join(); if (!seen.has(key)) { seen.add(key); found.push({ move: move.map((t) => ({ ...t })), score: measure(board, move).score }) } }
      const go = (i, node, joined, spare) => {
        if (joined && move.length && flags[node] & END && (i === SIZE || codes[cells[i]] < 0)) record()
        if (i === SIZE) return
        const at = cells[i]
        if (codes[at] >= 0) { const to = step(node, codes[at]); if (to) go(i + 1, to, true, spare); return }
        if (move.length === hand.length) return
        for (let to = child[node]; to; to = beside[to]) {
          const c = letter[to]
          if (!(fits[i] >> c & 1) || common && !(flags[to] & LEADS)) continue
          if (count[c]) { count[c]--; move.push({ at, letter: String.fromCharCode(65 + c), blank: false }); go(i + 1, to, joined || touches[i], spare); move.pop(); count[c]++ }
          if (spare) { move.push({ at, letter: String.fromCharCode(65 + c), blank: true }); go(i + 1, to, joined || touches[i], false); move.pop() }
        }
      }
      for (let i = 0; i < SIZE; i++) {
        if (codes[cells[i - 1]] >= 0) continue
        let empty = 0, j = i
        while (j < SIZE && codes[cells[j]] < 0 && !touches[j] && ++empty) j++
        if (j < SIZE && empty < hand.length) go(i, 0, false, count[26] > 0)
      }
    }
    return found
  }

  // aim is how good a word it settles for, next to the best it could play. With the best, it also thinks of the tiles it keeps.
  const LEVELS = { easy: { aim: 0.45, common: true }, medium: { aim: 0.75, common: true }, hard: { aim: 1, common: true }, expert: { aim: 1, common: false } }
  function keeping(hand) {
    const vowels = hand.replace(/[^AEIOU]/g, '').length, plain = hand.replace(/\?/g, '')
    return (hand.includes('?') ? 18 : 0) + (hand.includes('S') ? 5 : 0) - (hand.includes('Q') ? 5 : 0) - (plain.length - new Set(plain).size) * 2 - Math.max(0, Math.abs(vowels * 2 - plain.length) - 1) * 1.5
  }
  function think(game, list, level) {
    const { hand } = game.players[game.turn], { aim, common } = LEVELS[level]
    const all = moves(game.board, hand, list, common)
    if (!all.length) return game.bag.length >= SWAP_NEEDS ? { swap: hand } : { pass: true }
    const worth = aim < 1 || !game.bag ? (m) => m.score : (m) => m.score + keeping(without(hand, m.move.map((t) => t.blank ? '?' : t.letter)))
    const ranked = all.map((m) => ({ ...m, worth: worth(m) })).sort((a, b) => b.worth - a.worth)
    const most = ranked[0].worth * aim, fair = aim < 1 ? ranked.find((m) => m.worth <= most) || ranked.at(-1) : ranked[0]
    const same = ranked.filter((m) => m.worth === fair.worth)
    return { move: same[Math.floor(Menu.random(`${game.seed} computer ${game.n}`)() * same.length)].move }
  }

  /** A player may poke whoever's turn it is, once a turn. turn counts the turns taken, and poked is when this player last did. */
  const mayPoke = (game, turn, seat, poked) => !game.over && seat >= 0 && game.turn !== seat && poked !== turn

  // Chat. Each player's device sends its own last messages with its turns, so the room holds them and they go when it closes.
  // bytes keeps them well inside what the relay takes in one message. gap is the wait between two sends, in ms.
  const CHAT = { longest: 140, kept: 20, bytes: 4000, gap: 2000 }
  // party.js takes angle brackets out of what arrives, so send look-alikes.
  const tidy = (text) => typeof text === 'string' ? text.replace(/\s+/g, ' ').replace(/</g, '‹').replace(/>/g, '›').trim().slice(0, CHAT.longest).toWellFormed() : ''
  /** What one player's device sent, keeping only what fits. */
  const said = (data) => (Array.isArray(data?.chat) ? data.chat.slice(-CHAT.kept) : []).flatMap((m) => Number.isSafeInteger(m?.n) && tidy(m.text) ? [{ n: m.n, text: tidy(m.text) }] : [])
  /** Everything the players at this game have said, oldest first. n counts on from what its sender had seen, as clocks differ. */
  const talk = (players, ids) => players.filter((p) => ids.includes(p.id)).flatMap((p) => said(p.data).map((m) => ({ id: p.id, ...m }))).sort((a, b) => a.n - b.n || (a.id < b.id ? -1 : 1))
  /** The messages `me` sends from now on, with one more, or null if there is nothing to say or `me` isn't playing. */
  function say(players, ids, me, text) {
    const line = tidy(text)
    if (!line || !ids.includes(me)) return null
    const own = [...said(players.find((p) => p.id === me)?.data), { n: Math.max(0, ...talk(players, ids).map((m) => m.n)) + 1, text: line }].slice(-CHAT.kept)
    while (own.length > 1 && new TextEncoder().encode(JSON.stringify(own)).length > CHAT.bytes) own.shift()
    return own
  }

  return { CHAT, said, talk, say, SIZE, HAND, MIDDLE, ALL_SEVEN, SWAP_NEEDS, VALUE, COUNT: Object.values(TILES).reduce((sum, [n]) => sum + n, 0), BONUS, EMPTY, words, check, start, play, swap, pass, finish, moves, think, without, write, replay, follow, mayPoke }
})()
