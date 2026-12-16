import { Bouquet, FloatingFlowers } from './Ornaments.jsx'
import LanguageSwitch from './LanguageSwitch.jsx'
import { useTexts } from '../i18n.js'

// Widok bez klucza: sama oprawa graficzna, bez żadnych danych zaproszenia.
// Komunikaty (bez klucza, zły klucz, błąd, stara przeglądarka) są w texts.js w obu językach.
export default function Locked({ reason }) {
  const t = useTexts()
  return (
    <main className="hero hero--locked">
      <LanguageSwitch />
      <FloatingFlowers />
      <div className="hero__card">
        <Bouquet />
        <p className="hero__lead">{t.lockedLead}</p>
        <h1 className="hero__title">{t.title}</h1>
        <p className="hero__text">{t.locked[reason] ?? t.locked['no-key']}</p>
      </div>
    </main>
  )
}
