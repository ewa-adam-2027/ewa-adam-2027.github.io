// Testy dostępności (Playwright + axe-core) na komputerze i telefonach:
//   1. axe (WCAG 2.1 A/AA + dobre praktyki) – widok zablokowany i pełne zaproszenie; błędy „serious”
//      i „critical” przerywają test, pozostałe są tylko wypisywane,
//   2. kontrast tekstu, którego axe nie umie ocenić (złoty gradient w tytułach i na przyciskach),
//   3. struktura dla czytników ekranu: lang zgodny z językiem strony, przełącznik PL | EN ma nazwę
//      (grupa i przyciski, aria-pressed), jeden h1, kolejność nagłówków, nazwy linków
//      (przyciski Map mówią, którego miejsca dotyczą), tytuły map, ozdoby ukryte (aria-hidden),
//   4. duży tekst: czcionka 200% (jak większy rozmiar tekstu w przeglądarce) na wąskim telefonie
//      i powiększenie 200% (jak skalowanie strony w Chrome na Androidzie) – nic nie wychodzi poza
//      ekran, nie jest ucięte, tekst nie nachodzi na tekst ani obrazki, brak przewijania w bok,
//   5. klawiatura (komputer): Tab dociera do każdego linku, fokus ma widoczną obwódkę (kontrast ≥ 3:1),
//   6. „ogranicz ruch” (prefers-reduced-motion): żadnych trwających animacji, przewijanie bez animacji.
// Wszystko w obu językach strony (telefon po polsku → PL, po angielsku → EN).
// Mapy Google są podmieniane na pustą stronę (test nie zależy od sieci Google; czcionki ładują się normalnie).
// Wypisywane są tylko nazwy reguł i klasy elementów – nigdy treść strony ani klucz. Szczegóły z axe
// (z fragmentami HTML, czyli prawdziwymi danymi) i zrzuty ekranu trafiają do katalogu wyników
// (domyślnie nowy katalog w /tmp) – nie kopiuj ich do repozytorium.
//
// Użycie: node scripts/qa/a11y.mjs [--no-build] [--out <katalog>]
// Kod wyjścia 0 = wszystko OK.
import { execSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { chromium, devices, firefox, webkit } from 'playwright'
import { preview } from 'vite'
import { readKey } from './sensitive.mjs'
import { LOCALES } from './profiles.mjs'
import { texts } from '../../src/texts.js'

const args = process.argv.slice(2)
const outIndex = args.indexOf('--out')
const out = outIndex >= 0 ? args[outIndex + 1] : mkdtempSync(join(tmpdir(), 'qa-a11y-'))
mkdirSync(out, { recursive: true })

if (!args.includes('--no-build')) execSync('npm run -s build', { stdio: 'inherit' })

const key = readKey()
const server = await preview({ preview: { port: 0, strictPort: false, host: '127.0.0.1' }, logLevel: 'silent' })
const base = server.resolvedUrls.local[0]

// Wąski telefon z Androidem (np. Galaxy S24 / A-seria): 360 px.
const android360 = {
  viewport: { width: 360, height: 780 },
  screen: { width: 360, height: 780 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: devices['Pixel 7'].userAgent,
}
// Powiększenie 200% w Chrome na Androidzie zmniejsza szerokość strony o połowę (412 px → 206 px).
const pixel7Zoom200 = {
  ...devices['Pixel 7'],
  viewport: { width: 206, height: 420 },
  deviceScaleFactor: devices['Pixel 7'].deviceScaleFactor * 2,
}

const profiles = [
  { name: 'desktop-chrome', type: chromium, options: { viewport: { width: 1280, height: 900 } }, desktop: true },
  { name: 'android-pixel7', type: chromium, options: devices['Pixel 7'], bigText: true },
  { name: 'android-360', type: chromium, options: android360, bigText: true },
  { name: 'android-pixel7-zoom200', type: chromium, options: pixel7Zoom200 },
  // Playwright nie emuluje telefonu w Firefoksie – to Gecko z wąskim oknem.
  { name: 'firefox-360', type: firefox, options: { viewport: { width: 360, height: 780 }, hasTouch: true }, bigText: true },
  { name: 'iphone15-webkit', type: webkit, options: devices['iPhone 15'], bigText: true },
]

const results = []
const check = (profile, name, ok, detail = '') => {
  results.push({ profile, name, ok, detail })
  console.log(`${ok ? '✔' : '✖'} [${profile}] ${name}${detail ? ` – ${detail}` : ''}`)
}

const stubMaps = (context) =>
  context.route(/^https:\/\/(www\.)?google\.[a-z.]+\/maps/, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="pl"><title>Mapa</title><body></body></html>' }),
  )

const open = async (browser, options, { withKey, reducedMotion, lang = 'pl' } = {}) => {
  const context = await browser.newContext({ locale: LOCALES[lang], ...options, ...(reducedMotion ? { reducedMotion: 'reduce' } : {}) })
  await stubMaps(context)
  const page = await context.newPage()
  await page.goto(withKey ? `${base}#k=${key}` : base)
  await page.locator(withKey ? '#potwierdzenie' : '.hero__text').waitFor({ timeout: 15000 })
  await page.evaluate(() => document.fonts.ready)
  return { context, page }
}

// ---------- 1. axe ----------
const runAxe = async (profile, view, page) => {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
    .analyze()
  writeFileSync(join(out, `${profile}-${view.replace('/', '-')}-axe.json`), JSON.stringify(result.violations, null, 2))
  const bad = result.violations.filter((v) => ['serious', 'critical'].includes(v.impact))
  const minor = result.violations.filter((v) => !['serious', 'critical'].includes(v.impact))
  const summary = (list) => list.map((v) => `${v.id} (${v.impact}, ${v.nodes.length}×)`).join(', ')
  check(profile, `${view}: axe bez błędów serious/critical`, bad.length === 0, summary(bad))
  if (minor.length) console.log(`  ℹ [${profile}] ${view}: axe – drobniejsze uwagi: ${summary(minor)}`)
}

// ---------- 2. kontrast tekstu, którego axe nie ocenia ----------
// axe pomija tekst na gradiencie i na tle z obrazkiem (koronkowe karty, wzór tła strony) – sprawdzamy
// kolor tekstu (albo każdy kolor gradientu) względem możliwych teł: bieli kart, kremowego tła strony
// i najciemniejszego miejsca stopki. Tekst tylko dla czytników (.sr-only) pomijamy.
const textContrast = (page) =>
  page.evaluate(() => {
    const parse = (c) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)
    const lum = ([r, g, b]) => {
      const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    const ratio = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
      return (x + 0.05) / (y + 0.05)
    }
    const stops = (bg) => (bg.match(/rgba?\([^)]*\)/g) ?? []).map(parse)
    const large = (el) => {
      const cs = getComputedStyle(el)
      const px = parseFloat(cs.fontSize)
      return px >= 24 || (px >= 18.66 && Number(cs.fontWeight) >= 700)
    }
    const cream = parse(getComputedStyle(document.body).backgroundColor)
    // tło strony: biel kart, kremowe tło i najciemniejsze miejsce stopki (krem + złoty gradient)
    const footerBottom = cream.map((v, i) => Math.round(v * 0.75 + [236, 217, 154][i] * 0.25))
    const pageBgs = [[255, 255, 255], cream, footerBottom]
    const backgroundsOf = (el) => {
      for (let e = el; e; e = e.parentElement) {
        const s = getComputedStyle(e)
        const c = (s.backgroundColor.match(/[\d.]+/g) ?? []).map(Number)
        if (c.length >= 3 && (c[3] ?? 1) > 0.9) return [c.slice(0, 3)]
        if (e.matches('.btn') && s.backgroundImage.includes('gradient')) return stops(s.backgroundImage)
        if (s.backgroundImage !== 'none') return pageBgs
      }
      return pageBgs
    }
    const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim())
    const found = []
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('[aria-hidden="true"], .sr-only, script, style, noscript') || !el.textContent.trim()) continue
      const cs = getComputedStyle(el)
      const textOnGradient = cs.backgroundClip === 'text' || cs.webkitBackgroundClip === 'text'
      const desc = `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`
      const need = large(el) ? 3 : 4.5
      if (textOnGradient) {
        const worst = Math.min(...stops(cs.backgroundImage).flatMap((s) => pageBgs.map((b) => ratio(s, b))))
        found.push({ desc, worst, need })
      } else if (cs.backgroundImage.includes('gradient') && el.matches('.btn')) {
        const worst = Math.min(...stops(cs.backgroundImage).map((s) => ratio(s, parse(cs.color))))
        found.push({ desc, worst, need })
      } else if (ownText(el)) {
        const worst = Math.min(...backgroundsOf(el).map((b) => ratio(parse(cs.color), b)))
        found.push({ desc, worst, need })
      }
    }
    return found
  })

// ---------- 3. struktura dla czytników ekranu ----------
const structure = (page) =>
  page.evaluate(() => {
    const visible = (el) => !el.closest('[aria-hidden="true"]')
    const name = (el) => (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim()
    const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter(visible).map((h) => Number(h.tagName[1]))
    const skipped = headings.some((level, i) => i > 0 && level > headings[i - 1] + 1) || headings[0] !== 1
    const svgs = [...document.querySelectorAll('svg')].filter(
      (s) => visible(s) && !(s.getAttribute('role') === 'img' && s.getAttribute('aria-label')),
    )
    const labels = [...document.querySelectorAll('[role="img"][aria-label]')].map((s) => s.getAttribute('aria-label'))
    const mapsLinks = [...document.querySelectorAll('.venue a[href*="google"]')].map((a) => {
      const venue = a.closest('.venue')
      const venueName = venue.querySelector('.venue__name')?.textContent.trim() ?? ''
      return { names: name(a), includesVenue: !!venueName && name(a).includes(venueName) }
    })
    const linkNames = [...document.querySelectorAll('a[href]')].filter(visible).map(name)
    const switches = [...document.querySelectorAll('.lang-switch')]
    const buttons = switches.flatMap((g) => [...g.querySelectorAll('button')])
    return {
      lang: document.documentElement.lang,
      switchGroups: switches.filter((g) => g.getAttribute('role') === 'group' && g.getAttribute('aria-label')).length,
      switchButtons: buttons.map((b) => ({ name: b.textContent.replace(/\s+/g, ' ').trim(), pressed: b.getAttribute('aria-pressed'), lang: b.lang })),
      h1: headings.filter((l) => l === 1).length,
      skipped,
      unhiddenSvgs: svgs.length,
      placeholderLabels: labels.filter((l) => /miejsce na zdjęcie/i.test(l)).length,
      iframesWithoutTitle: [...document.querySelectorAll('iframe')].filter((f) => !f.title.trim()).length,
      mapsLinks: mapsLinks.length,
      mapsLinksNamed: mapsLinks.filter((m) => m.includesVenue).length,
      mapsLinksUnique: new Set(mapsLinks.map((m) => m.names)).size === mapsLinks.length,
      emptyLinks: linkNames.filter((n) => !n).length,
    }
  })

// ---------- 4. duży tekst: nic uciętego, nachodzącego ani wychodzącego poza ekran ----------
const layoutProblems = (page) =>
  page.evaluate(() => {
    const vw = document.documentElement.clientWidth
    const desc = (el) => `${el.tagName.toLowerCase()}${el.classList.length ? '.' + [...el.classList].join('.') : ''}`
    const problems = []
    const sw = document.documentElement.scrollWidth
    if (sw > vw + 1) problems.push(`przewijanie w bok: ${sw} px > ${vw} px`)
    const blockOf = (el) => {
      for (let e = el; e && e !== document.body; e = e.parentElement) {
        if (!getComputedStyle(e).display.startsWith('inline')) return e
      }
      return document.body
    }
    const clipsOf = (el) => {
      const list = []
      for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
        const cs = getComputedStyle(e)
        if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') list.push(e)
      }
      return list
    }
    const texts = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement
      if (!node.textContent.trim() || el.closest('[aria-hidden="true"], .sr-only, script, style, noscript')) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5)
      const block = blockOf(el).getBoundingClientRect()
      const clips = clipsOf(el).map((c) => [c, c.getBoundingClientRect()])
      for (const r of rects) {
        if (r.left < -1 || r.right > vw + 1) problems.push(`poza ekranem: ${desc(el)}`)
        // tekst szerszy niż jego blok (np. zbyt długie słowo) – nachodzi na sąsiednie elementy
        if (r.left < block.left - 2 || r.right > block.right + 2) problems.push(`wychodzi poza blok: ${desc(el)}`)
        for (const [c, cr] of clips) {
          if (r.left < cr.left - 1 || r.right > cr.right + 1 || r.top < cr.top - 1 || r.bottom > cr.bottom + 1)
            problems.push(`ucięty przez ${desc(c)}: ${desc(el)}`)
        }
        texts.push({ el, r })
      }
    }
    // tekst nachodzący na inny tekst albo na obrazek / mapę
    const media = [...document.querySelectorAll('img, iframe, svg[role="img"]')].map((m) => ({ el: m, r: m.getBoundingClientRect() }))
    const overlap = (a, b) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2
    for (let i = 0; i < texts.length; i++) {
      for (let j = i + 1; j < texts.length; j++) {
        if (texts[i].el !== texts[j].el && overlap(texts[i].r, texts[j].r))
          problems.push(`tekst nachodzi na tekst: ${desc(texts[i].el)} / ${desc(texts[j].el)}`)
      }
      for (const m of media) {
        if (overlap(texts[i].r, m.r)) problems.push(`tekst nachodzi na obrazek: ${desc(texts[i].el)} / ${desc(m.el)}`)
      }
    }
    return [...new Set(problems)]
  })

const checkLayout = async (profile, view, page, shot) => {
  const problems = await layoutProblems(page)
  check(profile, `${view}: układ (nic uciętego / nachodzącego / w bok)`, problems.length === 0, problems.slice(0, 6).join('; '))
  if (shot) await page.screenshot({ path: join(out, `${profile}-${shot}.png`), fullPage: true, scale: 'css' })
}

const bigText = (page) =>
  page.addStyleTag({ content: 'html { font-size: 200% !important; }' }).then(() => page.waitForTimeout(300))

// ---------- 5. klawiatura ----------
const keyboard = async (profile, view, page) => {
  const reached = new Set()
  const bad = []
  const total = await page.evaluate(() => {
    document.querySelectorAll('a[href]').forEach((a, i) => (a.dataset.a11yIdx = String(i)))
    return document.querySelectorAll('a[href]').length
  })
  for (let i = 0; i < total * 3 + 10; i++) {
    await page.keyboard.press('Tab')
    const info = await page.evaluate(() => {
      const el = document.activeElement
      if (!el || el === document.body) return null
      const cs = getComputedStyle(el)
      const rgb = (cs.outlineColor.match(/[\d.]+/g) ?? []).map(Number)
      const lum = (c) => {
        const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
        return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
      }
      const contrast = rgb.length >= 3 ? (1.05 / (lum(rgb) + 0.05)) : 0 // względem białego tła
      return {
        idx: el.dataset?.a11yIdx ?? null,
        tag: el.tagName.toLowerCase(),
        desc: `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`,
        visible: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2 && (rgb[3] ?? 1) > 0 && contrast >= 3,
      }
    })
    if (!info) continue
    if (info.idx !== null) reached.add(info.idx)
    if (info.tag !== 'iframe' && !info.visible) bad.push(info.desc)
  }
  check(profile, `${view}: Tab dociera do wszystkich linków`, reached.size === total, `${reached.size}/${total}`)
  check(profile, `${view}: widoczna obwódka fokusu (kontrast ≥ 3:1)`, bad.length === 0, [...new Set(bad)].join(', '))
}

// ---------- 6. ograniczenie ruchu ----------
const motion = (page) =>
  page.evaluate(() => ({
    running: document.getAnimations().filter((a) => a.playState === 'running').length,
    smoothScroll: getComputedStyle(document.documentElement).scrollBehavior === 'smooth',
  }))

for (const { name, type, options, desktop, bigText: testBigText } of profiles) {
  let browser
  try {
    browser = await type.launch()
  } catch (e) {
    console.log(`⚠ [${name}] pominięto – przeglądarka nie startuje: ${e.message.split('\n')[0]}`)
    results.push({ profile: name, name: 'launch', ok: null })
    continue
  }
  try {
    const views = ['pl', 'en'].flatMap((lang) => [false, true].map((withKey) => ({ lang, withKey })))
    for (const { lang, withKey } of views) {
      const view = `${lang}/${withKey ? 'zaproszenie' : 'zablokowany'}`
      const { context, page } = await open(browser, options, { withKey, lang })
      if (!name.includes('zoom')) {
        await runAxe(name, view, page)
        const s = await structure(page)
        check(name, `${view}: lang="${lang}"`, s.lang === lang)
        const t = texts[lang]
        check(
          name,
          `${view}: przełącznik PL | EN: grupa z nazwą, przyciski z nazwami i aria-pressed`,
          s.switchGroups === 1 &&
            s.switchButtons.length === 2 &&
            s.switchButtons.every((b) => b.name === `${b.lang.toUpperCase()} – ${t.switchNames[b.lang]}` && b.pressed === String(b.lang === lang)),
        )
        check(name, `${view}: dokładnie jeden h1, nagłówki bez przeskoków`, s.h1 === 1 && !s.skipped)
        check(name, `${view}: ozdobne SVG ukryte przed czytnikiem`, s.unhiddenSvgs === 0, `${s.unhiddenSvgs} bez aria-hidden/etykiety`)
        check(name, `${view}: etykiety ilustracji bez „miejsce na zdjęcie”`, s.placeholderLabels === 0)
        check(name, `${view}: linki mają nazwy`, s.emptyLinks === 0)
        if (withKey) {
          check(name, `${view}: mapy mają tytuły`, s.iframesWithoutTitle === 0)
          check(
            name,
            `${view}: przyciski Map mówią, którego miejsca dotyczą`,
            s.mapsLinks > 0 && s.mapsLinksNamed === s.mapsLinks && s.mapsLinksUnique,
            `${s.mapsLinksNamed}/${s.mapsLinks} z nazwą miejsca`,
          )
        }
        const low = (await textContrast(page)).filter((g) => g.worst < g.need)
        const lowList = [...new Set(low.map((g) => `${g.desc} ${g.worst.toFixed(2)} < ${g.need}`))]
        check(name, `${view}: kontrast tekstu (także na gradiencie i wzorze tła)`, low.length === 0, lowList.join(', '))
      }
      await checkLayout(name, view, page, `${lang}-${withKey ? 2 : 1}-${view.split('/')[1]}`)
      if (testBigText) {
        await bigText(page)
        await checkLayout(name, `${view} + tekst 200%`, page, `${lang}-${withKey ? 4 : 3}-${view.split('/')[1]}-tekst200`)
      }
      if (desktop) {
        await page.close()
        const fresh = await context.newPage() // ten sam kontekst – ten sam język telefonu
        await fresh.goto(withKey ? `${base}#k=${key}` : base)
        await fresh.locator(withKey ? '#potwierdzenie' : '.hero__text').waitFor({ timeout: 15000 })
        // mapy ładują się leniwie – wczytujemy je przed testem, żeby ładowanie nie zabrało fokusu w trakcie
        await fresh.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
        await fresh.waitForLoadState('networkidle')
        await fresh.evaluate(() => window.scrollTo(0, 0))
        await keyboard(name, view, fresh)
      }
      await context.close()
    }
    if (desktop) {
      const { context, page } = await open(browser, options, { withKey: true, reducedMotion: true, lang: 'en' })
      const m = await motion(page)
      check(name, 'ogranicz ruch: brak trwających animacji', m.running === 0, `${m.running} animacji`)
      check(name, 'ogranicz ruch: przewijanie bez animacji', !m.smoothScroll)
      await context.close()
    }
  } catch (e) {
    check(name, 'przebieg testu', false, e.message.split('\n')[0].replaceAll(key, '<klucz>'))
  } finally {
    await browser.close()
  }
}

await server.close()
const failed = results.filter((r) => r.ok === false).length
const skipped = results.filter((r) => r.ok === null).length
console.log(`\n${failed ? 'NIEZALICZONE' : 'ZALICZONE'}: ${results.filter((r) => r.ok).length} ok, ${failed} błędów, ${skipped} pominiętych profili.`)
console.log(`Zrzuty ekranu i szczegóły axe: ${out}`)
process.exit(failed ? 1 : 0)
