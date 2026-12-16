// Wspólne profile przeglądarek dla testów QA (Playwright): komputer, telefony z Androidem i iPhone.
// Każdy profil: nazwa, silnik (chromium / firefox / webkit), czy to telefon (`mobile`),
// opcje kontekstu Playwrighta i opcjonalny skrypt `init` wstrzykiwany przed skryptami strony.
//
// Czego emulacja NIE dowodzi:
// - Samsung Internet to Chromium z user agentem i ekranem Galaxy – sprawdza naszą logikę zależną
//   od user agenta (isMobileDevice) i układ, ale nie błędy samej przeglądarki Samsunga.
// - Firefox w Playwright nie obsługuje `isMobile` (brak mobilnego viewportu i meta viewport) –
//   to desktopowy Gecko z wąskim oknem, dotykiem i user agentem Firefoksa na Androida.
// - „Stary telefon” to współczesny Chromium z wąskim ekranem, user agentem starego Androida
//   i usuniętymi nowszymi funkcjami JS – nie stary silnik (składnię sprawdza scripts/qa/compat.mjs).
import { chromium, devices, firefox, webkit } from 'playwright'

// Funkcje JS dodane w przeglądarkach nowszych niż minimalne wspierane (Chrome 88 / Firefox 78 /
// Safari 14) – usuwane w profilu starego telefonu, żeby wykryć ich nieświadome użycie.
export const removeNewerApis = () => {
  const drop = (obj, name) => {
    try {
      delete obj[name]
    } catch {}
  }
  for (const name of ['at', 'findLast', 'findLastIndex', 'toSorted', 'toReversed', 'toSpliced', 'with']) drop(Array.prototype, name)
  drop(String.prototype, 'at')
  drop(Object, 'hasOwn')
  drop(Object, 'groupBy')
  drop(Promise, 'withResolvers')
  drop(window, 'structuredClone')
  try {
    delete Crypto.prototype.randomUUID
  } catch {}
}

const samsungGalaxyS24 = {
  viewport: { width: 360, height: 780 },
  screen: { width: 360, height: 780 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
}

// Playwright: Firefox nie obsługuje opcji isMobile – tylko viewport, dotyk i user agent.
const firefoxAndroid = {
  viewport: { width: 412, height: 839 },
  deviceScaleFactor: 2.625,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Android 14; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0',
}

// Stary, mały telefon: Android 7, Chrome 88 (najstarsza wspierana wersja), ekran 320 px.
const oldSmallAndroid = {
  viewport: { width: 320, height: 640 },
  screen: { width: 320, height: 640 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (Linux; Android 7.0; SM-J530F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/88.0.4324.181 Mobile Safari/537.36',
}

export const profiles = [
  { name: 'desktop-chrome', type: chromium, mobile: false, options: { viewport: { width: 1280, height: 900 } } },
  { name: 'android-pixel7', type: chromium, mobile: true, options: devices['Pixel 7'] },
  { name: 'android-samsung-internet', type: chromium, mobile: true, options: samsungGalaxyS24 },
  { name: 'android-firefox', type: firefox, mobile: true, options: firefoxAndroid },
  { name: 'android-stary-maly', type: chromium, mobile: true, options: oldSmallAndroid, init: removeNewerApis },
  { name: 'iphone15-webkit', type: webkit, mobile: true, options: devices['iPhone 15'] },
]

// Język telefonu dla testów obu wersji strony: polski → strona po polsku, każdy inny → po angielsku.
export const LOCALES = { pl: 'pl-PL', en: 'en-US' }

// Nowy kontekst przeglądarki dla profilu (z wstrzykniętym skryptem `init`, jeśli jest).
// `extra` – dodatkowe opcje Playwrighta, np. { locale: LOCALES.en }. Bez języka: polski telefon
// (Playwright domyślnie udaje en-US, a testy bez podanego języka sprawdzają wersję polską).
export async function newContext(browser, profile, extra = {}) {
  const context = await browser.newContext({ locale: LOCALES.pl, ...profile.options, ...extra })
  if (profile.init) await context.addInitScript(profile.init)
  return context
}
