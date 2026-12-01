import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { Palette, palettes } from '@/lib/theme'

interface ThemeContextValue {
  mode: 'light'
  theme: Palette
  toggle: () => void
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'light',
  theme: palettes.light,
  toggle: () => {},
})

export function ThemeProvider({ children }: { children: ReactNode }) {
  const value = useMemo<ThemeContextValue>(
    () => ({
      mode: 'light',
      theme: palettes.light,
      toggle: () => {},
    }),
    [],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext)
}
