import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AppContext } from '../context/AppContext'
import { Player } from './Player'

const originalFetch = globalThis.fetch
let answers: Record<string, () => Response>

beforeEach(() => {
  localStorage.clear()
  globalThis.fetch = (async (request: Request) => answers[`${request.method} ${new URL(request.url).pathname}`]()) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = originalFetch
})

const today = () => {
  const date = new Date()
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
}
const page = (username: string) => {
  const result = { date: today(), guesses: 3 }
  return {
    username,
    public: false,
    favourites: ['tetris'],
    games: [{ game: 'letter-rip', played: 2, streak: 2, streakEnd: today(), average: 3.5, best: result, last: result }],
  }
}
const missing = () => Response.json({ error: 'no such player' }, { status: 404 })

const open = (username: string) =>
  render(
    <AppContext.Provider value={{ theme: 'light', toggleTheme: () => {}, config: { siteUrl: 'https://app.example.com', siteName: 'Example' } }}>
      <MemoryRouter initialEntries={[`/players/${username}`]}>
        <Routes>
          <Route path="/players/:username" element={<Player />} />
        </Routes>
      </MemoryRouter>
    </AppContext.Provider>,
  )

it("shows a player's dailies and favourites", async () => {
  answers = { 'GET /api/players/otter': () => Response.json(page('otter')) }
  open('otter')
  expect(await screen.findByText('Today: 3 guesses')).toBeInTheDocument()
  expect(screen.getByText('Favourites: Block and Roll')).toBeInTheDocument()
  expect(screen.getByText('3.5')).toBeInTheDocument()
})

it('says there is no page for a hidden one', async () => {
  answers = { 'GET /api/players/heron': missing }
  open('heron')
  expect(await screen.findByRole('alert')).toHaveTextContent('There’s no page here')
})

it('shows the owner their own hidden page', async () => {
  localStorage.setItem('games_hub_signed_in', '1')
  answers = { 'GET /api/players/Otter': missing, 'GET /api/users/me/page': () => Response.json(page('otter')) }
  open('Otter')
  expect(await screen.findByText('Today: 3 guesses')).toBeInTheDocument()
})
