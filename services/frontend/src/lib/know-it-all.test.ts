import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

type Question = { q: string; a: string; accept?: string[] }
type Bank = { general: { questions: Question[] }; specialist: { id: string; questions: Question[] }[] }
type Quiz = {
  isCorrect(typed: string, question: { a: string }): boolean
  validateBank(bank: unknown): string[]
  createEngine(bank: Bank): { isRight(typed: string, key: string): boolean }
}

const page = readFileSync('public/know-it-all/index.html', 'utf8')
const engine = /<script>\s*(\/\* ENGINE[\s\S]*?)<\/script>/.exec(page)![1]
const Quiz = new Function(`${engine}; return Quiz`)() as Quiz
const bank = JSON.parse(/id="content-bank">([\s\S]*?)<\/script>/.exec(page)![1]) as Bank
const { isRight } = Quiz.createEngine(bank)

/** The built-in question that has this text in it, as the engine names it. */
function key(set: string, text: string) {
  const { questions } = set === 'gk' ? bank.general : bank.specialist.find(({ id }) => id === set)!
  const at = questions.findIndex(({ q }) => q.includes(text))
  expect(at).toBeGreaterThanOrEqual(0)
  return `${set}:${at}`
}

describe('marking an answer in Know It All', () => {
  it('accepts every answer the questions list', () => {
    for (const [set, { questions }] of [['gk', bank.general] as const, ...bank.specialist.map((s) => [s.id, s] as const)]) {
      questions.forEach(({ a, accept = [] }, n) => {
        for (const answer of [a, ...accept]) expect(isRight(answer, `${set}:${n}`), answer).toBe(true)
      })
    }
  })

  it.each([
    ['gk', 'executed in 1649', 'Charles Dickens'],
    ['gk', 'Mona Lisa', 'Leonardo DiCaprio'],
    ['gk', 'National Railway Museum', 'New York'],
    ['shakespeare', "Shakespeare's only son", 'Hamlet'],
    ['places', 'completely surrounds Lesotho', 'South America'],
  ])('%s, %s: refuses another answer, %s', (set, text, typed) => {
    expect(isRight(typed, key(set, text))).toBe(false)
  })

  it('refuses several guesses at once', () => {
    expect(isRight('Venus Mars Jupiter', key('solar', 'known as the Red Planet'))).toBe(false)
    expect(Quiz.isCorrect('1965 1966 1967', { a: '1966' })).toBe(false)
    expect(Quiz.isCorrect('Rome or Paris', { a: 'Paris' })).toBe(false)
  })

  it.each([
    ['it is Paris', 'Paris'],
    ['Shakespere', 'Shakespeare'],
    ['two hundred and six', '206'],
    ['nineteen sixty six', '1966'],
    ['Tromso', 'Tromsø'],
    ['σκύλος', 'σκύλος'],
  ])('takes "%s" for %s', (typed, a) => {
    expect(Quiz.isCorrect(typed, { a })).toBe(true)
  })

  it.each(['a:b', 'gk'])('refuses a set with a subject whose id is %s', (id) => {
    const specialist = [{ ...bank.specialist[0], id }]
    expect(Quiz.validateBank({ ...bank, specialist })).toHaveLength(1)
    expect(Quiz.validateBank(bank)).toEqual([])
  })
})
