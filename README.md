# Wedding Landing Page

Cyfrowe zaproszenie na ślub i wesele – strona, do której prowadzi kod QR z papierowego zaproszenia.

Sekcje: zaproszenie → miejsca (mapy Google + wyznaczanie trasy) → potwierdzenie obecności.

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

Przy budowaniu [`scripts/encrypt-config.mjs`](scripts/encrypt-config.mjs) szyfruje je (AES-256-GCM)
kluczem z `.wedding-key` / sekretu `WEDDING_KEY` do `zaproszenie.enc`. Publikowany jest tylko szyfrogram.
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

**Klucz:** przechowuj `.wedding-key` w bezpiecznym miejscu (np. menedżer haseł). Zmiana klucza
(`npm run encrypt -- --new-key --force` + `gh secret set WEDDING_KEY < .wedding-key`) unieważnia
wszystkie wydrukowane kody QR.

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

Testy (Playwright): `npm run qa:smoke` – komputer, Pixel 7 (Chrome), Samsung Internet (Chromium z user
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

Skrypt sam dopisuje klucz (`#k=…`) z `.wedding-key`.

Powstaną `qr-zaproszenie.png` (1200 px) i `qr-zaproszenie.svg` (wektor do druku).
