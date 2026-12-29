import { readFileSync } from 'node:fs'

interface Placed { at: number; letter: string; blank: boolean }
const Tiles = (() => {
  for (const file of ['menu', 'word-tiles/engine']) window.eval(readFileSync(`public/${file}.js`, 'utf8'))
  return window.eval('Tiles')
})()
const words = Tiles.words(readFileSync('public/word-tiles/words.txt', 'utf8'))
const across = (word: string, at: number): Placed[] => [...word].map((letter, i) => ({ at: at + i, letter: letter.toUpperCase(), blank: letter > 'Z' }))

describe('word tiles', () => {
  it('reads the word list, with British spellings and which words are common', () => {
    expect(words.count).toBeGreaterThan(250_000)
    for (const word of ['AA', 'COLOUR', 'TYRE', 'JEWELLERY', 'OK', 'ZZZS']) expect(words.has(word), word).toBe(true)
    for (const word of ['', 'A', 'COLOU', 'TCA', 'COLOURX']) expect(words.has(word), word).toBe(false)
    expect([words.has('CAT', true), words.has('AA', true)]).toEqual([true, false])
  })

  it('scores tiles, coloured squares, blanks and all seven tiles', () => {
    // The middle doubles the word, and squares 109 and 115 double their letters.
    expect(Tiles.check(Tiles.EMPTY, across('CAT', 111), words)).toEqual({ score: 10, words: ['CAT'] })
    expect(Tiles.check(Tiles.EMPTY, across('CaT', 111), words).score).toBe(8)
    expect(Tiles.check(Tiles.EMPTY, across('TRAINED', 109), words).score).toBe((2 + 1 + 1 + 1 + 1 + 1 + 4) * 2 + 50)
  })

  it('counts a coloured square only for the turn that covers it, and scores every word made', () => {
    const board = [...Tiles.EMPTY]
    for (const { at, letter } of across('CAT', 111)) board[at] = letter
    expect(Tiles.check(board.join(''), [{ at: 114, letter: 'S', blank: false }], words)).toEqual({ score: 6, words: ['CATS'] })
    expect(Tiles.check(board.join(''), across('AS', 114 + 15).concat({ at: 114, letter: 'S', blank: false }), words).error).toBeTruthy()
    const both = Tiles.check(board.join(''), [{ at: 114, letter: 'S', blank: false }, { at: 129, letter: 'O', blank: false }], words)
    expect(both.words).toEqual(['SO', 'CATS'])
  })

  it('refuses gaps, bent lines and taken squares', () => {
    const at = (...squares: number[]) => squares.map((square) => ({ at: square, letter: 'A', blank: false }))
    for (const move of [[], at(112), at(110, 112), at(112, 113, 128), at(112, 112), at(0, 1)]) expect(Tiles.check(Tiles.EMPTY, move, words).error).toBeTruthy()
  })

  it('has the computer find every move of one tile, and only legal ones', () => {
    const game = Tiles.start('moves', 2)
    for (let i = 0; i < 8; i++) Tiles.play(game, Tiles.think(game, words, 'expert').move, words)
    const legal = Array.from({ length: 225 * 26 }, (_, i) => [{ at: Math.floor(i / 26), letter: String.fromCharCode(65 + i % 26), blank: true }])
      .filter((move) => !Tiles.check(game.board, move, words).error)
    expect(Tiles.moves(game.board, '?', words, false).map(({ move }: { move: Placed[] }) => move[0].at + move[0].letter).sort()).toEqual(legal.map(([tile]) => tile.at + tile.letter).sort())
    for (const { move, score } of Tiles.moves(game.board, 'RETAINS', words, false)) expect(Tiles.check(game.board, move, words).score).toBe(score)
  })

  it('has the computer play whole games by the rules, losing no tiles, and better at each level', () => {
    const levels = ['easy', 'medium', 'hard', 'expert'], totals = levels.map((level) => {
      let total = 0
      for (let i = 0; i < 4; i++) {
        const game = Tiles.start(`${level} ${i}`, 2)
        for (let turns = 0; !game.over && turns < 500; turns++) {
          const { move, swap } = Tiles.think(game, words, level)
          expect((move ? Tiles.play(game, move, words) : swap ? Tiles.swap(game, swap) : Tiles.pass(game)).error).toBeUndefined()
        }
        expect(game.over).toBe(true)
        expect(game.bag.length + game.players[0].hand.length + game.players[1].hand.length + game.board.replaceAll('.', '').length).toBe(Tiles.COUNT)
        total += game.players[0].score + game.players[1].score
      }
      return total
    })
    expect(totals).toEqual([...totals].sort((a, b) => a - b))
  })

  it('gives every device the same game from the same turns, and stops at one that does not fit', () => {
    const game = Tiles.start('replay', 3), turns: string[] = []
    while (!game.over) {
      const turn = game.n === 4 ? { swap: game.players[game.turn].hand.slice(0, 2) } : Tiles.think(game, words, 'hard')
      turns.push(Tiles.write(turn))
      if (turn.move) Tiles.play(game, turn.move, words)
      else if (turn.swap) Tiles.swap(game, turn.swap)
      else Tiles.pass(game)
    }
    expect(Tiles.replay('replay', 3, turns).game).toEqual(game)
    expect(Tiles.replay('replay', 3, turns).turns).toEqual(turns)
    for (const wrong of ['m0A', 'm112?', 'x', 's', 'm', null, 7, {}]) expect(Tiles.replay('replay', 3, [...turns.slice(0, 5), wrong, 'p']).turns).toEqual(turns.slice(0, 5))
  })
})

describe('the turns a room goes on with', () => {
  const follow = (held: string[], next: string[], lists: (string[] | null)[] = [null, null]) => Tiles.follow(held, next, (i: number) => lists[i % lists.length])

  it('takes the longer list, and the same one everywhere when a skip met a turn', () => {
    expect(follow(['mA'], ['mA', 'mB'])).toEqual(['mA', 'mB'])
    expect(follow(['mA', 'mB'], ['mA'])).toEqual(['mA', 'mB'])
    for (const [a, b] of [[['mA'], ['p']], [['p'], ['mA']]]) expect(follow(a, b)).toEqual(['mA'])
    for (const [a, b] of [[['mA'], ['p', 'mB']], [['p', 'mB'], ['mA']]]) expect(follow(a, b)).toEqual(['p', 'mB'])
    for (const [a, b] of [[['mA', 'mB'], ['p', 'p', 'mC']], [['p', 'p', 'mC'], ['mA', 'mB']]]) expect(follow(a, b)).toEqual(['mA', 'mB'])
  })

  it('never changes a turn that was played on from', () => {
    const held = ['mA', 'mB', 'mC']
    for (const next of [['mX', 'mB', 'mC', 'mD'], ['p', 'mB', 'mC', 'mD'], ['mA', 'mB', 'mX', 'p']]) expect(follow(held, next)).toEqual(held)
  })

  it('takes a turn only from its own player, unless they have left', () => {
    const bob = ['mA', 'mB', 'mC']
    expect(follow(['mA'], bob, [['mA'], bob])).toEqual(['mA', 'mB'])
    expect(follow(['mA'], bob, [bob, []])).toEqual(['mA'])
    expect(follow(['mA'], bob, [null, bob])).toEqual(bob)
  })
})

describe('the Word Tiles page', () => {
  const html = readFileSync('public/word-tiles/index.html', 'utf8'), KEY = 'games_word-tiles_'
  type Page = { line: () => string; pass: () => void; draw: () => void }

  /** One tab. Each call is another one, with the same storage. */
  function open(address = '#daily'): Page {
    history.replaceState(null, '', '/word-tiles/' + address)
    document.body.innerHTML = /<body>([\s\S]*?)<script>/.exec(html)![1]
    const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1].replace(/\}\s*$/, '')
    for (const file of ['theme', 'menu', 'results', 'room', 'party', 'word-tiles/engine']) window.eval(readFileSync(`public/${file}.js`, 'utf8'))
    return window.eval(`(() => { ${script}
      words = Tiles.words('Acat.'); draw()
      return { line: () => { draw(); return $('line').textContent }, pass: () => done({ pass: true }), draw } } })()`)
  }
  const kept = (key: string) => JSON.parse(localStorage.getItem(KEY + key)!)
  const DAY = '2026-12-30'
  const at = (day: string) => vi.setSystemTime(new Date(day + 'T12:00'))

  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ now: new Date(DAY + 'T12:00') })
    window.matchMedia = (() => ({ matches: false, addEventListener() {} })) as never
    window.fetch = (() => new Promise(() => {})) as never
  })
  afterEach(() => { vi.useRealTimers() })

  it('goes on from what another tab did, and never takes a turn over it', () => {
    const [first, second] = [open(), open()]
    first.pass()
    expect(kept('run_' + DAY).game.n).toBe(1)
    second.pass()
    expect(kept('run_' + DAY).game.n).toBe(1)
  })

  it('counts a daily once, and keeps the days another tab finished', () => {
    const page = open(), days = { '2026-12-29': { on: '2026-12-29', me: 9, them: 1 } }
    localStorage.setItem(KEY + 'days', JSON.stringify(days))
    for (let i = 0; i < 4; i++) page.pass()
    expect(Object.keys(kept('days'))).toEqual(['2026-12-29', DAY])
    expect(kept('stats').daily.played).toBe(1)
    const run = kept('run_' + DAY)
    localStorage.setItem(KEY + 'run_' + DAY, JSON.stringify({ ...run, game: Tiles.start('word-tiles ' + DAY, 2) }))
    const again = open()
    for (let i = 0; i < 4; i++) again.pass()
    expect(kept('stats').daily.played).toBe(1)
  })

  it('keeps each unfinished daily while another day is played', () => {
    open().pass()
    at('2026-12-31')
    open().pass()
    at(DAY)
    open()
    expect([DAY, '2026-12-31'].map((day) => kept('run_' + day).game.n)).toEqual([1, 1])
  })

  it('stops complaining once a square is chosen', () => {
    const page = open('#solo'), press = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key }))
    press('!'); press('ArrowUp'); press('Escape')
    const run = kept('run_solo'), board = [...Tiles.EMPTY]
    board[112] = 'A'
    localStorage.setItem(KEY + 'run_solo', JSON.stringify({ ...run, id: 'other', game: { ...run.game, board: board.join('') } }))
    window.dispatchEvent(new StorageEvent('storage', { key: KEY + 'run_solo' }))
    press('e')
    expect(page.line()).toMatch(/^Choose a square/)
    press('ArrowUp')
    expect(page.line()).toMatch(/^Your turn/)
  })
})
