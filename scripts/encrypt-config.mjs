// Szyfruje dane zaproszenia (AES-256-GCM) do public/zaproszenie.enc.
// Na GitHubie publikowany jest tylko szyfrogram; klucz trafia do gościa w kodzie QR (po znaku #).
//
// Źródła (pierwsze dostępne):
//   dane:  zmienna WEDDING_CONFIG (JSON)  albo plik config.json
//   klucz: zmienna WEDDING_KEY            albo plik .wedding-key
//
// Użycie:
//   npm run encrypt               – szyfruje (wywoływane automatycznie przed dev/build)
//   npm run encrypt -- --new-key  – tworzy nowy klucz w .wedding-key (stare kody QR przestaną działać!)
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes, webcrypto } from 'node:crypto'

const KEY_FILE = '.wedding-key'
const CONFIG_FILE = 'config.json'
const OUT_FILE = 'public/zaproszenie.enc'

const fail = (msg) => {
  console.error(`✖ ${msg}`)
  process.exit(1)
}

if (process.argv.includes('--new-key')) {
  if (existsSync(KEY_FILE) && !process.argv.includes('--force')) {
    fail(`${KEY_FILE} już istnieje. Nowy klucz unieważni wydrukowane kody QR – dodaj --force, jeśli na pewno.`)
  }
  writeFileSync(KEY_FILE, randomBytes(32).toString('base64url') + '\n', { mode: 0o600 })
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
if (!Array.isArray(config.bus.lead)) fail('Pole "bus.lead" musi być listą (wzór: config.example.json).')

const keyBytes = Buffer.from(rawKey, 'base64url')
if (keyBytes.length !== 32) fail('Klucz musi mieć 32 bajty (base64url). Utwórz nowy: npm run encrypt -- --new-key')

const key = await webcrypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt'])
const iv = randomBytes(12)
const plaintext = new TextEncoder().encode(JSON.stringify(config))
const ciphertext = await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext)

writeFileSync(
  OUT_FILE,
  JSON.stringify({ v: 1, iv: iv.toString('base64url'), ct: Buffer.from(ciphertext).toString('base64url') }),
)
console.log(`Zaszyfrowano dane zaproszenia → ${OUT_FILE}`)
if (!process.env.CI) console.log(`Podgląd lokalny: http://localhost:5173/#k=${rawKey}`)
