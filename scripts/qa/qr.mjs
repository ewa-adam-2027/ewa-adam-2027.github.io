// Test kodu QR do druku (npm run qr): czy jest mało gęsty, ma cichą strefę i czy da się go odczytać
// po wydrukowaniu w małym rozmiarze.
//
// Dla tymczasowych, losowych kluczy (nie prawdziwego – ten nie jest potrzebny) uruchamia
// scripts/generate-qr.mjs do katalogu tymczasowego i sprawdza:
//   1. klucz 16-bajtowy: najwyżej 33×33 moduły (wersja 4), korekcja M, margines 4 moduły, czarny na białym,
//      SVG ma fizyczny rozmiar 3 cm,
//   2. odczyt dekoderem jsQR obrazu PNG i SVG przeskalowanego do 3 cm przy 300, 200 i 150 dpi, także
//      z rozmyciem (rozlany tusz, nieostre zdjęcie) i szumem (faktura papieru) – zawsze dokładnie ten adres,
//   3. stary klucz 32-bajtowy: kod nadal powstaje i daje się odczytać (gęstszy; gęstość i odczyt przy
//      mocnym rozmyciu tylko informacyjnie).
// Z opcją --real sprawdza też kod dla prawdziwego klucza (WEDDING_KEY / .wedding-key), bez wypisywania go.
//
// Użycie: node scripts/qa/qr.mjs [--real] [--out <katalog>]
// Kod wyjścia 0 = wszystko OK. Klucz ani adres z kluczem nigdy nie są wypisywane.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import jsQR from 'jsqr'
import { chromium } from 'playwright'
import { readKey } from './sensitive.mjs'

const args = process.argv.slice(2)
const outIndex = args.indexOf('--out')
const out = outIndex >= 0 ? args[outIndex + 1] : mkdtempSync(join(tmpdir(), 'qa-qr-'))
mkdirSync(out, { recursive: true })

const SITE = 'https://ewa-adam-2027.github.io/'
const MARGIN = 4
const CM = 3

const results = []
const check = (group, name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? '✔' : '✖'} [${group}] ${name}${detail ? ` – ${detail}` : ''}`)
}

// Warianty „wydruku”: rozmiar w pikselach dla 3 cm przy danym dpi, rozmycie (rozlany tusz, px) i szum
// (ziarno papieru, ± wartość 0–255, potem lekkie wygładzenie jak w aparacie).
const px = (dpi) => Math.round((CM / 2.54) * dpi)
const variants = [
  { name: '300 dpi', size: px(300), blur: 0, noise: 0 },
  { name: '300 dpi, rozmycie 1,5 px', size: px(300), blur: 1.5, noise: 0 },
  { name: '300 dpi, rozmycie 1 px + szum', size: px(300), blur: 1, noise: 60 },
  { name: '200 dpi, rozmycie 1 px', size: px(200), blur: 1, noise: 0 },
  { name: '200 dpi, rozmycie 1 px + szum', size: px(200), blur: 1, noise: 50 },
  { name: '150 dpi, rozmycie 1 px + szum', size: px(150), blur: 1, noise: 40 },
  // Mocne rozmycie – tu dawny kod (49×49, margines 2) i kod dla klucza 32 B już się nie odczytywały.
  { name: '300 dpi, rozmycie 3 px', size: px(300), blur: 3, noise: 0, hard: true },
]

const browser = await chromium.launch()
const page = await browser.newPage()

// Rysuje obraz (PNG/SVG jako data URL) na płótnie o zadanym rozmiarze, z rozmyciem i szumem,
// i zwraca piksele RGBA.
const render = (dataUrl, { size, blur, noise }) =>
  page.evaluate(
    async ({ dataUrl, size, blur, noise }) => {
      const img = new Image()
      img.src = dataUrl
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, size, size)
      ctx.imageSmoothingQuality = 'high'
      if (blur) ctx.filter = `blur(${blur}px)`
      ctx.drawImage(img, 0, 0, size, size)
      const data = ctx.getImageData(0, 0, size, size)
      let seed = 12345 // powtarzalny szum (mulberry32)
      const rnd = () => {
        seed = (seed + 0x6d2b79f5) | 0
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
      }
      for (let i = 0; i < data.data.length; i += 4) {
        const n = noise ? (rnd() - 0.5) * 2 * noise : 0
        for (let c = 0; c < 3; c++) data.data[i + c] = Math.max(0, Math.min(255, data.data[i + c] + n))
      }
      if (!noise) return Array.from(data.data)
      // Ziarno papieru widziane przez aparat: obiektyw i odszumianie telefonu lekko je wygładzają.
      ctx.putImageData(data, 0, 0)
      const camera = document.createElement('canvas')
      camera.width = camera.height = size
      const cctx = camera.getContext('2d', { willReadFrequently: true })
      cctx.filter = 'blur(0.8px)'
      cctx.drawImage(canvas, 0, 0)
      return Array.from(cctx.getImageData(0, 0, size, size).data)
    },
    { dataUrl, size, blur, noise },
  )

// Sprawdza, czy pas cichej strefy (MARGIN modułów przy krawędzi) w PNG jest całkowicie biały.
const quietZoneWhite = (dataUrl, total) =>
  page.evaluate(
    async ({ dataUrl, total, margin }) => {
      const img = new Image()
      img.src = dataUrl
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0)
      const { data, width } = ctx.getImageData(0, 0, img.width, img.height)
      const band = Math.floor((img.width / total) * margin)
      for (let y = 0; y < img.height; y++) {
        for (let x = 0; x < img.width; x++) {
          if (x >= band && x < img.width - band && y >= band && y < img.height - band) continue
          const i = (y * width + x) * 4
          if (data[i] < 250 || data[i + 1] < 250 || data[i + 2] < 250) return false
        }
      }
      // pierwszy moduł znacznika pozycji tuż za cichą strefą musi być ciemny
      const i = ((band + 2) * width + band + 2) * 4
      return data[i] < 30 && data[i + 1] < 30 && data[i + 2] < 30
    },
    { dataUrl, total, margin: MARGIN },
  )

async function testKey(group, key, { strict }) {
  const dir = join(out, group)
  const output = execFileSync(process.execPath, ['scripts/generate-qr.mjs', SITE, '--out', dir, '--cm', String(CM)], {
    env: { ...process.env, WEDDING_KEY: key },
    encoding: 'utf8',
  })
  const url = `${SITE}#k=${key}`
  check(group, 'wynik skryptu nie zawiera klucza', !output.includes(key))
  check(group, 'skrypt podaje liczbę modułów i zalecany rozmiar', /siatka \d+×\d+/.test(output) && /Zalecany najmniejszy rozmiar/.test(output))

  const svg = readFileSync(join(dir, 'qr-zaproszenie.svg'), 'utf8')
  const total = Number(svg.match(/viewBox="0 0 (\d+) \d+"/)?.[1])
  const modules = total - 2 * MARGIN
  const ok33 = modules <= 33
  check(group, `gęstość: ${modules}×${modules} modułów`, strict ? ok33 : true, strict ? 'wymagane ≤ 33×33' : 'tylko informacyjnie')
  check(group, 'SVG: czarny na białym', /stroke="#000000"/.test(svg) && /fill="#ffffff"/.test(svg))
  check(group, `SVG: fizyczny rozmiar ${CM} cm`, svg.includes(`width="${CM * 10}mm"`))

  const pngUrl = `data:image/png;base64,${readFileSync(join(dir, 'qr-zaproszenie.png')).toString('base64')}`
  const svgUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
  check(group, `PNG: cicha strefa ${MARGIN} moduły, biała`, await quietZoneWhite(pngUrl, total))

  for (const [kind, dataUrl] of [['PNG', pngUrl], ['SVG', svgUrl]]) {
    for (const variant of variants) {
      const pixels = await render(dataUrl, variant)
      const decoded = jsQR(Uint8ClampedArray.from(pixels), variant.size, variant.size)
      const moduleMm = ((CM * 10) / total).toFixed(2)
      const ok = decoded?.data === url
      const info = variant.hard && !strict && !ok // dla starego, gęstego kodu tylko informacyjnie
      check(
        group,
        `odczyt ${kind} ${CM} cm (moduł ${moduleMm} mm), ${variant.name}`,
        ok || info,
        decoded ? (ok ? '' : 'inny adres') : `nie odczytano${info ? ' (informacyjnie)' : ''}`,
      )
    }
  }
}

try {
  await testKey('klucz 16 B', randomBytes(16).toString('base64url'), { strict: true })
  await testKey('klucz 32 B (stary)', randomBytes(32).toString('base64url'), { strict: false })
  if (args.includes('--real')) {
    const key = readKey()
    await testKey('prawdziwy klucz', key, { strict: Buffer.from(key, 'base64url').length <= 16 })
  }
} finally {
  await browser.close()
}

const failed = results.filter((ok) => !ok).length
console.log(`\n${failed ? `✖ ${failed} błędów` : '✔ Wszystko OK'} (pliki: ${out})`)
process.exit(failed ? 1 : 0)
