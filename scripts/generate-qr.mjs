// Generuje kod QR prowadzący do strony – do wydruku na zaproszeniu.
// Do adresu dopisywany jest klucz (#k=...) z WEDDING_KEY albo pliku .wedding-key (klucz główny, partia 1),
// a z opcją --batch <nazwa> – klucz tej partii z WEDDING_KEYS / .wedding-keys.json (scripts/keys.mjs).
// Bez klucza strona pokazuje tylko prośbę o zeskanowanie kodu.
//
// Kod jest przygotowany do małego wydruku (ok. 3 cm):
//   - poziom korekcji błędów M (ok. 15% uszkodzeń) – przy 16-bajtowym kluczu daje wersję 4
//     (33×33 moduły); Q i H wymagałyby wersji 5–6, czyli mniejszych modułów przy tym samym
//     rozmiarze, a przy słabym druku (rozlewający się tusz, niska rozdzielczość) większe moduły
//     pomagają bardziej niż zapas korekcji,
//   - cały adres w jednym segmencie bajtowym (zwykły link, który odczyta każdy aparat),
//   - margines 4 moduły (cicha strefa wg normy QR), czarny na białym (najwyższy kontrast),
//   - SVG o fizycznym rozmiarze (cm) do druku i PNG z całkowitą liczbą pikseli na moduł.
//
// Użycie: npm run qr -- https://ewa-adam-2027.github.io/ [--batch <nazwa>] [--cm 3] [--out <katalog>]
// Adres z kluczem nie jest wypisywany na ekran.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import QRCode from 'qrcode'
import { mainKey, readBatches } from './keys.mjs'

const MARGIN = 4 // moduły cichej strefy (norma QR)
const MIN_MODULE_MM = 0.7 // zalecany najmniejszy moduł przy zwykłej drukarce / tanim druku
const EC_LEVEL = 'M'
const PNG_SCALE = 30 // pikseli na moduł (41 modułów z marginesem → 1230 px)

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : fallback
}
const base = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'))
if (!base) {
  console.error('Podaj adres strony, np.: npm run qr -- https://ewa-adam-2027.github.io/')
  process.exit(1)
}
const sizeCm = Number(String(option('--cm', '3')).replace(',', '.'))
if (!(sizeCm > 0)) {
  console.error('Rozmiar wydruku (--cm) musi być liczbą, np. --cm 3')
  process.exit(1)
}
const outDir = option('--out', '.')
mkdirSync(outDir, { recursive: true })

const batch = option('--batch', null)
let key
if (batch) {
  let batches
  try {
    ;({ batches } = readBatches())
  } catch (e) {
    console.error(e.message)
    process.exit(1)
  }
  key = batches[batch]
  if (!key) {
    console.error(`Nie ma partii "${batch}" (lista: npm run encrypt -- --list).`)
    process.exit(1)
  }
} else {
  key = mainKey()
  if (!key) {
    console.error('Brak klucza (.wedding-key albo WEDDING_KEY) – kod QR nie otworzyłby zaproszenia.')
    process.exit(1)
  }
}
const page = base.split('#')[0]
const url = `${page}#k=${key}`

const segments = [{ data: url, mode: 'byte' }]
const options = {
  errorCorrectionLevel: EC_LEVEL,
  margin: MARGIN,
  color: { dark: '#000000ff', light: '#ffffffff' },
}
const { version, modules } = QRCode.create(segments, options)
const total = modules.size + 2 * MARGIN // z cichą strefą
const fmt = (n, digits = 1) => n.toFixed(digits).replace('.', ',')

const png = join(outDir, 'qr-zaproszenie.png')
const svgFile = join(outDir, 'qr-zaproszenie.svg')
await QRCode.toFile(png, segments, { ...options, scale: PNG_SCALE })
// Fizyczny rozmiar SVG (cały kod z marginesem) – po wstawieniu do projektu ma od razu właściwą wielkość.
const svg = (await QRCode.toString(segments, { ...options, type: 'svg' })).replace(
  /^<svg /,
  `<svg width="${+(sizeCm * 10).toFixed(2)}mm" height="${+(sizeCm * 10).toFixed(2)}mm" `,
)
writeFileSync(svgFile, svg)

const moduleMm = (sizeCm * 10) / total
const minCm = (total * MIN_MODULE_MM) / 10
console.log(`Zapisano ${png} i ${svgFile} dla: ${page}#k=<klucz${batch ? ` partii ${batch}` : ' główny'}>`)
console.log(
  `Kod QR: wersja ${version} (siatka ${modules.size}×${modules.size}), korekcja błędów ${EC_LEVEL}, ` +
    `z cichą strefą szerokości ${MARGIN} modułów: ${total}×${total}.`,
)
console.log(
  `Wydruk ${fmt(sizeCm)} cm (z marginesem): moduł ${fmt(moduleMm, 2)} mm. ` +
    `Zalecany najmniejszy rozmiar: ${fmt(Math.ceil(minCm * 10) / 10)} cm (moduł ≥ ${fmt(MIN_MODULE_MM)} mm).`,
)
if (moduleMm < MIN_MODULE_MM) {
  console.log(`⚠ Moduł mniejszy niż ${fmt(MIN_MODULE_MM)} mm – wydrukuj kod większy (--cm).`)
}
if (version > 4) {
  console.log('⚠ Kod jest gęsty (siatka większa niż 33×33) – długi klucz? Krótszy: npm run encrypt -- --new-key --force')
}
