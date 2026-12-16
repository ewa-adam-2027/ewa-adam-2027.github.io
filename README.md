# Wedding Landing Page

Cyfrowe zaproszenie na ślub i wesele – strona, do której prowadzi kod QR z papierowego zaproszenia.

Sekcje: zaproszenie → miejsca (mapy Google + wyznaczanie trasy) → potwierdzenie obecności.
Po polsku i po angielsku (przełącznik PL | EN, język na start z telefonu) – patrz „Wersja angielska”.

## Uruchomienie

```bash
npm install
npm run dev
```

## Wygląd

Publikowana jest jedna strona – [`index.html`](index.html) z motywem **klasycznym – biel, złoto i koronka**,
w nagłówku Para Młoda (`<html data-theme="classic">`). Kolory i wygląd: [`src/theme-classic.css`](src/theme-classic.css),
ozdoby: [`src/components/ClassicOrnaments.jsx`](src/components/ClassicOrnaments.jsx).

W kodzie zostały też motywy `folk` (ludowy) i `lace` (koronka i lawenda) – nie są publikowane;
aby wrócić do któregoś, wystarczy zmienić `data-theme` w `index.html`.

## Dane zaproszenia i dostęp przez kod QR

W repozytorium **nie ma** prawdziwych danych. Imiona, data, adresy, autokar, e-maile i telefony są:

- lokalnie w `config.json` (nie trafia do gita; wzór z placeholderami: [`config.example.json`](config.example.json)),
- na GitHubie w sekrecie `WEDDING_CONFIG`.

Przy budowaniu [`scripts/encrypt-config.mjs`](scripts/encrypt-config.mjs) szyfruje je (AES-GCM,
uwierzytelnione) kluczem z `.wedding-key` / sekretu `WEDDING_KEY` do `zaproszenie.enc`. Publikowany jest tylko szyfrogram.
Klucz jest w adresie z kodu QR po znaku `#` (`https://…/#k=<klucz>`) – tej części adresu przeglądarka
nie wysyła do serwera. Bez klucza strona pokazuje tylko prośbę o zeskanowanie kodu QR.
Po pierwszym otwarciu klucz zostaje zapamiętany w przeglądarce gościa i znika z paska adresu.

Pierwsze uruchomienie lokalnie:

```bash
cp config.example.json config.json          # i uzupełnij dane
npm run encrypt -- --new-key                # tworzy .wedding-key (tylko raz!)
npm run dev                                 # wypisze adres podglądu z kluczem
```

Zmiana danych na stronie – zaktualizuj sekret (klucz i kody QR zostają te same):

```bash
gh secret set WEDDING_CONFIG < config.json
gh workflow run deploy.yml --ref develop
```

**Klucz:** przechowuj `.wedding-key` w bezpiecznym miejscu (np. menedżer haseł). To losowe 16 bajtów
(128 bitów, AES-128-GCM; 22 znaki w adresie) – krótki link daje mniej gęsty kod QR. Strona przyjmuje też
dawny, dłuższy klucz 32-bajtowy (AES-256-GCM, 43 znaki; `--new-key --long`), ale jego kod QR jest gęstszy.

Zmiana klucza unieważnia wszystkie wydrukowane kody QR i zapamiętany klucz w przeglądarkach gości
(strona poprosi wtedy o ponowne zeskanowanie). Kolejność:

```bash
npm run encrypt -- --new-key --force         # nowy klucz w .wedding-key
gh secret set WEDDING_KEY < .wedding-key     # klucz dla GitHub Actions
gh workflow run deploy.yml --ref develop     # wdrożenie strony zaszyfrowanej nowym kluczem
npm run qr -- https://ewa-adam-2027.github.io/   # nowy kod QR do druku
```

Po wdrożeniu sprawdź, że nowy kod QR otwiera zaproszenie, a stary link już nie.

### Wersja angielska

Strona jest po polsku i po angielsku. Język na start: wybór gościa z przełącznika **PL | EN** (w prawym
górnym rogu każdego widoku; zapamiętany jak klucz – po odświeżeniu, po linkach `#…`, także przy
zablokowanej pamięci przeglądarki), a bez niego język telefonu: polski (`pl`, `pl-PL`…) → PL, każdy inny → EN.
Komunikaty przed odszyfrowaniem (prośba o kod QR, zły link, zbyt stara przeglądarka w `index.html`)
też są w obu językach. Adres i link z kodu QR (`#k=<klucz>`) się nie zmieniają.

Stałe teksty strony (tytuły sekcji, przyciski, komunikaty, opisy dla czytników ekranu, e-mail RSVP)
są w kodzie: [`src/texts.js`](src/texts.js). Prywatne teksty z `config.json` mogą mieć wersję angielską –
zamiast tekstu obiekt `{ "pl": "…", "en": "…" }` (także dla list, np. `bus.lead`):

```json
"description": { "pl": "Uroczysta msza święta…", "en": "A solemn holy mass…" },
"lead": { "pl": ["Dla Gości…", { "strong": "…" }, "…"], "en": ["For Guests…", { "strong": "…" }, "…"] }
```

- Bez `"en"` (albo przy zwykłym tekście, jak w starym `config.json`) strona po angielsku pokazuje polski tekst –
  stary `config.json` działa bez zmian. `"pl"` jest obowiązkowe (`npm run encrypt` sprawdza kształt).
- Tłumaczy się: `label`, `time`, `description` miejsc, `bus.lead`, `time` / `note` przystanków
  (ewentualnie opisowe `place`, np. „Kościół w [miejscowości]”), `bus.returnNote`, `role` kontaktów.
  Imiona, nazwy, adresy, współrzędne, e-maile i telefony zostają w jednym języku.
- Datę (`wedding.date`, `wedding.rsvpDeadline`, zapis `dd.mm.rrrr`) strona sama pokazuje po angielsku
  („10 July 2027”).
- Angielskie teksty są tak samo prywatne jak polskie: tylko w `config.json` i sekrecie `WEDDING_CONFIG`
  (po zmianie: `gh secret set WEDDING_CONFIG < config.json`). Wzór: [`config.example.json`](config.example.json).

Zdjęcia: pliki w `public/photos/` **nie są szyfrowane** – każdy może je pobrać, a w publicznym
repozytorium są widoczne. Ścieżkę ustawia się w danych, np. `"photo": "./photos/para.jpg"`.
Dopóki `photo` jest `null`, wyświetlana jest ilustracja.

## Gałęzie i wdrożenie

- `feature` – bieżące prace,
- `develop` – każdy push uruchamia GitHub Actions ([`deploy.yml`](.github/workflows/deploy.yml)) i publikuje stronę na GitHub Pages.

Jednorazowa konfiguracja repozytorium na GitHubie:

1. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. **Settings → Environments → github-pages → Deployment branches**: dodaj `develop`
   (albo ustaw `develop` jako gałąź domyślną) – inaczej wdrożenie zostanie zablokowane.
3. **Settings → Secrets and variables → Actions**: sekrety `WEDDING_CONFIG` i `WEDDING_KEY`.

Strona: **https://ewa-adam-2027.github.io/** (repozytorium `ewa-adam-2027/ewa-adam-2027.github.io`).
Ma znacznik `noindex`, więc nie pojawia się w wyszukiwarkach – trafia się na nią z kodu QR.

## Wspierane przeglądarki

Minimalne wersje (ustawione w [`vite.config.js`](vite.config.js) → `build.target`; nowsza składnia JS
i CSS jest przepisywana przy budowaniu):

| Przeglądarka | Od wersji | Uwagi |
| --- | --- | --- |
| Chrome (Android, komputer), Edge | 88 | także stare telefony z Androidem 5–7, które nie dostają już nowych wersji Chrome |
| Samsung Internet | 15 (silnik Chromium 90) | |
| Firefox (Android, komputer) | 78 | |
| Safari (iPhone / iPad, Mac) | 14 (iOS 14) | |

Skąd te wersje – czego strona potrzebuje:

- **WebCrypto** (`crypto.subtle`, AES-GCM) do odszyfrowania zaproszenia – jest od Chrome 37 / Firefox 34 /
  Safari 11, ale tylko przez HTTPS (GitHub Pages zawsze ma HTTPS),
- **moduły JS** (`<script type="module">`, Chrome 61 / Firefox 60 / Safari 11) i składnia ES2020 (`?.`, `??`),
  do której przepisywany jest kod React 19 i aplikacji,
- `String.prototype.replaceAll` (Chrome 85 / Firefox 77 / Safari 13.1), `history.state` / `replaceState` (wszędzie),
- CSS: `:is()` i `aspect-ratio` (Chrome 88); w starszych Firefoksie i Safari mapa ma stałą wysokość,
  a `100svh` ma zapas `100vh`.

**Starsze przeglądarki** nie dostają pustej strony: mały skrypt w [`index.html`](index.html) (stara składnia ES5)
sprawdza te funkcje, a gdy ich brak albo skrypt aplikacji się nie wczyta, pokazuje komunikat:
„Ta przeglądarka nie potrafi otworzyć zaproszenia – prawdopodobnie jest zbyt stara. Zaktualizuj ją (…)
albo skopiuj ten link i otwórz go w aktualnej przeglądarce Chrome lub Firefox.” Komunikat nie zawiera
żadnych danych, a klucz zostaje w adresie, więc skopiowany link działa w innej przeglądarce.
Nie ma żadnej wersji „awaryjnej” bez szyfrowania.

Testy (Playwright, strona po polsku i po angielsku): `npm run qa:smoke` – komputer, Pixel 7 (Chrome), Samsung Internet (Chromium z user
agentem i ekranem Galaxy S24), Firefox na Androida (Gecko, wąski ekran, user agent Firefoksa – bez
emulacji telefonu, której Playwright dla Firefoksa nie ma), stary mały telefon (320 px, Chrome 88, bez
nowszych funkcji JS) i iPhone 15 (WebKit); `npm run qa:compat` – komunikat dla starych przeglądarek
(brak WebCrypto, nieobsługiwana składnia, brak funkcji) i składnia zbudowanego skryptu.
Błędy specyficzne dla samej przeglądarki Samsunga albo prawdziwego starego silnika trzeba sprawdzić
na telefonie.

## Kod QR

```bash
npm run qr -- https://ewa-adam-2027.github.io/
```

Skrypt sam dopisuje klucz (`#k=…`) z `.wedding-key` (adresu z kluczem nie wypisuje).

Powstaną `qr-zaproszenie.svg` (wektor do druku, od razu w rozmiarze 3 cm z marginesem) i
`qr-zaproszenie.png` (30 px na moduł, ok. 1230 px). Opcje: `--cm 2,5` – inny rozmiar wydruku,
`--out <katalog>` – inny katalog. Skrypt wypisuje wielkość siatki i zalecany najmniejszy rozmiar wydruku.

Kod jest przygotowany do małego wydruku (ok. 3 cm):

- z 16-bajtowym kluczem link ma 57 znaków → wersja 4, **33×33 moduły** (z kluczem 32-bajtowym 37×37);
- **korekcja błędów M** (odtwarza ok. 15% uszkodzonego kodu). Q (25%) albo H (30%) wymagałyby wersji
  5–6 (37×37–41×41), czyli mniejszych modułów przy tym samym rozmiarze; przy słabym druku (rozlany tusz,
  drukarka o niskiej rozdzielczości, faktura papieru) większe moduły pomagają bardziej niż zapas korekcji,
  a drobne plamki i tak mieszczą się w 15%;
- **cicha strefa 4 moduły** (biały margines wg normy QR) – nie przycinaj go i nie kładź kodu na wzorze;
- **czarny na białym** (najwyższy kontrast; dawny fioletowoszary `#5b4a5e` był jaśniejszy). Złoty lub
  jasny kolor kodu pogarsza odczyt – zostaw czarny albo bardzo ciemny;
- przy 3 cm z marginesem moduł ma ok. 0,73 mm; nie drukuj mniejszego niż ok. **2,9 cm** (moduł ≥ 0,7 mm).

Test: `npm run qa:qr` – generuje kody dla tymczasowych kluczy (16 i 32 bajty), sprawdza gęstość, margines
i kolory, a potem odczytuje dekoderem (jsQR) obraz PNG i SVG w rozmiarze 3 cm przy 300, 200 i 150 dpi,
z rozmyciem i szumem – zawsze musi wyjść dokładnie ten sam adres. `npm run qa:qr -- --real` sprawdza też
kod dla prawdziwego klucza (bez wypisywania go). Przed drukiem zeskanuj wydruk próbny kilkoma telefonami.
