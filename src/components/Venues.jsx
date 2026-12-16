import { useState } from 'react'
import { useInvitation } from '../invitation.js'
import { directionsUrl, isMobileDevice, mapEmbedUrl } from '../maps.js'
import { Picture } from './Illustrations.jsx'
import { Emblem } from './Ornaments.jsx'
import { useLanguage, useTexts } from '../i18n.js'

function VenueCard({ venue, mobile }) {
  const { lang } = useLanguage()
  const t = useTexts()
  const query = `${venue.name}, ${venue.address}`
  return (
    <article className="venue" id={venue.id}>
      <div className="venue__badge">
        <Emblem size={34} petals={6} />
        <span>{venue.label}</span>
      </div>
      <Picture photo={venue.photo} kind={venue.illustration} alt={venue.name} className="venue__picture" />
      <div className="venue__body">
        <p className="venue__time">{venue.time}</p>
        <h3 className="venue__name">{venue.name}</h3>
        <p className="venue__address">{venue.address}</p>
        <p className="venue__desc">{venue.description}</p>
      </div>
      <div className="venue__map">
        <iframe
          title={`${t.mapTitle} – ${venue.name}`}
          src={mapEmbedUrl(venue.coords ?? query, lang)}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />
      </div>
      <a className="btn" href={directionsUrl(query, mobile)} target="_blank" rel="noopener noreferrer">
        {mobile ? t.directionsMobile : t.directionsDesktop}
        {/* czytnik ekranu: dokąd prowadzi przycisk (oba przyciski wyglądają tak samo) */}
        <span className="sr-only"> – {venue.name}</span>
      </a>
    </article>
  )
}

export default function Venues() {
  const { venues } = useInvitation()
  const t = useTexts()
  // Na telefonie link uruchamia nawigację z bieżącej lokalizacji. Wykrywamy od razu przy pierwszym
  // renderze (strona działa tylko w przeglądarce), żeby nigdy nie pokazać linku dla komputera.
  const [mobile] = useState(isMobileDevice)

  return (
    <section className="section" id="miejsca">
      <h2 className="section__title">{t.venuesTitle}</h2>
      <p className="section__subtitle">{t.venuesSubtitle}</p>
      <div className="venues">
        {venues.map((venue) => (
          <VenueCard key={venue.id} venue={venue} mobile={mobile} />
        ))}
      </div>
    </section>
  )
}
