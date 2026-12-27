import { createContext, useContext } from 'react'
import type { RuntimeConfig } from '../lib/config'
import type { Theme } from '../lib/theme'

export interface AppContextValue {
  theme: Theme
  toggleTheme: () => void
  config: RuntimeConfig
}

export const AppContext = createContext<AppContextValue | null>(null)

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
