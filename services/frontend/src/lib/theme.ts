import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

declare global {
  interface Window {
    /** Defined by public/theme.js, which every page loads first. */
    siteTheme: {
      get: () => Theme
      toggle: () => void
      subscribe: (listener: () => void) => () => void
    }
  }
}

export function useTheme(): { theme: Theme; toggleTheme: () => void } {
  const { get, toggle, subscribe } = window.siteTheme
  return { theme: useSyncExternalStore(subscribe, get), toggleTheme: toggle }
}
