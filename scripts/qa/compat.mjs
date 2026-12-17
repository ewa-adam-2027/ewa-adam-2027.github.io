// Testy zgodności ze starszymi przeglądarkami (Playwright, Chromium i Firefox).
// Nowoczesna przeglądarka udaje starą – sprawdzamy, że gość nigdy nie zobaczy pustej strony:
//   1. brak WebCrypto (crypto.subtle): komunikat o zbyt starej przeglądarce, bez danych zaproszenia,
//   2. skrypt aplikacji z nieobsługiwaną składnią (błąd parsowania): ten sam komunikat z index.html,
//   3. brak wymaganej funkcji JS (test w index.html nie przechodzi): komunikat, aplikacja nie startuje,
//   4. obcy błąd JS w trakcie wczytywania (np. rozszerzenie): zaproszenie i tak się otwiera.
// Punkty 1–4 w obu językach (telefon po polsku → komunikat po polsku, inny → po angielsku; <html lang>),
// a do tego przełącznik PL | EN w komunikacie z index.html (zmiana języka, zapamiętanie po odświeżeniu).
// Do tego sprawdza zbudowany skrypt: brak składni i funkcji nowszych niż build.target
// (Chrome 88 / Firefox 78 / Safari 14; w README Safari 14.1 przez CSS). To przybliżenie – prawdziwego starego silnika tu nie ma.
//
// Użycie: node scripts/qa/compat.mjs [--no-build] [--out <katalog>]
// Kod wyjścia 0 = wszystko OK. Klucz nigdy nie jest wypisywany.
import { execSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, firefox } from 'playwright'
import { preview } from 'vite'
import { readKey, sensitiveStrings } from './sensitive.mjs'
import { LOCALES } from './profiles.mjs'
import { texts } from '../../src/texts.js'

const args = process.argv.slice(2)
const outIndex = args.indexOf('--out')
const out = outIndex >= 0 ? args[outIndex + 1] : mkdtempSync(join(tmpdir(), 'qa-compat-'))
mkdirSync(out, { recursive: true })

if (!args.includes('--no-build')) execSync('npm run -s build', { stdio: 'inherit' })

const key = readKey()
const secrets = sensitiveStrings()
// Komunikat z index.html – ten sam tekst co w src/texts.js (locked.unsupported).
const MESSAGES = { pl: texts.pl.locked.unsupported, en: texts.en.locked.unsupported }

const results = []
const check = (profile, name, ok, detail = '') => {
  results.push({ profile, name, ok, detail })
  console.log(`${ok ? '✔' : '✖'} [${profile}] ${name}${detail ? ` – ${detail}` : ''}`)
}

// Zbudowany skrypt: składnia ES2021+ (Firefox 78 jej nie zna) i funkcje z nowszych przeglądarek.
const bundle = readdirSync('dist/assets')
  .filter((f) => f.endsWith('.js'))
  .map((f) => readFileSync(join('dist/assets', f), 'utf8'))
  .join('\n')
const forbidden = {
  'operator ??= / ||= / &&=': /\?\?=|\|\|=|&&=/,
  'blok static w klasie': /\bstatic\s*\{/,
  'pola prywatne #x': /[;{,\s]#[A-Za-z_$][\w$]*\s*[=;(]/,
  '.at()': /\.at\(/,
  'Object.hasOwn': /Object\.hasOwn\(/,
  structuredClone: /\bstructuredClone\(/,
  'findLast / toSorted / toReversed': /\.(findLast|findLastIndex|toSorted|toReversed|toSpliced)\(/,
}
for (const [name, pattern] of Object.entries(forbidden)) {
  check('dist', `skrypt bez: ${name}`, !pattern.test(bundle))
}

const server = await preview({ preview: { port: 0, strictPort: false, host: '127.0.0.1' }, logLevel: 'silent' })
const base = server.resolvedUrls.local[0]

const bodyText = (page) => page.locator('body').innerText()
const showsMessage = (page, lang) =>
  page.getByText(MESSAGES[lang], { exact: true }).waitFor({ timeout: 10000 }).then(() => true, () => false)
const leaked = (text) => secrets.filter((s) => text.includes(s))

for (const type of [chromium, firefox]) {
  const name = type.name()
  let browser
  try {
    browser = await type.launch()
  } catch (e) {
    console.log(`⚠ [${name}] pominięto – przeglądarka nie startuje: ${e.message.split('\n')[0]}`)
    results.push({ profile: name, name: 'launch', ok: null })
    continue
  }
  const scenario = async (label, prepare, verify, lang) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: LOCALES[lang] })
    try {
      await prepare(context)
      const page = await context.newPage()
      await page.goto(`${base}#k=${key}`)
      await verify(page, `${lang}/${label}`, lang)
    } catch (e) {
      check(name, `${label}: przebieg testu`, false, e.message.split('\n')[0])
    } finally {
      await context.close()
    }
  }
  const expectMessage = (file) => async (page, label, lang) => {
    check(name, `${label}: komunikat o przeglądarce`, await showsMessage(page, lang))
    check(name, `${label}: <html lang="${lang}">`, (await page.evaluate(() => document.documentElement.lang)) === lang)
    const leak = leaked(await page.content())
    check(name, `${label}: brak prawdziwych danych`, leak.length === 0, leak.length ? `wyciek: ${leak.length} wartości` : '')
    check(name, `${label}: klucz zostaje w adresie (do skopiowania)`, page.url().includes('#k='))
    await page.screenshot({ path: join(out, `${name}-${lang}-${file}.png`) })
  }

  const noCrypto = (c) => c.addInitScript(() => Object.defineProperty(Crypto.prototype, 'subtle', { get: () => undefined, configurable: true }))
  for (const lang of ['pl', 'en']) {
    // 1. Brak WebCrypto
    await scenario(
      'brak crypto.subtle',
      noCrypto,
      expectMessage('1-brak-webcrypto'),
      lang,
    )
    // 2. Skrypt aplikacji z nieznaną składnią
    await scenario(
      'nieobsługiwana składnia',
      (c) =>
        c.route(/\/assets\/[^/]+\.js$/, (route) =>
          route.fulfill({ contentType: 'text/javascript', body: 'class A { static { this.x ??= 1 } }\nlet = ;' }),
        ),
      expectMessage('2-skladnia'),
      lang,
    )
    // 3. Brak wymaganej funkcji (test funkcji w index.html)
    await scenario(
      'brak String.replaceAll',
      (c) => c.addInitScript(() => delete String.prototype.replaceAll),
      async (page, label) => {
        await expectMessage('3-brak-funkcji')(page, label, lang)
        await page.waitForTimeout(1000)
        check(name, `${label}: aplikacja nie zastępuje komunikatu`, (await bodyText(page)).includes(MESSAGES[lang]))
      },
      lang,
    )
    // 4. Obcy błąd JS przed startem aplikacji
    await scenario(
      'obcy błąd przy wczytywaniu',
      (c) =>
        c.addInitScript(() =>
          document.addEventListener('DOMContentLoaded', () => window.dispatchEvent(new ErrorEvent('error', { message: 'obcy' }))),
        ),
      async (page, label) => {
        const ok = await page.locator('#potwierdzenie').waitFor({ timeout: 10000 }).then(() => true, () => false)
        check(name, `${label}: zaproszenie się otwiera`, ok)
        check(name, `${label}: bez komunikatu o przeglądarce`, !(await bodyText(page)).includes(MESSAGES[lang]))
      },
      lang,
    )
  }

  // 5. Przełącznik PL | EN w komunikacie z index.html (angielski telefon → PL, odświeżenie)
  await scenario(
    'przełącznik w komunikacie',
    noCrypto,
    async (page, label) => {
      const group = page.getByRole('group', { name: texts.en.switchLabel })
      check(name, `${label}: przełącznik z nazwą`, (await group.count()) === 1)
      await group.getByRole('button', { name: `PL – ${texts.en.switchNames.pl}`, exact: true }).click()
      check(name, `${label}: po kliknięciu PL komunikat po polsku`, (await showsMessage(page, 'pl')) && (await page.evaluate(() => document.documentElement.lang)) === 'pl')
      check(name, `${label}: PL wciśnięty`, (await page.getByRole('button', { name: `PL – ${texts.pl.switchNames.pl}`, exact: true }).getAttribute('aria-pressed')) === 'true')
      await page.reload()
      check(name, `${label}: PL zostaje po odświeżeniu`, await showsMessage(page, 'pl'))
      check(name, `${label}: klucz zostaje w adresie`, page.url().includes('#k='))
    },
    'en',
  )
  await browser.close()
}

await server.close()
const failed = results.filter((r) => r.ok === false).length
const skipped = results.filter((r) => r.ok === null).length
console.log(`\n${failed ? 'NIEZALICZONE' : 'ZALICZONE'}: ${results.filter((r) => r.ok).length} ok, ${failed} błędów, ${skipped} pominiętych.`)
console.log(`Zrzuty ekranu: ${out}`)
process.exit(failed ? 1 : 0)
