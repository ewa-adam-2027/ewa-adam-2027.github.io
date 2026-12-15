import { useInvitation } from '../invitation.js'
import { Bouquet, FloatingFlowers } from './Ornaments.jsx'
import { Picture } from './Illustrations.jsx'
import { useTheme } from '../theme.js'

// Przy bardzo dużym tekście data może się zawinąć – tylko po kropce (dd.mm. / rrrr), nie w środku liczby.
const breakableDate = (date) =>
  date.split('.').flatMap((part, i) => (i ? ['.', <wbr key={i} />, part] : [part]))

export default function Hero() {
  const { couple, wedding } = useInvitation()
  // Motyw klasyczny ma własną ilustrację Pary Młodej (biel i złoto).
  const classic = useTheme() === 'classic'
  return (
    <header className="hero">
      <FloatingFlowers />
      <div className="hero__card">
        <Bouquet />
        <p className="hero__lead">Z radością zapraszamy na</p>
        <h1 className="hero__title">Ślub i Wesele</h1>
        <p className="hero__names">
          <span>{couple.bride}</span>
          {/* czytnik ekranu czyta „i” zamiast nazwy znaku „&” */}
          <span className="hero__amp" aria-hidden="true">
            &amp;
          </span>
          <span className="sr-only"> i </span>
          <span>{couple.groom}</span>
        </p>
        <Picture
          photo={couple.photo}
          kind={classic ? 'classicCouple' : 'couple'}
          alt="Para Młoda"
          className="hero__picture"
        />
        <p className="hero__date">{breakableDate(wedding.date)}</p>
        <p className="hero__text">
          Będzie nam niezmiernie miło, jeśli zechcecie być z nami w tym wyjątkowym dniu –
          podczas ceremonii zaślubin, a następnie na przyjęciu weselnym.
        </p>
        <a className="btn btn--ghost" href="#miejsca">
          Gdzie i kiedy?
        </a>
      </div>
    </header>
  )
}
