import type { ReactNode } from 'react'
import type { RuntimeConfig } from '../lib/config'
import { useTheme } from '../lib/theme'
import { AppContext } from './AppContext'

export function AppProvider({ children, config }: { children: ReactNode; config: RuntimeConfig }) {
  const { theme, toggleTheme } = useTheme()
  return <AppContext.Provider value={{ theme, toggleTheme, config }}>{children}</AppContext.Provider>
}
