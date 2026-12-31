import type { Score } from './api'

export function clock(milliseconds: number) {
  const seconds = Math.round(milliseconds / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

const total = (strokes: number[]) => strokes.reduce((sum, hole) => sum + hole, 0)

const count = (n: number, word: string) => `${n.toLocaleString('en-GB')} ${word}${n === 1 ? '' : 's'}`

/** One result, in the game's own terms. */
export function describe(game: string, result: Score): string {
  const { points = 0, lines = 0, guesses = 0, strokes = [], time = 0, help = 0, of = 0 } = result
  switch (game) {
    case 'solitaire':
      return `${count(points, 'point')} in ${clock(time)}`
    case 'crossy-mccrossword':
    case 'number-nook':
      return `${clock(time)}${help ? ', with help' : ''}`
    case 'letter-rip':
      return guesses ? `${guesses} ${guesses === 1 ? 'guess' : 'guesses'}` : 'Not found'
    case 'tetris':
      return `${count(points, 'point')}, ${count(lines, 'line')}`
    case 'fairway-finder':
      return `${count(total(strokes), 'stroke')} in ${clock(time)}`
    case 'places':
      return `${points} of ${of}`
    case 'it-hertz':
      return `${points} out of 100`
    case 'millionaire':
      return `£${points.toLocaleString('en-GB')}`
    default:
      return count(points, 'point')
  }
}

/** A date of the viewer's own calendar, as 2026-12-31. */
export function day(daysAgo = 0) {
  const date = new Date()
  date.setDate(date.getDate() - daysAgo)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
}
