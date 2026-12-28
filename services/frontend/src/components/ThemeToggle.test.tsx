import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithApp } from '../testUtils'
import { ThemeToggle } from './ThemeToggle'

describe('ThemeToggle', () => {
  it('offers the other theme and switches to it when clicked', async () => {
    const toggleTheme = vi.fn()
    renderWithApp(<ThemeToggle />, { context: { theme: 'dark', toggleTheme } })

    await userEvent.click(screen.getByRole('button', { name: 'Use light mode' }))
    expect(toggleTheme).toHaveBeenCalledTimes(1)
  })
})
