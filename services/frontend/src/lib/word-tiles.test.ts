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
