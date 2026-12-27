import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { AppContext, type AppContextValue } from './context/AppContext'

export function renderWithApp(ui: ReactElement, { context }: { context?: Partial<AppContextValue> } = {}) {
  const value: AppContextValue = {
    theme: 'light',
    toggleTheme: () => {},
    config: { siteUrl: 'https://app.example.com', siteName: 'Example App' },
    ...context,
  }
  return render(
    <MemoryRouter>
      <AppContext.Provider value={value}>{ui}</AppContext.Provider>
    </MemoryRouter>,
  )
}
