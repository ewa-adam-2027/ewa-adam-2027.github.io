import { useInvitation } from '../invitation.js'
import { Emblem } from './Ornaments.jsx'
import { useLanguage, useTexts } from '../i18n.js'
import { formatDate } from '../texts.js'

// Gotowa wiadomość e-mail (temat i treść w języku strony).
const mailto = (email, couple, date, t, busSoon) => {
  const subject = t.rsvpSubject(couple.bride, couple.groom, date)
  const body = t.rsvpBody(!busSoon)
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

const tel = (phone) => `tel:${phone.replace(/\s+/g, '')}`

export default function Rsvp() {
  const { bus, contacts, couple, wedding } = useInvitation()
  const { lang } = useLanguage()
  const t = useTexts()
  // Dopóki autokar jest nieustalony (bus.soon), nie pytamy o niego gości.
  const note = bus.soon ? t.rsvpNoteBusSoon : t.rsvpNote
  return (
    <section className="section section--rsvp" id="potwierdzenie">
      <h2 className="section__title">{t.rsvpTitle}</h2>
      <p className="section__subtitle">
        {t.rsvpSubtitle[0]}
        <strong>{formatDate(wedding.rsvpDeadline, lang)}</strong>
        {t.rsvpSubtitle[1]}
      </p>
      <div className="contacts">
        {contacts.map((c) => (
          <div className="contact" key={c.role}>
            <Emblem size={48} petals={8} outer="var(--lavender)" inner="var(--butter)" center="var(--rose)" />
            <p className="contact__role">{c.role}</p>
            <h3 className="contact__name">{c.name}</h3>
            {/* ikony tylko na ekranie, czytnik ekranu słyszy „E-mail” / „Telefon” („Phone”) */}
            <a className="contact__link" href={mailto(c.email, couple, formatDate(wedding.date, lang), t, Boolean(bus.soon))}>
              <span aria-hidden="true">✉ </span>
              <span className="sr-only">{t.email}: </span>
              {c.email}
            </a>
            <a className="contact__link" href={tel(c.phone)}>
              <span aria-hidden="true">☎ </span>
              <span className="sr-only">{t.phone}: </span>
              {c.phone}
            </a>
          </div>
        ))}
      </div>
      <p className="rsvp__note">
        {note[0]}
        <a href="#autokar">{note[1]}</a>
        {note[2]}
      </p>
    </section>
  )
}
