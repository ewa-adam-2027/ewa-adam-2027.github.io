// Podstawowe testy regresji strony w prawdziwych przeglądarkach (Playwright).
// Buduje stronę, uruchamia podgląd i sprawdza na komputerze i telefonach:
//   1. bez klucza: widok zablokowany, w treści strony brak prawdziwych danych,
//   2. z kluczem z kodu QR: pełne zaproszenie (wszystkie sekcje), klucz znika z paska adresu,
//   3. odświeżenie po zeskanowaniu: zaproszenie nadal widoczne,
//   4. błędny klucz: komunikat o niepełnym linku,
//   5. linki w obrębie strony (#miejsca, #autokar), widoczny napis przycisku Map (telefon /
//      komputer) i jego nazwa dla czytnika ekranu (z nazwą miejsca), linki e-mail/telefon
//      i brak przewijania strony w poziomie.
// Profile przeglądarek (w tym Samsung Internet, Firefox na Androida, stary mały telefon): profiles.mjs.
// Zrzuty ekranu trafiają do katalogu wyników (domyślnie nowy katalog w /tmp).
//
// Użycie: node scripts/qa/smoke.mjs [--no-build] [--out <katalog>]
// Kod wyjścia 0 = wszystko OK. Klucz nigdy nie jest wypisywany.
import { execSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { preview } from 'vite'
import { readKey, sensitiveStrings } from './sensitive.mjs'
import { newContext, profiles } from './profiles.mjs'

const args = process.argv.slice(2)
const outIndex = args.indexOf('--out')
const out = outIndex >= 0 ? args[outIndex + 1] : mkdtempSync(join(tmpdir(), 'qa-smoke-'))
mkdirSync(out, { recursive: true })

if (!args.includes('--no-build')) execSync('npm run -s build', { stdio: 'inherit' })

const key = readKey()
const secrets = sensitiveStrings()
// Miejsca z config.json (id i nazwa) – tylko do porównań, nigdy nie wypisywane.
const venues = JSON.parse(readFileSync('config.json', 'utf8')).venues
const server = await preview({ preview: { port: 0, strictPort: false, host: '127.0.0.1' }, logLevel: 'silent' })
const base = server.resolvedUrls.local[0]

const results = []
const check = (profile, name, ok, detail = '') => {
  results.push({ profile, name, ok, detail })
  console.log(`${ok ? '✔' : '✖'} [${profile}] ${name}${detail ? ` – ${detail}` : ''}`)
}
const leaked = (text) => secrets.filter((s) => text.includes(s))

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
    // 1. Bez klucza
    let context = await newContext(browser, profile)
    let page = await context.newPage()
    await page.goto(base)
    await page.getByText('zeskanuj kod QR', { exact: false }).waitFor({ timeout: 10000 }).catch(() => {})
    let html = await page.content()
    check(name, 'bez klucza: widok zablokowany', html.includes('zeskanuj kod QR'))
    const leak = leaked(html)
    check(name, 'bez klucza: brak prawdziwych danych w treści', leak.length === 0, leak.length ? `wyciek: ${leak.length} wartości` : '')
    await page.screenshot({ path: join(out, `${name}-1-bez-klucza.png`), fullPage: true })
    await context.close()

    // 2. Z kluczem (jak po zeskanowaniu kodu QR)
    context = await newContext(browser, profile)
    page = await context.newPage()
    await page.goto(`${base}#k=${key}`)
    const unlocked = await page.locator('#potwierdzenie').waitFor({ timeout: 10000 }).then(() => true, () => false)
    check(name, 'z kluczem: zaproszenie odblokowane', unlocked)
    for (const id of ['miejsca', 'autokar', 'potwierdzenie']) {
      check(name, `z kluczem: sekcja #${id}`, (await page.locator(`#${id}`).count()) === 1)
    }
    check(name, 'z kluczem: klucz usunięty z paska adresu', !page.url().includes(key))
    await page.screenshot({ path: join(out, `${name}-2-z-kluczem.png`), fullPage: true })

    // 3. Odświeżenie po zeskanowaniu
    await page.reload()
    const afterReload = await page.locator('#potwierdzenie').waitFor({ timeout: 10000 }).then(() => true, () => false)
    check(name, 'odświeżenie po zeskanowaniu: nadal odblokowane', afterReload)
    await page.screenshot({ path: join(out, `${name}-3-po-odswiezeniu.png`) })

    // 5. Linki w obrębie strony, przyciski Map, kontakt, układ
    for (const id of ['miejsca', 'autokar']) {
      await page.locator(`a[href="#${id}"]`).first().click()
      await page.waitForTimeout(800)
      const top = await page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top)
      check(name, `link #${id}: przewija do sekcji`, page.url().endsWith(`#${id}`) && Math.abs(top) < 120, `top=${Math.round(top)}`)
    }
    await page.reload()
    const afterLinks = await page.locator('#potwierdzenie').waitFor({ timeout: 10000 }).then(() => true, () => false)
    check(name, 'odświeżenie po linku #: nadal odblokowane', afterLinks)
    const label = profile.mobile ? 'Prowadź z mojej lokalizacji' : 'Wyznacz trasę w Google Maps'
    // widoczny napis – bez fragmentów tylko dla czytnika ekranu (.sr-only)
    const labels = await page.locator('.venue a.btn').evaluateAll((as) =>
      as.map((a) => {
        const copy = a.cloneNode(true)
        copy.querySelectorAll('.sr-only').forEach((s) => s.remove())
        return copy.textContent.trim()
      }),
    )
    check(name, `przyciski Map: „${label}”`, labels.length === venues.length && labels.every((t) => t === label))
    for (const venue of venues) {
      const named = page.locator(`#${venue.id}`).getByRole('link', { name: `${label} – ${venue.name}`, exact: true })
      check(name, `przycisk Map ${venue.id}: czytnik ekranu: napis + nazwa miejsca`, (await named.count()) === 1)
    }
    const hrefs = await page.locator('#potwierdzenie a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
    check(name, 'kontakt: linki e-mail i telefon', hrefs.some((h) => h?.startsWith('mailto:')) && hrefs.some((h) => h?.startsWith('tel:')))
    const [scrollWidth, width] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
    check(name, 'brak przewijania w poziomie', scrollWidth <= width, `${scrollWidth} > ${width}`)
    await context.close()

    // 4. Błędny klucz
    context = await newContext(browser, profile)
    page = await context.newPage()
    await page.goto(`${base}#k=${'A'.repeat(key.length)}`)
    const bad = await page.getByText('niepełny albo nieaktualny', { exact: false }).waitFor({ timeout: 10000 }).then(() => true, () => false)
    check(name, 'błędny klucz: komunikat o niepełnym linku', bad)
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
