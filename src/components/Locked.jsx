import { Bouquet, FloatingFlowers } from './Ornaments.jsx'

const messages = {
  'no-key': 'Aby zobaczyć zaproszenie, zeskanuj kod QR z papierowego zaproszenia.',
  'bad-key':
    'Ten link jest niepełny albo nieaktualny. Zeskanuj ponownie kod QR z papierowego zaproszenia.',
  error: 'Nie udało się wczytać zaproszenia. Sprawdź połączenie z internetem i odśwież stronę.',
  // Ten sam tekst jest w index.html (komunikat dla przeglądarek, które nie uruchomią aplikacji).
  unsupported:
    'Ta przeglądarka nie potrafi otworzyć zaproszenia – prawdopodobnie jest zbyt stara. Zaktualizuj ją (np. w Sklepie Google Play) albo skopiuj ten link i otwórz go w aktualnej przeglądarce Chrome lub Firefox.',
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
