import { Bouquet, FloatingFlowers } from './Ornaments.jsx'

const messages = {
  'no-key': 'Aby zobaczyć zaproszenie, zeskanuj kod QR z papierowego zaproszenia.',
  'bad-key':
    'Ten link jest niepełny albo nieaktualny. Zeskanuj ponownie kod QR z papierowego zaproszenia.',
  error: 'Nie udało się wczytać zaproszenia. Sprawdź połączenie z internetem i odśwież stronę.',
}

// Widok bez klucza: sama oprawa graficzna, bez żadnych danych zaproszenia.
export default function Locked({ reason }) {
  return (
    <header className="hero hero--locked">
      <FloatingFlowers />
      <div className="hero__card">
        <Bouquet />
        <p className="hero__lead">Zaproszenie</p>
        <h1 className="hero__title">Ślub i Wesele</h1>
        <p className="hero__text">{messages[reason] ?? messages['no-key']}</p>
      </div>
    </header>
  )
}
