// Testy przycisków nawigacji do Google Maps na kartach miejsc i powrotu do zaproszenia (Playwright).
// Na komputerze i telefonach, przy działającej, zablokowanej i nietrwałej pamięci przeglądarki sprawdza:
//   1. link każdego miejsca: Google Maps /maps/dir/ z api=1, właściwym `destination` (nazwa + adres
//      z config.json), travelmode=driving, a dir_action=navigate tylko na telefonie,
//   2. widoczny napis przycisku (telefon / komputer) – także w pierwszym wyrenderowanym stanie
//      strony – i nazwę dostępną dla czytnika ekranu (napis + nazwa miejsca z config.json),
//   3. kliknięcie: Mapy otwierają się w nowej karcie bez dostępu do zaproszenia (window.opener),
//      a karta zaproszenia zostaje nietknięta – po powrocie pełne zaproszenie w tym samym miejscu,
//   4. Mapy w tej samej karcie (przeglądarka zignoruje nową kartę) i „wstecz”: zaproszenie
//      odblokowane w tym samym miejscu,
//   5. powrót do karty, którą telefon w tle wyrzucił z pamięci (przeładowanie): jak wyżej.
// Profile przeglądarek (w tym Samsung Internet, Firefox na Androida, stary mały telefon): profiles.mjs.
// Wszystko w obu językach strony (telefon po polsku i po angielsku; napisy z src/texts.js).
// Strony Google są podmieniane atrapą – test nie zależy od dostępności serwerów Google.
// Prawdziwe nazwy i adresy są czytane z config.json tylko do porównań i nigdy nie są wypisywane.
//
// Użycie: node scripts/qa/maps.mjs [--no-build] [--out <katalog>]
// Kod wyjścia 0 = wszystko OK. Klucz nigdy nie jest wypisywany.
import { execSync } from 'node:child_process'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { preview } from 'vite'
import { LOCALES, newContext, profiles } from './profiles.mjs'
import { readConfig, readKey } from './sensitive.mjs'
import { texts } from '../../src/texts.js'

const args = process.argv.slice(2)
const outIndex = args.indexOf('--out')
const out = outIndex >= 0 ? args[outIndex + 1] : mkdtempSync(join(tmpdir(), 'qa-maps-'))
mkdirSync(out, { recursive: true })

if (!args.includes('--no-build')) execSync('npm run -s build', { stdio: 'inherit' })

const key = readKey()
// Oczekiwany cel trasy dla każdego miejsca (id → "nazwa, adres") – tylko w pamięci, bez wypisywania.
// Nazwy i adresy są w jednym języku (patrz README „Wersja angielska”).
const venues = readConfig().venues
const expected = new Map(venues.map((v) => [v.id, `${v.name}, ${v.address}`]))
// Nazwa miejsca (id → nazwa) – część nazwy przycisku dla czytnika ekranu.
const venueNames = new Map(venues.map((v) => [v.id, v.name]))
const server = await preview({ preview: { port: 0, strictPort: false, host: '127.0.0.1' }, logLevel: 'silent' })
const base = server.resolvedUrls.local[0]

// Warunki pamięci przeglądarki (jak w 0001), wstrzykiwane przed skryptami strony przy każdym wczytaniu.
const storageModes = {
  normalna: null,
  // np. Safari „Blokuj wszystkie cookie”: każdy dostęp do pamięci rzuca SecurityError
  zablokowana: () => {
    for (const name of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, name, {
        configurable: true,
        get() {
          throw new DOMException('The operation is insecure.', 'SecurityError')
        },
      })
    }
  },
  // zapis działa, ale nic nie przetrwa przeładowania
  nietrwala: () => {
    try {
      localStorage.clear()
      sessionStorage.clear()
    } catch {}
  },
}

// Widoczny napis elementu: tekst bez fragmentów tylko dla czytnika ekranu (.sr-only).
const visibleText = (el) => {
  const copy = el.cloneNode(true)
  copy.querySelectorAll('.sr-only').forEach((s) => s.remove())
  return copy.textContent.trim()
}

// Zapisuje pierwszy stan przycisków nawigacji, jaki pojawił się w DOM (zanim cokolwiek go zmieni).
const recordFirstButtons = () => {
  window.__pierwszePrzyciski = null
  new MutationObserver((_, observer) => {
    const links = document.querySelectorAll('.venue a.btn')
    if (!links.length) return
    const visibleText = (el) => {
      const copy = el.cloneNode(true)
      copy.querySelectorAll('.sr-only').forEach((s) => s.remove())
      return copy.textContent.trim()
    }
    window.__pierwszePrzyciski = [...links].map((a) => ({ href: a.href, text: visibleText(a) }))
    observer.disconnect()
  }).observe(document, { childList: true, subtree: true })
}

// Atrapa Google: Mapy (nawigacja) i osadzone mapy, bez połączeń z prawdziwymi serwerami.
const MAPS_STUB = '<!doctype html><title>Mapy Google (atrapa)</title><p id="atrapa-map">Atrapa Google Maps</p>'
const stubGoogle = (context) =>
  context.route(/^https:\/\/([a-z0-9-]+\.)*(google\.[a-z.]+|gstatic\.com|googleapis\.com)\//, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: MAPS_STUB }),
  )


// Sprawdza adres trasy; zwraca listę problemów (bez wartości z config.json).
const urlProblems = (href, venueId, mobile) => {
  const problems = []
  let url
  try {
    url = new URL(href)
  } catch {
    return ['niepoprawny adres']
  }
  if (url.origin !== 'https://www.google.com' || url.pathname !== '/maps/dir/') problems.push('to nie jest /maps/dir/ Google')
  const p = url.searchParams
  if (p.get('api') !== '1') problems.push('brak api=1')
  if (!expected.has(venueId)) problems.push('miejsca nie ma w config.json')
  else if (p.get('destination') !== expected.get(venueId)) problems.push('zły cel (destination)')
  if (p.get('travelmode') !== 'driving') problems.push('brak travelmode=driving')
  if (p.has('origin')) problems.push('ustawiony origin (powinna być bieżąca lokalizacja)')
  if (mobile && p.get('dir_action') !== 'navigate') problems.push('brak dir_action=navigate na telefonie')
  if (!mobile && p.has('dir_action')) problems.push('dir_action na komputerze')
  return problems
}

// Każdy warunek pamięci w obu językach strony.
const runs = ['pl', 'en'].flatMap((lang) => Object.entries(storageModes).map(([mode, init]) => ({ lang, mode, init })))

const results = []
// Komunikaty błędów Playwrighta mogą zawierać adres z kluczem – zawsze go zamazujemy.
const redact = (text) => String(text).split(key).join('<klucz>')
const check = (label, ok, detail = '') => {
  results.push({ label, ok })
  console.log(redact(`${ok ? '✔' : '✖'} ${label}${detail ? ` – ${detail}` : ''}`))
}

// Stan karty zaproszenia: odblokowane, bez klucza w adresie, przewinięte do danego miejsca.
const invitationState = async (page) => {
  const unlocked = await page.locator('#potwierdzenie').waitFor({ timeout: 10000 }).then(() => true, () => false)
  return { unlocked, url: page.url(), scrollY: await page.evaluate(() => Math.round(window.scrollY)) }
}
const sameView = (before, after) => Math.abs(before.scrollY - after.scrollY) <= 40
const venueInView = (page, id) =>
  page.evaluate((id) => {
    const r = document.getElementById(id).getBoundingClientRect()
    return r.top < window.innerHeight && r.bottom > 0
  }, id)

// Przewija tak, by przycisk miejsca był na ekranie (jak gość, który właśnie go widzi).
const scrollToButton = async (page, id) => {
  await page.locator(`#${id} a.btn`).evaluate((a) => a.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await page.waitForTimeout(150)
}

for (const profile of profiles) {
  const { name, type, mobile } = profile
  let browser
  try {
    browser = await type.launch()
  } catch (e) {
    console.log(`⚠ [${name}] pominięto – przeglądarka nie startuje: ${e.message.split('\n')[0]}`)
    results.push({ label: `[${name}] start`, ok: null })
    continue
  }
  for (const { lang, mode, init } of runs) {
    const label = (s) => `[${name}/${lang}/${mode}] ${s}`
    const MOBILE_LABEL = texts[lang].directionsMobile
    const DESKTOP_LABEL = texts[lang].directionsDesktop
    const context = await newContext(browser, profile, { locale: LOCALES[lang] })
    try {
      if (init) await context.addInitScript(init)
      await context.addInitScript(recordFirstButtons)
      await stubGoogle(context)
      const page = await context.newPage()
      await page.goto(`${base}#k=${key}`)
      const opened = await invitationState(page)
      check(label('z kluczem: odblokowane'), opened.unlocked)
      check(label(`z kluczem: strona po ${lang === 'pl' ? 'polsku' : 'angielsku'}`), (await page.evaluate(() => document.documentElement.lang)) === lang)
      if (!opened.unlocked) continue

      // 1–2. Linki i napisy
      const ids = await page.locator('.venue').evaluateAll((els) => els.map((el) => el.id))
      check(label('karty miejsc zgodne z config.json'), ids.length === expected.size && ids.every((id) => expected.has(id)), `${ids.length} kart`)
      const first = await page.evaluate(() => window.__pierwszePrzyciski)
      check(
        label('pierwszy render: od razu właściwy link i napis'),
        Array.isArray(first) && first.length === ids.length &&
          first.every((b, i) => urlProblems(b.href, ids[i], mobile).length === 0 && b.text === (mobile ? MOBILE_LABEL : DESKTOP_LABEL)),
      )
      for (const id of ids) {
        const link = page.locator(`#${id} a.btn`)
        const problems = urlProblems(await link.getAttribute('href'), id, mobile)
        check(label(`${id}: link do trasy w Google Maps`), problems.length === 0, problems.join(', '))
        const buttonLabel = mobile ? MOBILE_LABEL : DESKTOP_LABEL
        check(label(`${id}: napis ${mobile ? 'telefon' : 'komputer'}`), (await link.evaluate(visibleText)) === buttonLabel)
        // Nazwa dla czytnika ekranu: ten sam napis + nazwa właściwego miejsca (wartość z config.json nie jest wypisywana).
        const named = page.locator(`#${id}`).getByRole('link', { name: `${buttonLabel} – ${venueNames.get(id)}`, exact: true })
        check(label(`${id}: czytnik ekranu: napis + nazwa miejsca`), (await named.count()) === 1)
        check(label(`${id}: nowa karta (target=_blank)`), (await link.getAttribute('target')) === '_blank')
        check(label(`${id}: rel noopener noreferrer`), /\bnoopener\b/.test((await link.getAttribute('rel')) ?? '') && /\bnoreferrer\b/.test((await link.getAttribute('rel')) ?? ''))
      }

      // 3. Kliknięcie → Mapy w nowej karcie → powrót do karty zaproszenia
      for (const id of ids) {
        await scrollToButton(page, id)
        const [popup] = await Promise.all([context.waitForEvent('page', { timeout: 10000 }), page.locator(`#${id} a.btn`).click()])
        // Stan zaraz po kliknięciu – Playwright przed kliknięciem sam czasem przewija do przycisku.
        const before = await invitationState(page)
        await popup.waitForLoadState('domcontentloaded')
        const problems = urlProblems(popup.url(), id, mobile)
        check(label(`${id}: kliknięcie otwiera trasę w nowej karcie`), problems.length === 0, problems.join(', '))
        check(label(`${id}: nowa karta to Mapy, nie pusta`), (await popup.locator('#atrapa-map').count()) === 1)
        check(label(`${id}: Mapy bez dostępu do zaproszenia (opener)`), await popup.evaluate(() => window.opener === null))
        if (id === ids[0]) await popup.screenshot({ path: join(out, `${name}-${lang}-${mode}-mapy.png`) })
        await popup.close()
        await page.bringToFront()
        const after = await invitationState(page)
        check(label(`${id}: powrót do karty – zaproszenie odblokowane`), after.unlocked)
        check(label(`${id}: powrót do karty – ten sam adres, bez klucza`), after.url === before.url && !after.url.includes(key))
        check(label(`${id}: powrót do karty – to samo miejsce na stronie`), sameView(before, after) && (await venueInView(page, id)), `${before.scrollY} → ${after.scrollY}`)
      }
      await page.screenshot({ path: join(out, `${name}-${lang}-${mode}-po-powrocie.png`) })

      // 4. Mapy w tej samej karcie (np. przeglądarka w aplikacji ignoruje nową kartę) i „wstecz”
      const id = ids.at(-1)
      await scrollToButton(page, id)
      let before = await invitationState(page)
      // kliknięcie z DOM (bez przewijania przez Playwright), link bez target – otwiera się w tej karcie
      await page.locator(`#${id} a.btn`).evaluate((a) => {
        a.removeAttribute('target')
        a.click()
      })
      await page.waitForURL((u) => u.hostname === 'www.google.com')
      const sameTabProblems = urlProblems(page.url(), id, mobile)
      check(label('Mapy w tej samej karcie: trasa do właściwego miejsca'), sameTabProblems.length === 0, sameTabProblems.join(', '))
      await page.goBack()
      let after = await invitationState(page)
      check(label('Mapy w tej samej karcie + wstecz: zaproszenie odblokowane'), after.unlocked)
      check(label('Mapy w tej samej karcie + wstecz: ten sam adres, bez klucza'), after.url === before.url && !after.url.includes(key))
      await page.waitForTimeout(300)
      after = await invitationState(page)
      check(label('Mapy w tej samej karcie + wstecz: to samo miejsce na stronie'), sameView(before, after) && (await venueInView(page, id)), `${before.scrollY} → ${after.scrollY}`)

      // 5. Karta wyrzucona z pamięci w tle i wczytana ponownie po powrocie (jak przeładowanie)
      // (gość przewija, przełącza się do Map, telefon zwalnia pamięć karty; po powrocie strona
      // wczytuje się od nowa z tego samego wpisu historii)
      await scrollToButton(page, ids[0])
      await page.waitForTimeout(1500) // przewijanie zapisuje pozycję najwyżej raz na sekundę
      before = await invitationState(page)
      await page.reload()
      after = await invitationState(page)
      await page.waitForTimeout(300)
      after = await invitationState(page)
      check(label('karta wczytana ponownie po powrocie: zaproszenie odblokowane'), after.unlocked)
      check(label('karta wczytana ponownie po powrocie: to samo miejsce na stronie'), sameView(before, after) && (await venueInView(page, ids[0])), `${before.scrollY} → ${after.scrollY}`)
      await page.screenshot({ path: join(out, `${name}-${lang}-${mode}-po-ponownym-wczytaniu.png`) })
    } catch (e) {
      check(label('przebieg testu'), false, e.message.split('\n')[0])
    } finally {
      await context.close()
    }
  }
  await browser.close()
}

await server.close()
const failed = results.filter((r) => r.ok === false).length
const skipped = results.filter((r) => r.ok === null).length
console.log(`\n${failed ? 'NIEZALICZONE' : 'ZALICZONE'}: ${results.filter((r) => r.ok).length} ok, ${failed} błędów, ${skipped} pominiętych profili.`)
console.log(`Zrzuty ekranu: ${out}`)
process.exit(failed ? 1 : 0)
