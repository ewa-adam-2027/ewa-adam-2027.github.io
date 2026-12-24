// Stałe teksty strony (bez danych zaproszenia) w obu językach: polskim i angielskim.
// Prywatne teksty (opisy miejsc, godziny, autokar…) są w config.json – patrz localize() w i18n.js.
// Czysty JS bez Reacta – testy QA (scripts/qa) importują stąd oczekiwane napisy.
//
// Te same komunikaty dla przeglądarek, które nie uruchomią aplikacji, są też w index.html (stara składnia).

export const LANGUAGES = ['pl', 'en']

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

// Data z config.json ma postać dd.mm.rrrr. Po polsku zostaje bez zmian, po angielsku: „10 July 2027”.
// Inny zapis (np. tekst w obu językach) zostaje taki, jak jest.
export const formatDate = (date, lang) => {
  const match = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(date).trim())
  if (lang !== 'en' || !match || !MONTHS_EN[Number(match[2]) - 1]) return date
  return `${Number(match[1])} ${MONTHS_EN[Number(match[2]) - 1]} ${match[3]}`
}

export const texts = {
  pl: {
    // nagłówek strony (<title>, opis)
    pageTitle: 'Zaproszenie na ślub',
    pageDescription: 'Zaproszenie na ślub i wesele – szczegóły, dojazd i potwierdzenie obecności.',

    // przełącznik języka
    switchLabel: 'Język / Language',
    switchNames: { pl: 'polski', en: 'English' },

    // widok bez klucza i komunikaty
    lockedLead: 'Zaproszenie',
    title: 'Ślub i Wesele',
    locked: {
      'no-key': 'Aby zobaczyć zaproszenie, zeskanuj kod QR z papierowego zaproszenia.',
      'bad-key': 'Ten link jest niepełny albo nieaktualny. Zeskanuj ponownie kod QR z papierowego zaproszenia.',
      error: 'Nie udało się wczytać zaproszenia. Sprawdź połączenie z internetem i odśwież stronę.',
      unsupported:
        'Ta przeglądarka nie potrafi otworzyć zaproszenia – prawdopodobnie jest zbyt stara. Zaktualizuj ją (np. w Sklepie Google Play) albo skopiuj ten link i otwórz go w aktualnej przeglądarce Chrome lub Firefox.',
    },

    // nagłówek zaproszenia
    heroLead: 'Z radością zapraszamy na',
    and: 'i', // czytnik ekranu zamiast „&” między imionami
    coupleAlt: 'Para Młoda',
    heroText:
      'Będzie nam niezmiernie miło, jeśli zechcecie być z nami w tym wyjątkowym dniu – podczas ceremonii zaślubin, a następnie na przyjęciu weselnym.',
    heroButton: 'Gdzie i kiedy?',
    illustrations: {
      couple: 'Ilustracja: Panna Młoda i Pan Młody',
      classicCouple: 'Ilustracja: Panna Młoda i Pan Młody',
      church: 'Ilustracja: kościół',
      hall: 'Ilustracja: sala weselna',
      bus: 'Ilustracja: autokar',
    },

    // miejsca
    venuesTitle: 'Gdzie i kiedy',
    venuesSubtitle: 'Najpierw Kościół, potem wspólne świętowanie',
    mapTitle: 'Mapa',
    directionsMobile: 'Prowadź z mojej lokalizacji',
    directionsDesktop: 'Wyznacz trasę w Google Maps',

    // autokar
    busTitle: 'Autokar dla Gości',
    busSubtitle: 'Zadbaliśmy o wygodny dojazd i bezpieczny powrót',
    busOutbound: 'Przyjazd',
    busReturn: 'Powrót',
    busAsk: [
      'Prosimy, dajcie nam znać przy potwierdzeniu obecności, ',
      'czy chcecie skorzystać z autokaru',
      ' i ile osób z Wami pojedzie – dzięki temu zarezerwujemy odpowiednią liczbę miejsc.',
    ],

    // potwierdzenie obecności
    rsvpTitle: 'Potwierdzenie obecności',
    rsvpSubtitle: [
      'Prosimy o informację, czy będziecie z nami – lub o wiadomość w razie nieobecności – do dnia ',
      '.',
    ],
    email: 'E-mail',
    phone: 'Telefon',
    rsvpNote: [
      'Wystarczy jeden e-mail, telefon lub SMS do Panny Młodej albo Pana Młodego. Dajcie też znać, czy chcecie skorzystać z ',
      'autokaru',
      '.',
    ],
    rsvpNoteBusSoon: [
      'Wystarczy jeden e-mail, telefon lub SMS do Panny Młodej albo Pana Młodego. Szczegóły ',
      'autokaru',
      ' podamy później.',
    ],
    rsvpSubject: (bride, groom, date) => `Potwierdzenie obecności – ślub ${bride} & ${groom}, ${date}`,
    rsvpBody: (withBus) =>
      'Dzień dobry!\n\nPotwierdzam / nie potwierdzam (niepotrzebne skreślić) obecność na ślubie i weselu.\n' +
      'Liczba osób: \nImiona i nazwiska: \n' +
      (withBus ? 'Autokar (tak/nie, ile osób): \n' : '') +
      'Uwagi (np. dieta): \n\nPozdrawiam',

    // stopka
    footerThanks: 'Do zobaczenia!',
  },

  en: {
    pageTitle: 'Wedding invitation',
    pageDescription: 'Wedding invitation – details, directions and RSVP.',

    switchLabel: 'Język / Language',
    switchNames: { pl: 'polski', en: 'English' },

    lockedLead: 'Invitation',
    title: 'Wedding & Reception',
    locked: {
      'no-key': 'To see the invitation, please scan the QR code on your paper invitation.',
      'bad-key': 'This link is incomplete or out of date. Please scan the QR code on your paper invitation again.',
      error: 'The invitation could not be loaded. Please check your internet connection and refresh the page.',
      unsupported:
        'This browser cannot open the invitation – it is probably too old. Please update it (e.g. in the Google Play Store) or copy this link and open it in an up-to-date Chrome or Firefox browser.',
    },

    heroLead: 'We joyfully invite you to our',
    and: 'and',
    coupleAlt: 'The bride and groom',
    heroText:
      'It would mean so much to us if you could share this special day with us – at the wedding ceremony and at the reception that follows.',
    heroButton: 'Where and when?',
    illustrations: {
      couple: 'Illustration: the bride and groom',
      classicCouple: 'Illustration: the bride and groom',
      church: 'Illustration: church',
      hall: 'Illustration: wedding reception venue',
      bus: 'Illustration: coach',
    },

    venuesTitle: 'Where and when',
    venuesSubtitle: 'First the church, then the celebration',
    mapTitle: 'Map',
    directionsMobile: 'Directions from my location',
    directionsDesktop: 'Get directions in Google Maps',

    busTitle: 'Coach for Guests',
    busSubtitle: 'A comfortable ride there and a safe journey back',
    busOutbound: 'Getting there',
    busReturn: 'Return',
    busAsk: [
      'When you reply, please let us know ',
      'whether you would like to take the coach',
      ' and how many people will travel with you – so we can reserve enough seats.',
    ],

    rsvpTitle: 'RSVP',
    rsvpSubtitle: [
      'Please let us know whether you will be joining us – or send us a message if you cannot make it – by ',
      '.',
    ],
    email: 'E-mail',
    phone: 'Phone',
    rsvpNote: [
      'A single e-mail, phone call or text message to the bride or the groom is enough. Please also let us know whether you would like to take the ',
      'coach',
      '.',
    ],
    rsvpNoteBusSoon: [
      'A single e-mail, phone call or text message to the bride or the groom is enough. Details of the ',
      'coach',
      ' will follow later.',
    ],
    rsvpSubject: (bride, groom, date) => `RSVP – wedding of ${bride} & ${groom}, ${date}`,
    rsvpBody: (withBus) =>
      'Hello!\n\nI will / will not (delete as appropriate) attend the wedding ceremony and reception.\n' +
      'Number of guests: \nFull names: \n' +
      (withBus ? 'Coach (yes/no, how many people): \n' : '') +
      'Notes (e.g. dietary requirements): \n\nBest wishes',

    footerThanks: 'See you there!',
  },
}
