import { readFileSync } from 'node:fs'

const html = readFileSync('public/millionaire/index.html', 'utf8')
const { questions } = JSON.parse(/id="question-bank">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '') as {
  questions: { tier: number, category: string, question: string, correct: string, wrong: string[], note: string }[]
}

describe('the built-in Slightly Richer-aire questions', () => {
  it('have five for each step in each category, which the daily relies on', () => {
    const counts = new Map<string, number>()
    for (const { tier, category } of questions) counts.set(`${tier} ${category}`, (counts.get(`${tier} ${category}`) ?? 0) + 1)
    expect(counts.size).toBe(15 * 6)
    expect(new Set(counts.values())).toEqual(new Set([5]))
  })

  it('are all different, each with four different answers and a note', () => {
    expect(new Set(questions.map((q) => q.question)).size).toBe(questions.length)
    for (const q of questions) {
      expect(new Set([q.correct, ...q.wrong].map((answer) => answer.toLowerCase())).size, q.question).toBe(4)
      expect(q.note, q.question).not.toBe('')
    }
  })
})

describe('a finished Slightly Richer-aire game', () => {
  it('keeps the prize it ended with when the ladder and currency change', () => {
    const Engine = window.eval(`${/const Engine = [\s\S]*?\n\}\)\(\);/.exec(html)?.[0]} Engine`)
    const game = Engine.create({ bank: { questions }, instantAnswers: true })
    for (const [type, a] of [['NEW', {}], ['LEVEL', { by: 1 }], ['WALK', {}], ['SETTINGS', { patch: { currency: '$', ladder: 'pocket' } }]]) game.dispatch(type, a)
    expect(Engine.stageView(game.state).won).toBe('£100')
  })
})
