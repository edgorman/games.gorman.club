import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AppContext } from '../context/AppContext'
import { Board } from './Board'
import { Groups } from './Groups'

const originalFetch = globalThis.fetch
let answers: Record<string, () => Response>
let sent: string[]

beforeEach(() => {
  localStorage.clear()
  window.Leaderboard = { flush: async () => {} }
  sent = []
  answers = { 'GET /api/users/me': () => Response.json({ username: 'otter' }) }
  globalThis.fetch = (async (request: Request) => {
    const url = new URL(request.url)
    sent.push(`${request.method} ${url.pathname}`)
    return answers[`${request.method} ${url.pathname}`]()
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = originalFetch
  delete window.Leaderboard
  vi.restoreAllMocks()
})

const group = {
  id: 'BBBBBBBBBBBBBBBB',
  name: 'Sundays',
  code: 'BCDFGHJK',
  owner: true,
  members: [
    { username: 'badger', me: false, owner: false },
    { username: 'otter', me: true, owner: true },
  ],
  blocked: [],
}

const open = (path: string) =>
  render(
    <AppContext.Provider value={{ theme: 'light', toggleTheme: () => {}, config: { siteUrl: 'https://app.example.com', siteName: 'Example' } }}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/leaderboards/:game?" element={<Board clientId="dev" />} />
          <Route path="/leaderboards/groups" element={<Groups clientId="dev" />} />
        </Routes>
      </MemoryRouter>
    </AppContext.Provider>,
  )

it("shows the group's board for the game in the address", async () => {
  answers['GET /api/groups'] = () => Response.json({ groups: [group] })
  answers[`GET /api/groups/${group.id}/boards/letter-rip`] = () =>
    Response.json({
      rows: [
        { username: 'badger', me: false, place: 1, result: { guesses: 3 } },
        { username: 'otter', me: true, status: 'playing' },
      ],
    })
  open('/leaderboards/letter-rip')
  expect(await screen.findByText('3 guesses')).toBeInTheDocument()
  expect(screen.getByText('Still playing')).toBeInTheDocument()
  expect(screen.getByText('otter (you)')).toBeInTheDocument()
})

it('says why a code was refused', async () => {
  answers['GET /api/groups'] = () => Response.json({ groups: [] })
  answers['POST /api/memberships'] = () => Response.json({ error: 'no such group' }, { status: 404 })
  // An invitation's link opens the sheet with its code.
  open('/leaderboards/groups?code=BCDFGHJK')
  expect(await screen.findByRole('textbox', { name: 'Enter the code' })).toHaveValue('BCDFGHJK')
  fireEvent.click(screen.getByRole('button', { name: 'Join group' }))
  expect(await screen.findByText('no such group')).toBeInTheDocument()
})

it('warns an owner before closing the group', async () => {
  answers['GET /api/groups'] = () => Response.json({ groups: [group] })
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  open('/leaderboards/groups')
  fireEvent.click(await screen.findByRole('button', { name: 'Members' }))
  fireEvent.click(screen.getByRole('button', { name: 'Close group' }))
  expect(confirm).toHaveBeenCalledWith('Close Sundays? Its boards are deleted for everyone.')
  expect(sent.filter((request) => request.startsWith('DELETE'))).toEqual([])
})

it('offers to set up a group to someone without one', async () => {
  answers['GET /api/groups'] = () => Response.json({ groups: [] })
  open('/leaderboards')
  expect(await screen.findByRole('link', { name: 'Set up a group' })).toHaveAttribute('href', '/leaderboards/groups')
})
