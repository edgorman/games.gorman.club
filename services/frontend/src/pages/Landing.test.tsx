import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { games } from '../lib/games'
import { renderWithApp } from '../testUtils'
import { Landing } from './Landing'

const game = { slug: 'chess', title: 'Chess', description: 'Checkmate.', live: true }

const titles = () => screen.queryAllByRole('heading', { level: 2 }).map((h) => h.textContent)

describe('Landing', () => {
  it('links a live game to its own page', () => {
    renderWithApp(<Landing games={[game]} />)
    expect(screen.getByRole('link', { name: /Chess/ })).toHaveAttribute('href', '/chess/')
    expect(screen.queryByText('Coming soon')).not.toBeInTheDocument()
  })

  it('shows a game that is not live yet, without a link', () => {
    renderWithApp(<Landing games={[{ ...game, live: false }]} />)
    expect(screen.getByRole('heading', { name: 'Chess' })).toBeInTheDocument()
    expect(screen.getByText('Coming soon')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('lists every game', () => {
    renderWithApp(<Landing />)
    expect(titles()).toHaveLength(games.length)
  })

  it('hides a staging-only game in production, and nowhere else', () => {
    const shown = (environment: string) => {
      const config = { siteUrl: 'https://app.example.com', siteName: 'Example App', environment }
      const { unmount } = renderWithApp(<Landing games={[game, { ...game, slug: 'trial', title: 'Trial', stagingOnly: true }]} />, { context: { config } })
      const found = titles()
      unmount()
      return found
    }
    expect(shown('production')).toEqual(['Chess'])
    expect(shown('staging')).toEqual(['Chess', 'Trial'])
  })

  it('draws an icon for every game', () => {
    const { container } = renderWithApp(<Landing />)
    expect(container.querySelectorAll('.game-icon')).toHaveLength(games.length)
  })

  describe('with several games', () => {
    const several = ['Chess', 'Draughts', 'Backgammon'].map((title) => ({ ...game, slug: title.toLowerCase(), title, description: `Play ${title}.` }))
    const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

    beforeEach(() => localStorage.clear())

    it('sorts alphabetically at first', () => {
      renderWithApp(<Landing games={several} />)
      expect(titles()).toEqual(['Backgammon', 'Chess', 'Draughts'])
    })

    it('puts favourites first, and remembers them', async () => {
      const { unmount } = renderWithApp(<Landing games={several} />)
      await press('Favourites')
      expect(screen.getByRole('status')).toHaveTextContent('No favourites yet')
      await press('A–Z')
      await press('Favourite Draughts')
      await press('Favourite Chess')
      unmount()

      renderWithApp(<Landing games={several} />)
      await press('Favourites')
      expect(titles()).toEqual(['Chess', 'Draughts', 'Backgammon'])
      await press('Favourite Chess')
      expect(titles()).toEqual(['Draughts', 'Backgammon', 'Chess'])
    })

    it('puts the dailies left to finish first, then the finished ones, then the rest', async () => {
      const list = [...several.map((g) => ({ ...g, daily: g.slug !== 'backgammon' })), { ...game, slug: 'go', title: 'Go', daily: true }]
      const now = new Date()
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      localStorage.setItem('games_dailies_done', JSON.stringify({ chess: today, go: '2020-01-01' }))
      renderWithApp(<Landing games={list} />)
      expect(screen.getAllByText('Daily done')).toHaveLength(1)
      await press('Daily')
      expect(titles()).toEqual(['Draughts', 'Go', 'Chess', 'Backgammon'])
      const boxes = () => screen.getAllByRole('img', { name: /^Daily/ }).map((box) => box.getAttribute('aria-label'))
      expect(boxes()).toEqual(['Daily left to play', 'Daily left to play', 'Daily done'])
      expect(screen.queryByRole('button', { name: /^Favourite / })).not.toBeInTheDocument()

      localStorage.setItem('games_dailies_done', JSON.stringify({ chess: today, go: today }))
      act(() => void window.dispatchEvent(new Event('pageshow')))
      expect(titles()).toEqual(['Draughts', 'Chess', 'Go', 'Backgammon'])
      expect(boxes()).toEqual(['Daily left to play', 'Daily done', 'Daily done'])
    })

    it('opens on the view chosen last time', async () => {
      const { unmount } = renderWithApp(<Landing games={several} />)
      await press('Daily')
      unmount()

      renderWithApp(<Landing games={several} />)
      expect(screen.getByRole('button', { name: 'Daily' })).toHaveAttribute('aria-pressed', 'true')
    })

    it('searches the names, whatever the case', async () => {
      renderWithApp(<Landing games={several} />)
      await userEvent.type(screen.getByRole('searchbox', { name: 'Search games' }), ' CHE')
      expect(titles()).toEqual(['Chess'])
      await userEvent.type(screen.getByRole('searchbox'), 'x')
      expect(screen.getByRole('status')).toHaveTextContent('No games match')
    })

    it('keeps the favourite and the finished daily of a renamed game', () => {
      const now = new Date()
      const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
      localStorage.setItem('games_hub_favourites', '["sudoku"]')
      localStorage.setItem('games_dailies_done', JSON.stringify({ sudoku: today }))
      renderWithApp(<Landing games={[{ ...game, slug: 'number-nook', title: 'Number Nook', daily: true }]} />)
      expect(screen.getByText('Daily done')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Favourite Number Nook' })).toHaveAttribute('aria-pressed', 'true')
    })

    it('ignores saved favourites it cannot read', async () => {
      localStorage.setItem('games_hub_favourites', '{broken')
      renderWithApp(<Landing games={several} />)
      expect(titles()).toHaveLength(3)
    })
  })
})
