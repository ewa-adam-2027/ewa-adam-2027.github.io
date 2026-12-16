import { createContext, useContext } from 'react'
import { LANGUAGES, texts } from './texts.js'

// Język strony: polski albo angielski.
//
// Język na start:
//   1. wybór gościa z przełącznika PL | EN (zapamiętany), a jeśli go nie ma –
//   2. główny język telefonu/przeglądarki (navigator.languages[0]): polski (pl, pl-PL…) → polski,
//      każdy inny → angielski.
//
// Wybór z przełącznika pamiętamy tak jak klucz (invitation.js): w history.state bieżącego wpisu
// historii (odświeżenie działa nawet przy zablokowanej pamięci – patrz 0001), w sessionStorage
// i w localStorage (ponowne otwarcie strony później). Język wykryty automatycznie nie jest
// zapisywany – po zmianie języka telefonu strona za nim podąży.
//
// Ta sama logika (w starej składni) jest w index.html – dla komunikatu o zbyt starej przeglądarce.

const STORAGE_KEY = 'zaproszenie-jezyk'
const STATE_FIELD = 'zaproszenieJezyk'

const valid = (lang) => (LANGUAGES.includes(lang) ? lang : null)

const storages = () =>
  ['sessionStorage', 'localStorage'].map((name) => {
    try {
      return window[name] // w Safari z blokadą ciasteczek już sam dostęp rzuca wyjątek
    } catch {
      return null
    }
  })

const languageFromHistory = () => {
  try {
    return valid(history.state?.[STATE_FIELD])
  } catch {
    return null
  }
}

const keepLanguageInHistory = (lang) => {
  try {
    const state = history.state && typeof history.state === 'object' ? history.state : {}
    if (state[STATE_FIELD] === lang) return
    history.replaceState({ ...state, [STATE_FIELD]: lang }, '', window.location.href)
  } catch {
    // np. limit wywołań replaceState – zostaje pamięć przeglądarki
  }
}

const savedLanguage = () => {
  const fromHistory = languageFromHistory()
  if (fromHistory) return fromHistory
  for (const storage of storages()) {
    try {
      const lang = valid(storage?.getItem(STORAGE_KEY))
      if (lang) return lang
    } catch {
      // brak dostępu do pamięci przeglądarki
    }
  }
  return null
}

export const browserLanguage = () => {
  try {
    const first = (navigator.languages && navigator.languages[0]) || navigator.language || ''
    return /^pl\b/i.test(first) ? 'pl' : 'en'
  } catch {
    return 'en'
  }
}

// Język wybrany przełącznikiem (wczytany z pamięci albo kliknięty w tej karcie); null = automatyczny.
let chosen = null

export const initialLanguage = () => {
  chosen = savedLanguage()
  return chosen ?? browserLanguage()
}

// Zapamiętuje wybór gościa z przełącznika.
export const saveLanguage = (lang) => {
  chosen = lang
  keepLanguageInHistory(lang)
  for (const storage of storages()) {
    try {
      storage?.setItem(STORAGE_KEY, lang)
    } catch {
      // tryb prywatny / zablokowana pamięć – wystarczy stan historii
    }
  }
}

// Linki w obrębie strony (#miejsca…) tworzą nowy wpis historii z pustym stanem, a „wstecz” wraca do
// wpisu z wcześniejszym wyborem. Dopisujemy do niego bieżący wybór, żeby odświeżenie go nie gubiło
// (także przy zablokowanej pamięci). Jak przy kluczu: „popstate” od razu, „hashchange” chwilę później.
export const followHashNavigation = () => {
  const attach = () => {
    if (chosen && languageFromHistory() !== chosen) keepLanguageInHistory(chosen)
  }
  window.addEventListener('popstate', attach)
  window.addEventListener('hashchange', attach)
}

// <html lang>, tytuł karty i opis strony w bieżącym języku.
export const applyDocumentLanguage = (lang) => {
  const t = texts[lang]
  document.documentElement.lang = lang
  document.title = t.pageTitle
  document.querySelector('meta[name="description"]')?.setAttribute('content', t.pageDescription)
}

// Teksty z config.json mogą mieć wersję angielską: { "pl": "…", "en": "…" } (także listy, np. bus.lead).
// Bez wersji angielskiej zostaje polska; zwykły tekst (bez wariantów) jest taki sam w obu językach.
const isLocalized = (value) =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.keys(value).length > 0 &&
  Object.keys(value).every((k) => LANGUAGES.includes(k))

export const localize = (value, lang) => {
  if (isLocalized(value)) return localize(value[lang] ?? value.pl ?? value.en, lang)
  if (Array.isArray(value)) return value.map((v) => localize(v, lang))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, localize(v, lang)]))
  }
  return value
}

export const LanguageContext = createContext({ lang: 'pl', setLang: () => {} })

export const useLanguage = () => useContext(LanguageContext)

export const useTexts = () => texts[useContext(LanguageContext).lang]
