import { screen } from '@testing-library/react'
import { games } from '../lib/games'
import { renderWithApp } from '../testUtils'
import { Landing } from './Landing'

const game = { slug: 'chess', title: 'Chess', description: 'Checkmate.', live: true }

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
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(games.map((g) => g.title))
  })
})
