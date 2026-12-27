import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithApp } from '../testUtils'
import { NavBar } from './NavBar'

describe('NavBar', () => {
  it('links the brand to the hub', () => {
    renderWithApp(<NavBar />)
    expect(screen.getByRole('link', { name: 'Example App' })).toHaveAttribute('href', '/')
  })

  it('toggles the theme when the icon button is clicked', async () => {
    const toggleTheme = vi.fn()
    renderWithApp(<NavBar />, { context: { toggleTheme } })

    await userEvent.click(screen.getByRole('button', { name: 'Toggle dark mode' }))
    expect(toggleTheme).toHaveBeenCalledTimes(1)
  })
})
