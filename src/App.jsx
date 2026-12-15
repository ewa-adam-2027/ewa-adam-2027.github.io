import { useInvitation } from './invitation.js'
import { useScrollMemory } from './scroll.js'
import Hero from './components/Hero.jsx'
import Venues from './components/Venues.jsx'
import Bus from './components/Bus.jsx'
import Rsvp from './components/Rsvp.jsx'
import { Bouquet, Divider } from './components/Ornaments.jsx'

export default function App() {
  const { couple, wedding } = useInvitation()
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
          <span className="sr-only">i</span> {couple.groom}
        </p>
        <p className="footer__date">{wedding.date}</p>
        <p className="footer__thanks">Do zobaczenia!</p>
      </footer>
    </>
  )
}
