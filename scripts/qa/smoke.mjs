// Podstawowe testy regresji strony w prawdziwych przeglądarkach (Playwright).
// Buduje stronę, uruchamia podgląd i sprawdza na komputerze i telefonach:
//   1. bez klucza: widok zablokowany, w treści strony brak prawdziwych danych,
//   2. z kluczem z kodu QR: pełne zaproszenie (wszystkie sekcje), klucz znika z paska adresu,
//   3. odświeżenie po zeskanowaniu: zaproszenie nadal widoczne,
//   4. błędny klucz: komunikat o niepełnym linku.
// Zrzuty ekranu trafiają do katalogu wyników (domyślnie nowy katalog w /tmp).
//
// Użycie: node scripts/qa/smoke.mjs [--no-build] [--out <katalog>]
// Kod wyjścia 0 = wszystko OK. Klucz nigdy nie jest wypisywany.
import { execSync } from 'node:child_process'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, devices, webkit } from 'playwright'
import { preview } from 'vite'
import { readKey, sensitiveStrings } from './sensitive.mjs'

const args = process.argv.slice(2)
const outIndex = args.indexOf('--out')
const out = outIndex >= 0 ? args[outIndex + 1] : mkdtempSync(join(tmpdir(), 'qa-smoke-'))
mkdirSync(out, { recursive: true })

if (!args.includes('--no-build')) execSync('npm run -s build', { stdio: 'inherit' })

const key = readKey()
const secrets = sensitiveStrings()
const server = await preview({ preview: { port: 0, strictPort: false, host: '127.0.0.1' }, logLevel: 'silent' })
const base = server.resolvedUrls.local[0]

const profiles = [
  { name: 'desktop-chrome', type: chromium, options: { viewport: { width: 1280, height: 900 } } },
  { name: 'android-pixel7', type: chromium, options: devices['Pixel 7'] },
  { name: 'iphone15-webkit', type: webkit, options: devices['iPhone 15'] },
]

const results = []
const check = (profile, name, ok, detail = '') => {
  results.push({ profile, name, ok, detail })
  console.log(`${ok ? '✔' : '✖'} [${profile}] ${name}${detail ? ` – ${detail}` : ''}`)
}
const leaked = (text) => secrets.filter((s) => text.includes(s))

for (const { name, type, options } of profiles) {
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
    let context = await browser.newContext(options)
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
    context = await browser.newContext(options)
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
    await context.close()

    // 4. Błędny klucz
    context = await browser.newContext(options)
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
