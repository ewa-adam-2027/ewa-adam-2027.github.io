import { createContext, useContext } from 'react'

// Motyw strony ustawia atrybut <html data-theme="..."> w index.html.
// Obecnie: 'classic' (biel, złoto i koronka). Pozostałe motywy w kodzie: 'folk' (ludowy),
// 'lace' (koronka i lawenda) – nie są publikowane.
export const currentTheme = () => document.documentElement.dataset.theme || 'folk'

export const ThemeContext = createContext('folk')

export const useTheme = () => useContext(ThemeContext)
