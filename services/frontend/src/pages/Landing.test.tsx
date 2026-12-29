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

    it('sorts alphabetically until Latest is chosen', async () => {
      renderWithApp(<Landing games={several} />)
      expect(titles()).toEqual(['Backgammon', 'Chess', 'Draughts'])
      await press('Latest')
      expect(titles()).toEqual(['Backgammon', 'Draughts', 'Chess'])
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
      await press('Daily')
      expect(titles()).toEqual(['Draughts', 'Go', 'Chess', 'Backgammon'])
      expect(screen.getAllByText('Daily done')).toHaveLength(1)

      localStorage.setItem('games_dailies_done', JSON.stringify({ chess: today, go: today }))
      act(() => void window.dispatchEvent(new Event('pageshow')))
      expect(titles()).toEqual(['Draughts', 'Chess', 'Go', 'Backgammon'])
    })

    it('keeps a custom order, leaves out the hidden games, and puts new games last', async () => {
      const { unmount } = renderWithApp(<Landing games={several} />)
      await press('Custom')
      expect(titles()).toEqual(['Backgammon', 'Chess', 'Draughts'])
      await press('Edit order')
      expect(screen.getByRole('button', { name: 'Move Backgammon up' })).toBeDisabled()
      await press('Move Draughts up')
      await press('Move Draughts up')
      await userEvent.click(screen.getByRole('checkbox', { name: 'Chess' }))
      await press('Done')
      expect(titles()).toEqual(['Draughts', 'Backgammon'])
      unmount()

      renderWithApp(<Landing games={[...several, { ...game, slug: 'arimaa', title: 'Arimaa' }]} />)
      expect(titles()).toEqual(['Draughts', 'Backgammon', 'Arimaa'])
      await press('A–Z')
      expect(titles()).toHaveLength(4)
    })

    it('says how to bring games back when every one is hidden', () => {
      localStorage.setItem('games_hub_view', 'custom')
      localStorage.setItem('games_hub_custom', JSON.stringify({ hidden: several.map((g) => g.slug) }))
      renderWithApp(<Landing games={several} />)
      expect(screen.getByRole('status')).toHaveTextContent('Every game is hidden')
    })

    it('opens on the view chosen last time', async () => {
      const { unmount } = renderWithApp(<Landing games={several} />)
      await press('Latest')
      unmount()

      renderWithApp(<Landing games={several} />)
      expect(screen.getByRole('button', { name: 'Latest' })).toHaveAttribute('aria-pressed', 'true')
      expect(titles()).toEqual(['Backgammon', 'Draughts', 'Chess'])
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
