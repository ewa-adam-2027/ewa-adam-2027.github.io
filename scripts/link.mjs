// Osobiste linki dla gości, którzy odpowiedzieli (do wysłania mailem, SMS-em, WhatsAppem).
// Każdy link ma własny klucz i można go unieważnić osobno; kod QR (wspólny, partia 1) i pozostałe linki działają dalej.
//
// Użycie:
//   npm run link -- "Rodzina Kowalskich"            – tworzy klucz i wypisuje link (jedyne miejsce, gdzie klucz jest widoczny:
//                                                      to link do skopiowania) oraz zapisuje kod QR (PNG i SVG) w linki/
//   npm run link -- --list                          – etykiety i daty utworzenia (bez kluczy)
//   npm run link -- --revoke "Rodzina Kowalskich"   – usuwa klucz (po wdrożeniu link pokaże komunikat o nieaktualnym linku)
//   opcje: --out <katalog> (domyślnie linki/, w .gitignore), --cm <rozmiar kodu QR>
// Klucze i etykiety: .wedding-links.json / sekret WEDDING_LINKS (scripts/keys.mjs) – etykiet nie ma w publikowanej stronie.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import QRCode from 'qrcode'
import { frozenKey, mainKey, readBatches, readLinks, writeLinks } from './keys.mjs'

const SITE = 'https://ewa-adam-2027.github.io/'
const MAX_LABEL = 80
const fail = (msg) => {
  console.error(`✖ ${msg}`)
  process.exit(1)
}
const args = process.argv.slice(2)
const option = (name, fallback) => {
  const i = args.indexOf(name)
  if (i < 0) return fallback
  if (!args[i + 1] || args[i + 1].startsWith('--')) fail(`Podaj wartość po ${name}.`)
  return args[i + 1]
}
const valued = new Set(['--out', '--cm', '--revoke'])
const positional = args.filter((a, i) => !a.startsWith('--') && !valued.has(args[i - 1]))

let store
try {
  store = readLinks()
} catch (e) {
  fail(e.message)
}
const { links, fromEnv, file } = store
const editable = () => {
  if (fromEnv) fail('Ustawiona jest zmienna WEDDING_LINKS – linki zmienia się w pliku .wedding-links.json (bez tej zmiennej).')
}
const next = (intro) => {
  console.log(intro)
  console.log(`  gh secret set WEDDING_LINKS < ${file}`)
  console.log('  gh workflow run deploy.yml --ref develop')
}

if (args.includes('--list')) {
  const entries = Object.entries(links)
  console.log(`Osobiste linki (${entries.length}; z ${fromEnv ? 'WEDDING_LINKS' : file}):`)
  for (const [label, { created }] of entries) console.log(`  - ${label} – utworzony ${created ?? '?'}`)
  process.exit(0)
}

const revoke = option('--revoke', null)
if (revoke) {
  editable()
  if (!(revoke in links)) fail(`Nie ma linku „${revoke}” (lista: npm run link -- --list).`)
  const key = links[revoke].key
  if (key === frozenKey() || key === mainKey()) fail('Ten klucz jest kluczem partii 1 – zamrożonym do ślubu, nie można go usunąć.')
  if (Object.values(readBatches().batches).includes(key)) fail('Ten klucz jest też kluczem partii kodów QR – usunięcie linku nic by nie zmieniło.')
  const { [revoke]: _, ...rest } = links
  writeLinks(rest)
  console.log(`Usunięto link „${revoke}” z ${file}.`)
  next('Po wdrożeniu ten link pokaże komunikat o nieaktualnym linku; kod QR z zaproszeń i pozostałe linki działają dalej. Dalej:')
  process.exit(0)
}

const label = positional.join(' ').trim()
if (!label) fail('Podaj etykietę gościa albo domu, np.: npm run link -- "Rodzina Kowalskich" (inne opcje: --list, --revoke).')
if (label.length > MAX_LABEL) fail(`Etykieta może mieć najwyżej ${MAX_LABEL} znaków.`)
editable()
if (label in links) fail(`Link „${label}” już istnieje – jego klucz zostaje bez zmian (inna etykieta albo najpierw --revoke).`)

const sizeCm = Number(String(option('--cm', '3')).replace(',', '.'))
if (!(sizeCm > 0)) fail('Rozmiar kodu QR (--cm) musi być liczbą, np. --cm 3')
const outDir = option('--out', 'linki')

const key = randomBytes(16).toString('base64url')
const url = `${SITE}#k=${key}`
const created = new Date().toISOString().slice(0, 10)
writeLinks({ ...links, [label]: { key, created } })

mkdirSync(outDir, { recursive: true, mode: 0o700 })
const slug =
  label.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'gosc'
const base = join(outDir, `link-${slug}-${key.slice(0, 4).toLowerCase().replace(/[^a-z0-9]/g, 'x')}`)
const segments = [{ data: url, mode: 'byte' }]
const options = { errorCorrectionLevel: 'M', margin: 4, color: { dark: '#000000ff', light: '#ffffffff' } }
await QRCode.toFile(`${base}.png`, segments, { ...options, scale: 30 })
const svg = (await QRCode.toString(segments, { ...options, type: 'svg' })).replace(
  /^<svg /,
  `<svg width="${+(sizeCm * 10).toFixed(2)}mm" height="${+(sizeCm * 10).toFixed(2)}mm" `,
)
writeFileSync(`${base}.svg`, svg)

console.log(`Dodano link „${label}” w ${file}. Link dla gościa (skopiuj, nie zapisuj w gicie ani w zgłoszeniach):`)
console.log(`  ${url}`)
console.log(`Kod QR: ${base}.png i ${base}.svg`)
next('Link zadziała dopiero po wdrożeniu. Dalej:')
console.log('Sprawdź link po wdrożeniu (np. w oknie prywatnym), zanim go wyślesz.')
