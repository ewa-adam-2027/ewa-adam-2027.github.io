import { useInvitation } from './invitation.js'
import { useScrollMemory } from './scroll.js'
import Hero from './components/Hero.jsx'
import Venues from './components/Venues.jsx'
import Bus from './components/Bus.jsx'
import Rsvp from './components/Rsvp.jsx'
import { Bouquet, Divider } from './components/Ornaments.jsx'
import { useLanguage, useTexts } from './i18n.js'
import { formatDate } from './texts.js'

export default function App() {
  const { couple, wedding } = useInvitation()
  const { lang } = useLanguage()
  const t = useTexts()
  useScrollMemory()
  return (
    <>
      <Hero />
      <main>
        <Divider />
        <Venues />
        <Divider />
        <Bus />
        <Divider />
        <Rsvp />
      </main>
      <footer className="footer">
        <Bouquet />
        <p className="footer__names">
          {couple.bride}{' '}
          <span className="footer__amp" aria-hidden="true">
            &amp;
          </span>
          <span className="sr-only">{t.and}</span> {couple.groom}
        </p>
        <p className="footer__date">{formatDate(wedding.date, lang)}</p>
        <p className="footer__thanks">{t.footerThanks}</p>
      </footer>
    </>
  )
}
