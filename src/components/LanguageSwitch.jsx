import { useCallback, useLayoutEffect, useMemo, useState } from 'react'
import { LANGUAGES } from '../texts.js'
import { LanguageContext, applyDocumentLanguage, saveLanguage, useLanguage, useTexts } from '../i18n.js'

// Dostarcza bieżący język całej stronie; zmiana języka od razu ustawia <html lang>, tytuł i opis strony.
export function LanguageProvider({ initial, children }) {
  const [lang, setLangState] = useState(initial)
  const setLang = useCallback((next) => {
    saveLanguage(next)
    setLangState(next)
  }, [])
  useLayoutEffect(() => applyDocumentLanguage(lang), [lang])
  const value = useMemo(() => ({ lang, setLang }), [lang, setLang])
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

// Mały przełącznik „PL | EN” w prawym górnym rogu. Przyciski z aria-pressed; czytnik ekranu słyszy
// „PL – polski” / „EN – English” (widoczny skrót jest częścią nazwy – sterowanie głosem „kliknij EN”).
export default function LanguageSwitch() {
  const { lang, setLang } = useLanguage()
  const t = useTexts()
  return (
    <div className="lang-switch" role="group" aria-label={t.switchLabel}>
      {LANGUAGES.map((code, i) => (
        <span key={code} className="lang-switch__item">
          {i > 0 && (
            <span className="lang-switch__sep" aria-hidden="true">
              |
            </span>
          )}
          <button
            type="button"
            lang={code}
            className="lang-switch__btn"
            aria-pressed={lang === code}
            onClick={() => setLang(code)}
          >
            {code.toUpperCase()}
            <span className="sr-only"> – {t.switchNames[code]}</span>
          </button>
        </span>
      ))}
    </div>
  )
}
