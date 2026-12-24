import { useInvitation } from '../invitation.js'
import { Emblem } from './Ornaments.jsx'
import { useTexts } from '../i18n.js'

function BusIllustration() {
  const t = useTexts()
  return (
    <svg className="bus__art" viewBox="0 0 320 130" role="img" aria-label={t.illustrations.bus}>
      <path d="M0 116 H320" stroke="var(--sage)" strokeWidth="2" strokeDasharray="10 8" />
      <rect x="30" y="24" width="250" height="78" rx="18" fill="var(--sky)" />
      <rect x="30" y="72" width="250" height="14" fill="var(--rose)" opacity="0.8" />
      {/* ludowy szlaczek na burcie */}
      {[60, 100, 140, 180, 220, 260].map((x, i) => (
        <g key={x} transform={`translate(${x} 79)`}>
          {[0, 90, 180, 270].map((r) => (
            <ellipse key={r} rx="2.4" ry="4.5" cy="-3" fill={i % 2 ? 'var(--butter)' : '#fff'} transform={`rotate(${r})`} />
          ))}
        </g>
      ))}
      {[50, 98, 146, 194].map((x) => (
        <rect key={x} x={x} y="36" width="38" height="28" rx="6" fill="#fff" opacity="0.9" />
      ))}
      <rect x="242" y="36" width="28" height="46" rx="6" fill="var(--lavender)" />
      <rect x="276" y="44" width="6" height="18" rx="3" fill="var(--butter)" />
      {[80, 230].map((x) => (
        <g key={x}>
          <circle cx={x} cy="104" r="14" fill="var(--ink)" />
          <circle cx={x} cy="104" r="6" fill="var(--paper)" />
        </g>
      ))}
      {/* serce na dachu */}
      <path
        d="M155 16 C 155 9, 145 8, 145 16 C 145 22, 155 26, 155 30 C 155 26, 165 22, 165 16 C 165 8, 155 9, 155 16 Z"
        fill="var(--rose-deep)"
      />
    </svg>
  )
}

function Route({ title, stops, note }) {
  return (
    <div className="route">
      <h3 className="route__title">{title}</h3>
      <ol className="route__stops">
        {stops.map((stop) => (
          <li key={stop.place} className="route__stop">
            <span className="route__dot" aria-hidden="true" />
            <span className="route__place">{stop.place}</span>
            <span className="route__meta">{[stop.time, stop.note].filter(Boolean).join(' · ')}</span>
          </li>
        ))}
      </ol>
      {note && <p className="route__note">{note}</p>}
    </div>
  )
}

export default function Bus() {
  const { bus } = useInvitation()
  const t = useTexts()
  // Autokar jeszcze nieustalony: „bus.soon” w config.json pokazuje samą zapowiedź zamiast trasy.
  // Po ustaleniu szczegółów wystarczy usunąć to pole.
  if (bus.soon) {
    return (
      <section className="section" id="autokar">
        <h2 className="section__title">{t.busTitle}</h2>
        <div className="bus">
          <BusIllustration />
          <p className="bus__lead bus__lead--soon">{bus.soon}</p>
        </div>
      </section>
    )
  }
  return (
    <section className="section" id="autokar">
      <h2 className="section__title">{t.busTitle}</h2>
      <p className="section__subtitle">{t.busSubtitle}</p>
      <div className="bus">
        <BusIllustration />
        {/* Tekst z danych zaproszenia; fragmenty { "strong": "…" } są pogrubione. */}
        <p className="bus__lead">
          {bus.lead.map((part, i) => (typeof part === 'string' ? part : <strong key={i}>{part.strong}</strong>))}
        </p>
        <div className="routes">
          <Route title={t.busOutbound} stops={bus.outbound} />
          <Route title={t.busReturn} stops={bus.return} note={bus.returnNote} />
        </div>
        <div className="bus__ask">
          <Emblem size={40} petals={6} outer="var(--sky)" inner="var(--butter)" center="var(--rose)" />
          <p>
            {t.busAsk[0]}
            <strong>{t.busAsk[1]}</strong>
            {t.busAsk[2]}
          </p>
        </div>
      </div>
    </section>
  )
}
