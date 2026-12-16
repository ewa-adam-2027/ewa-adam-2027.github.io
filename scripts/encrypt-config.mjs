// Szyfruje dane zaproszenia (AES-GCM) do public/zaproszenie.enc.
// Na GitHubie publikowany jest tylko szyfrogram; klucz trafia do gościa w kodzie QR (po znaku #).
//
// Źródła (pierwsze dostępne):
//   dane:  zmienna WEDDING_CONFIG (JSON)  albo plik config.json
//   klucz: zmienna WEDDING_KEY            albo plik .wedding-key
//
// Użycie:
//   npm run encrypt               – szyfruje (wywoływane automatycznie przed dev/build)
//   npm run encrypt -- --new-key  – tworzy nowy klucz w .wedding-key (stare kody QR przestaną działać!)
//                                   --long – dawny, dłuższy klucz (32 bajty) zamiast domyślnego 16-bajtowego
//
// Teksty mogą mieć wersję angielską: { "pl": "…", "en": "…" } – patrz README („Wersja angielska”).
//
// Klucz: 16 bajtów (128 bitów, AES-128-GCM, 22 znaki base64url) – krótszy link, więc mniej gęsty kod QR –
// albo 32 bajty (256 bitów, AES-256-GCM, 43 znaki; pierwotny format). Oba są w pełni losowe,
// a szyfrowanie zawsze uwierzytelnione (GCM); strona przyjmuje oba (WebCrypto rozpoznaje długość klucza).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes, webcrypto } from 'node:crypto'

const KEY_FILE = '.wedding-key'
const CONFIG_FILE = 'config.json'
const OUT_FILE = 'public/zaproszenie.enc'
const KEY_LENGTHS = [16, 32] // bajty: AES-128 / AES-256 (AES-192 nie działa w Chrome)

const fail = (msg) => {
  console.error(`✖ ${msg}`)
  process.exit(1)
}

if (process.argv.includes('--new-key')) {
  if (existsSync(KEY_FILE) && !process.argv.includes('--force')) {
    fail(`${KEY_FILE} już istnieje. Nowy klucz unieważni wydrukowane kody QR – dodaj --force, jeśli na pewno.`)
  }
  const length = process.argv.includes('--long') ? 32 : 16
  writeFileSync(KEY_FILE, randomBytes(length).toString('base64url') + '\n', { mode: 0o600 })
  console.log(`Zapisano nowy klucz w ${KEY_FILE}. Ustaw go też na GitHubie: gh secret set WEDDING_KEY < ${KEY_FILE}`)
  process.exit(0)
}

const rawConfig =
  process.env.WEDDING_CONFIG || (existsSync(CONFIG_FILE) ? readFileSync(CONFIG_FILE, 'utf8') : null)
if (!rawConfig) fail(`Brak danych: ustaw WEDDING_CONFIG albo utwórz ${CONFIG_FILE} (wzór: config.example.json).`)

const rawKey = (process.env.WEDDING_KEY || (existsSync(KEY_FILE) ? readFileSync(KEY_FILE, 'utf8') : '')).trim()
if (!rawKey) fail(`Brak klucza: ustaw WEDDING_KEY albo utwórz go: npm run encrypt -- --new-key`)

let config
try {
  config = JSON.parse(rawConfig)
} catch (e) {
  fail(`Dane zaproszenia to niepoprawny JSON: ${e.message}`)
}
for (const field of ['couple', 'wedding', 'venues', 'bus', 'contacts']) {
  if (!(field in config)) fail(`W danych zaproszenia brakuje pola "${field}" (wzór: config.example.json).`)
}
// Teksty w dwóch językach: { "pl": "…", "en": "…" } (albo listy, np. bus.lead). Polski jest obowiązkowy –
// bez angielskiego strona pokazuje polski. Sprawdzamy kształt i liczymy warianty angielskie (bez wypisywania treści).
const LANGS = ['pl', 'en']
const isLocalized = (v) =>
  v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 0 && Object.keys(v).every((k) => LANGS.includes(k))
let english = 0
const checkTexts = (value, path) => {
  if (isLocalized(value)) {
    if (!('pl' in value)) fail(`Pole "${path}" ma wersję angielską bez polskiej – dodaj "pl" (wzór: config.example.json).`)
    if ('en' in value) {
      english++
      if (Array.isArray(value.pl) !== Array.isArray(value.en))
        fail(`Pole "${path}": "pl" i "en" muszą być tego samego rodzaju (tekst albo lista).`)
    }
    for (const lang of Object.keys(value)) checkTexts(value[lang], `${path}.${lang}`)
  } else if (Array.isArray(value)) value.forEach((v, i) => checkTexts(v, `${path}[${i}]`))
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) checkTexts(v, path ? `${path}.${k}` : k)
}
checkTexts(config, '')
const lead = isLocalized(config.bus.lead) ? Object.values(config.bus.lead) : [config.bus.lead]
if (!lead.every(Array.isArray)) fail('Pole "bus.lead" musi być listą (albo { "pl": [...], "en": [...] }; wzór: config.example.json).')

const keyBytes = Buffer.from(rawKey, 'base64url')
if (!/^[A-Za-z0-9_-]+$/.test(rawKey) || !KEY_LENGTHS.includes(keyBytes.length)) {
  fail('Klucz musi mieć 16 albo 32 bajty (base64url). Utwórz nowy: npm run encrypt -- --new-key')
}

const key = await webcrypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt'])
const iv = randomBytes(12)
const plaintext = new TextEncoder().encode(JSON.stringify(config))
const ciphertext = await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext)

writeFileSync(
  OUT_FILE,
  JSON.stringify({ v: 1, iv: iv.toString('base64url'), ct: Buffer.from(ciphertext).toString('base64url') }),
)
console.log(`Zaszyfrowano dane zaproszenia → ${OUT_FILE} (teksty z wersją angielską: ${english}; pozostałe po angielsku = polski)`)
if (!process.env.CI) console.log(`Podgląd lokalny: http://localhost:5173/#k=${rawKey}`)
