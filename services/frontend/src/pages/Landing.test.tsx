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

    it('reverses A–Z when it is tapped again, and remembers that', async () => {
      const { unmount } = renderWithApp(<Landing games={several} />)
      await press('A–Z')
      expect(titles()).toEqual(['Draughts', 'Chess', 'Backgammon'])
      unmount()

      renderWithApp(<Landing games={several} />)
      expect(titles()).toEqual(['Draughts', 'Chess', 'Backgammon'])
      await press('Z–A')
      expect(titles()).toEqual(['Backgammon', 'Chess', 'Draughts'])
    })

    it('turns the label half a turn clockwise each time its sort reverses', async () => {
      renderWithApp(<Landing games={several} />)
      const turn = (label: string) => screen.getByText(label).style.rotate
      expect(turn('A–Z')).toBe('0deg')
      await press('A–Z')
      expect(turn('A–Z')).toBe('180deg')
      await press('Z–A')
      expect(turn('A–Z')).toBe('360deg')
      await press('Daily')
      expect(turn('Daily')).toBe('0deg')
      await press('Daily')
      expect(turn('Daily')).toBe('180deg')
      await press('Favourites')
      expect(turn('Daily')).toBe('360deg')
    })

    it('shows only the favourites, and remembers them', async () => {
      const { unmount } = renderWithApp(<Landing games={several} />)
      await press('Favourites')
      expect(screen.getByRole('status')).toHaveTextContent('No favourites yet')
      expect(titles()).toEqual([])
      await press('A–Z')
      await press('Favourite Draughts')
      await press('Favourite Chess')
      unmount()

      renderWithApp(<Landing games={several} />)
      await press('Favourites')
      expect(titles()).toEqual(['Chess', 'Draughts'])
      await press('Favourite Chess')
      expect(titles()).toEqual(['Draughts'])
      await press('Favourites')
      expect(titles()).toEqual(['Draughts'])
      await userEvent.type(screen.getByRole('searchbox'), 'chess')
      expect(screen.getByRole('status')).toHaveTextContent('No favourites match')
    })

    it('puts the dailies left to finish first, then the finished ones, then the rest', async () => {
      const list = [...several.map((g) => ({ ...g, daily: g.slug !== 'backgammon' })), { ...game, slug: 'go', title: 'Go', daily: true }]
      const now = new Date()
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      localStorage.setItem('games_dailies_done', JSON.stringify({ chess: today, go: '2020-01-01' }))
      renderWithApp(<Landing games={list} />)
      const calendars = () => screen.getAllByRole('img', { name: /^Daily/ }).map((mark) => `${mark.getAttribute('aria-label')} ${mark.textContent}`)
      for (const sort of ['A–Z', 'Daily']) {
        await press(sort)
        expect(calendars().sort()).toEqual(['Daily done', 'Daily left to play', 'Daily left to play'].map((name) => `${name} ${now.getDate()}`))
        expect(screen.getAllByRole('button', { name: /^Favourite / })).toHaveLength(4)
      }
      expect(titles()).toEqual(['Draughts', 'Go', 'Chess', 'Backgammon'])

      localStorage.setItem('games_dailies_done', JSON.stringify({ chess: today, go: today }))
      act(() => void window.dispatchEvent(new Event('pageshow')))
      expect(titles()).toEqual(['Draughts', 'Chess', 'Go', 'Backgammon'])

      await press('Daily')
      expect(titles()).toEqual(['Chess', 'Go', 'Draughts', 'Backgammon'])
      await press('Daily, finished first')
      expect(titles()).toEqual(['Draughts', 'Chess', 'Go', 'Backgammon'])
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

    it('ignores saved favourites it cannot read', async () => {
      localStorage.setItem('games_hub_favourites', '{broken')
      renderWithApp(<Landing games={several} />)
      expect(titles()).toHaveLength(3)
    })
  })
})
