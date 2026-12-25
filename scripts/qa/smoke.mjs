// Podstawowe testy regresji strony w prawdziwych przeglądarkach (Playwright).
// Buduje stronę, uruchamia podgląd i sprawdza na komputerze i telefonach:
//   1. bez klucza: widok zablokowany, w treści strony brak prawdziwych danych,
//   2. z kluczem z kodu QR: pełne zaproszenie (wszystkie sekcje), klucz znika z paska adresu,
//   3. odświeżenie po zeskanowaniu: zaproszenie nadal widoczne,
//   4. błędny klucz: komunikat o niepełnym linku,
//   5. linki w obrębie strony (#miejsca, #autokar), widoczny napis przycisku Map (telefon /
//      komputer) i jego nazwa dla czytnika ekranu (z nazwą miejsca), linki e-mail/telefon
//      i brak przewijania strony w poziomie.
// Punkty 1–5 w obu językach (telefon po polsku → PL, po angielsku → EN; teksty z src/texts.js), a do tego:
//   6. język: niemiecki telefon → EN, przełącznik PL | EN (nazwy dla czytnika, aria-pressed), wybór
//      po odświeżeniu, po linku # i odświeżeniu, w nowej karcie (zapamiętany wybór wygrywa z językiem
//      telefonu), przy zablokowanej pamięci (jak 0001), data, tytuł karty i e-mail RSVP po angielsku.
// Profile przeglądarek (w tym Samsung Internet, Firefox na Androida, stary mały telefon): profiles.mjs.
// Zrzuty ekranu trafiają do katalogu wyników (domyślnie nowy katalog w /tmp).
//
// Użycie: node scripts/qa/smoke.mjs [--no-build] [--out <katalog>]
// Kod wyjścia 0 = wszystko OK. Klucz nigdy nie jest wypisywany.
import { execSync } from 'node:child_process'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { preview } from 'vite'
import { readConfig, readKey, sensitiveStrings } from './sensitive.mjs'
import { LOCALES, newContext, profiles } from './profiles.mjs'
import { texts } from '../../src/texts.js'
import { localize } from '../../src/i18n.js'

const args = process.argv.slice(2)
const outIndex = args.indexOf('--out')
const out = outIndex >= 0 ? args[outIndex + 1] : mkdtempSync(join(tmpdir(), 'qa-smoke-'))
mkdirSync(out, { recursive: true })

if (!args.includes('--no-build')) execSync('npm run -s build', { stdio: 'inherit' })

const key = readKey()
const secrets = sensitiveStrings()
// Miejsca z config.json (id i nazwa) – tylko do porównań, nigdy nie wypisywane.
const config = readConfig()
const server = await preview({ preview: { port: 0, strictPort: false, host: '127.0.0.1' }, logLevel: 'silent' })
const base = server.resolvedUrls.local[0]

const results = []
const check = (profile, name, ok, detail = '') => {
  results.push({ profile, name, ok, detail })
  console.log(`${ok ? '✔' : '✖'} [${profile}] ${name}${detail ? ` – ${detail}` : ''}`)
}
const leaked = (text) => secrets.filter((s) => text.includes(s))
const visible = (page, selector) => page.locator(selector).first().waitFor({ timeout: 10000 }).then(() => true, () => false)
const htmlLang = (page) => page.evaluate(() => document.documentElement.lang)

// np. Safari „Blokuj wszystkie cookie”: każdy dostęp do pamięci rzuca SecurityError
const blockStorage = () => {
  for (const name of ['localStorage', 'sessionStorage']) {
    Object.defineProperty(window, name, {
      configurable: true,
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError')
      },
    })
  }
}

for (const profile of profiles) {
  const { name, type } = profile
  let browser
  try {
    browser = await type.launch()
  } catch (e) {
    console.log(`⚠ [${name}] pominięto – przeglądarka nie startuje: ${e.message.split('\n')[0]}`)
    results.push({ profile: name, name: 'launch', ok: null })
    continue
  }
  try {
    for (const lang of ['pl', 'en']) {
      const t = texts[lang]
      const venues = localize(config, lang).venues
      // 1. Bez klucza
      let context = await newContext(browser, profile, { locale: LOCALES[lang] })
      let page = await context.newPage()
      await page.goto(base)
      await page.getByText(t.locked['no-key']).waitFor({ timeout: 10000 }).catch(() => {})
      let html = await page.content()
      check(`${name}/${lang}`, 'bez klucza: widok zablokowany', html.includes(t.locked['no-key']))
      check(`${name}/${lang}`, `bez klucza: <html lang="${lang}">`, (await htmlLang(page)) === lang)
      const leak = leaked(html)
      check(`${name}/${lang}`, 'bez klucza: brak prawdziwych danych w treści', leak.length === 0, leak.length ? `wyciek: ${leak.length} wartości` : '')
      await page.screenshot({ path: join(out, `${name}-${lang}-1-bez-klucza.png`), fullPage: true })
      await context.close()

      // 2. Z kluczem (jak po zeskanowaniu kodu QR)
      context = await newContext(browser, profile, { locale: LOCALES[lang] })
      page = await context.newPage()
      await page.goto(`${base}#k=${key}`)
      const unlocked = await page.locator('#potwierdzenie').waitFor({ timeout: 10000 }).then(() => true, () => false)
      check(`${name}/${lang}`, 'z kluczem: zaproszenie odblokowane', unlocked)
      for (const id of ['miejsca', 'autokar', 'potwierdzenie']) {
        check(`${name}/${lang}`, `z kluczem: sekcja #${id}`, (await page.locator(`#${id}`).count()) === 1)
      }
      check(`${name}/${lang}`, 'z kluczem: klucz usunięty z paska adresu', !page.url().includes(key))
      check(`${name}/${lang}`, `z kluczem: <html lang="${lang}"> i tytuł karty`, (await htmlLang(page)) === lang && (await page.title()) === t.pageTitle)
      check(`${name}/${lang}`, 'z kluczem: tytuły sekcji w języku strony', (await page.locator('#miejsca h2').textContent()) === t.venuesTitle && (await page.locator('#potwierdzenie h2').textContent()) === t.rsvpTitle)
      if (config.couple.encryptedPhoto) {
        const shown = await page
          .waitForFunction(() => document.querySelector('.hero__picture img')?.naturalWidth > 0, null, { timeout: 10000 })
          .then(() => page.locator('.hero__picture img').evaluate((img, alt) => img.src.startsWith('blob:') && img.alt === alt, t.coupleAlt), () => false)
        check(`${name}/${lang}`, 'z kluczem: zdjęcie pary odszyfrowane, z opisem', shown)
      }
      await page.screenshot({ path: join(out, `${name}-${lang}-2-z-kluczem.png`), fullPage: true })

      // 3. Odświeżenie po zeskanowaniu
      await page.reload()
      const afterReload = await page.locator('#potwierdzenie').waitFor({ timeout: 10000 }).then(() => true, () => false)
      check(`${name}/${lang}`, 'odświeżenie po zeskanowaniu: nadal odblokowane', afterReload)
      await page.screenshot({ path: join(out, `${name}-${lang}-3-po-odswiezeniu.png`) })

      // 5. Linki w obrębie strony, przyciski Map, kontakt, układ
      for (const id of ['miejsca', 'autokar']) {
        await page.locator(`a[href="#${id}"]`).first().click()
        await page.waitForTimeout(800)
        const top = await page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top)
        check(`${name}/${lang}`, `link #${id}: przewija do sekcji`, page.url().endsWith(`#${id}`) && Math.abs(top) < 120, `top=${Math.round(top)}`)
      }
      await page.reload()
      const afterLinks = await page.locator('#potwierdzenie').waitFor({ timeout: 10000 }).then(() => true, () => false)
      check(`${name}/${lang}`, 'odświeżenie po linku #: nadal odblokowane', afterLinks)
      const label = profile.mobile ? t.directionsMobile : t.directionsDesktop
      // widoczny napis – bez fragmentów tylko dla czytnika ekranu (.sr-only)
      const labels = await page.locator('.venue a.btn').evaluateAll((as) =>
        as.map((a) => {
          const copy = a.cloneNode(true)
          copy.querySelectorAll('.sr-only').forEach((s) => s.remove())
          return copy.textContent.trim()
        }),
      )
      check(`${name}/${lang}`, `przyciski Map: „${label}”`, labels.length === venues.length && labels.every((t) => t === label))
      for (const venue of venues) {
        const named = page.locator(`#${venue.id}`).getByRole('link', { name: `${label} – ${venue.name}`, exact: true })
        check(`${name}/${lang}`, `przycisk Map ${venue.id}: czytnik ekranu: napis + nazwa miejsca`, (await named.count()) === 1)
      }
      const hrefs = await page.locator('#potwierdzenie a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
      check(`${name}/${lang}`, 'kontakt: linki e-mail i telefon', hrefs.some((h) => h?.startsWith('mailto:')) && hrefs.some((h) => h?.startsWith('tel:')))
      const [scrollWidth, width] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
      check(`${name}/${lang}`, 'brak przewijania w poziomie', scrollWidth <= width, `${scrollWidth} > ${width}`)
      await context.close()

      // 4. Błędny klucz
      context = await newContext(browser, profile, { locale: LOCALES[lang] })
      page = await context.newPage()
      await page.goto(`${base}#k=${'A'.repeat(key.length)}`)
      const bad = await page.getByText(t.locked['bad-key']).waitFor({ timeout: 10000 }).then(() => true, () => false)
      check(`${name}/${lang}`, 'błędny klucz: komunikat o niepełnym linku', bad)
      await context.close()
    }

    // 6. Język: automatyczny wybór, przełącznik, zapamiętanie (teksty z src/texts.js)
    const en = texts.en
    const pl = texts.pl
    let context = await newContext(browser, profile, { locale: 'de-DE' })
    let page = await context.newPage()
    await page.goto(`${base}#k=${key}`)
    check(name, 'de-DE: zaproszenie po angielsku', (await visible(page, '#potwierdzenie')) && (await htmlLang(page)) === 'en' && (await page.locator('#miejsca h2').textContent()) === en.venuesTitle)
    check(name, 'EN: data w stylu angielskim', /^\d{1,2} [A-Z][a-z]+ \d{4}$/.test((await page.locator('.hero__date').textContent()).trim()))
    const mail = decodeURIComponent((await page.locator('#potwierdzenie a[href^="mailto:"]').first().getAttribute('href')) ?? '')
    check(name, 'EN: e-mail RSVP po angielsku', mail.includes('subject=RSVP') && mail.includes('Number of guests'))
    const group = page.getByRole('group', { name: en.switchLabel })
    check(name, 'przełącznik: grupa z nazwą dla czytnika', (await group.count()) === 1)
    const plButton = group.getByRole('button', { name: `PL – ${en.switchNames.pl}`, exact: true })
    const enButton = group.getByRole('button', { name: `EN – ${en.switchNames.en}`, exact: true })
    check(name, 'przełącznik: przyciski PL / EN, EN wciśnięty', (await plButton.getAttribute('aria-pressed')) === 'false' && (await enButton.getAttribute('aria-pressed')) === 'true')
    await page.screenshot({ path: join(out, `${name}-6-de-DE.png`) })
    await plButton.click()
    check(name, 'przełącznik → PL: od razu po polsku', (await htmlLang(page)) === 'pl' && (await page.locator('#miejsca h2').textContent()) === pl.venuesTitle && (await page.title()) === pl.pageTitle)
    await page.reload()
    check(name, 'PL zostaje po odświeżeniu', (await visible(page, '#potwierdzenie')) && (await htmlLang(page)) === 'pl')
    await page.locator('a[href="#miejsca"]').first().click()
    await page.waitForTimeout(500)
    await page.reload()
    check(name, 'PL zostaje po linku #miejsca i odświeżeniu', (await visible(page, '#potwierdzenie')) && (await htmlLang(page)) === 'pl')
    page = await context.newPage()
    await page.goto(base)
    check(name, 'nowa karta: zapamiętany PL wygrywa z językiem telefonu', (await visible(page, '#potwierdzenie')) && (await htmlLang(page)) === 'pl')
    await page.getByRole('button', { name: `EN – ${pl.switchNames.en}`, exact: true }).click()
    await page.reload()
    check(name, 'przełącznik → EN zostaje po odświeżeniu', (await visible(page, '#potwierdzenie')) && (await htmlLang(page)) === 'en')
    await context.close()

    context = await newContext(browser, profile, { locale: LOCALES.en })
    await context.addInitScript(blockStorage)
    page = await context.newPage()
    await page.goto(`${base}#k=${key}`)
    check(name, 'zablokowana pamięć: zaproszenie po angielsku', (await visible(page, '#potwierdzenie')) && (await htmlLang(page)) === 'en')
    await page.getByRole('button', { name: `PL – ${en.switchNames.pl}`, exact: true }).click()
    await page.reload()
    check(name, 'zablokowana pamięć: PL po odświeżeniu', (await visible(page, '#potwierdzenie')) && (await htmlLang(page)) === 'pl')
    await page.locator('a[href="#autokar"]').first().click()
    await page.waitForTimeout(500)
    await page.reload()
    check(name, 'zablokowana pamięć: PL po linku #autokar i odświeżeniu', (await visible(page, '#potwierdzenie')) && (await htmlLang(page)) === 'pl')
    await context.close()
  } catch (e) {
    check(name, 'przebieg testu', false, e.message.split('\n')[0])
  } finally {
    await browser.close()
  }
}

await server.close()
const failed = results.filter((r) => r.ok === false).length
const skipped = results.filter((r) => r.ok === null).length
console.log(`\n${failed ? 'NIEZALICZONE' : 'ZALICZONE'}: ${results.filter((r) => r.ok).length} ok, ${failed} błędów, ${skipped} pominiętych profili.`)
console.log(`Zrzuty ekranu: ${out}`)
process.exit(failed ? 1 : 0)
