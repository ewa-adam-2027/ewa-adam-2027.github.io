import { useInvitation } from '../invitation.js'
import { Bouquet, FloatingFlowers } from './Ornaments.jsx'
import { EncryptedPicture, Picture } from './Illustrations.jsx'
import LanguageSwitch from './LanguageSwitch.jsx'
import { useTheme } from '../theme.js'
import { useLanguage, useTexts } from '../i18n.js'
import { formatDate } from '../texts.js'

// Przy bardzo dużym tekście data może się zawinąć – tylko po kropce (dd.mm. / rrrr), nie w środku liczby.
// Data po angielsku („10 July 2027”) zawija się po spacjach.
const breakableDate = (date) =>
  date.split('.').flatMap((part, i) => (i ? ['.', <wbr key={i} />, part] : [part]))

export default function Hero() {
  const { couple, wedding } = useInvitation()
  const { lang } = useLanguage()
  const t = useTexts()
  // Motyw klasyczny ma własną ilustrację Pary Młodej (biel i złoto).
  const illustration = useTheme() === 'classic' ? 'classicCouple' : 'couple'
  return (
    <header className="hero">
      <LanguageSwitch />
      <FloatingFlowers />
      <div className="hero__card">
        <Bouquet />
        <p className="hero__lead">{t.heroLead}</p>
        <h1 className="hero__title">{t.title}</h1>
        <p className="hero__names">
          <span>{couple.bride}</span>
          {/* czytnik ekranu czyta „i” / „and” zamiast nazwy znaku „&” */}
          <span className="hero__amp" aria-hidden="true">
            &amp;
          </span>
          <span className="sr-only"> {t.and} </span>
          <span>{couple.groom}</span>
        </p>
        {couple.encryptedPhoto ? (
          <EncryptedPicture photo={couple.encryptedPhoto} kind={illustration} alt={t.coupleAlt} className="hero__picture" />
        ) : (
          <Picture photo={couple.photo} kind={illustration} alt={t.coupleAlt} className="hero__picture" />
        )}
        <p className="hero__date">{breakableDate(formatDate(wedding.date, lang))}</p>
        <p className="hero__text">{t.heroText}</p>
        <a className="btn btn--ghost" href="#miejsca">
          {t.heroButton}
        </a>
      </div>
    </header>
  )
}
