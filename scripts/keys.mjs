// Klucze zaproszenia – wspólne dla encrypt-config.mjs, generate-qr.mjs i testów QA.
//
// Każda partia kodów QR (np. kolejne samodzielnie drukowane zaproszenia) może mieć własny klucz:
//   - klucz główny: zmienna WEDDING_KEY albo plik .wedding-key – to klucz partii 1 (grudzień 2026),
//     zamrożony do ślubu (CLAUDE.md),
//   - kolejne partie: zmienna WEDDING_KEYS albo plik .wedding-keys.json (oba nie trafiają do gita),
//     JSON { "nazwa-partii": "<klucz>", … }. Nazwy partii są tylko lokalnie i w sekrecie –
//     nigdy w publikowanym pliku.
//   - osobiste linki gości (npm run link): zmienna WEDDING_LINKS albo plik .wedding-links.json,
//     JSON { "etykieta": { "key": "<klucz>", "created": "RRRR-MM-DD" }, … }. Etykiety (imiona gości) są tylko
//     lokalnie i w sekrecie – nigdy w publikowanym pliku ani na stronie.
// Zmienna ma pierwszeństwo przed plikiem (jak przy WEDDING_CONFIG). Każdy aktywny klucz otwiera zaproszenie.
// Funkcje rzucają błędy z opisem bez wartości kluczy – klucze nigdy nie są wypisywane.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const MAIN_KEY_FILE = '.wedding-key'
export const KEY_LENGTHS = [16, 32] // bajty: AES-128 / AES-256 (AES-192 nie działa w Chrome)
export const BATCH_NAME = /^[a-z0-9][a-z0-9-]{0,39}$/
export const MAIN_LABEL = 'główny (WEDDING_KEY / .wedding-key)'

// Plik z kluczami kolejnych partii (testy mogą wskazać plik tymczasowy).
export const batchesFile = () => process.env.WEDDING_KEYS_FILE || '.wedding-keys.json'

// Kopia klucza partii 1 (tylko do odczytu, poza repozytorium). Pusta zmienna wyłącza sprawdzanie (testy).
const frozenKeyFile = () =>
  process.env.WEDDING_FROZEN_KEY_FILE ?? join(homedir(), '.local/share/wedding-page/klucze/partia-1-2026-12.key')

// Plik z osobistymi linkami gości (testy mogą wskazać plik tymczasowy).
export const linksFile = () => process.env.WEDDING_LINKS_FILE || '.wedding-links.json'

export const isValidKey = (key) =>
  typeof key === 'string' && /^[A-Za-z0-9_-]+$/.test(key) && KEY_LENGTHS.includes(Buffer.from(key, 'base64url').length)

export const mainKey = () =>
  (process.env.WEDDING_KEY || (existsSync(MAIN_KEY_FILE) ? readFileSync(MAIN_KEY_FILE, 'utf8') : '')).trim()

// Klucz partii 1 z kopii poza repozytorium albo null, gdy jej tu nie ma (np. na GitHubie).
export const frozenKey = () => {
  const file = frozenKeyFile()
  return file && existsSync(file) ? readFileSync(file, 'utf8').trim() : null
}

// { nazwa: klucz } kolejnych partii; `fromEnv` – czy z sekretu WEDDING_KEYS (wtedy narzędzia nie zmieniają pliku).
export function readBatches() {
  const fromEnv = Boolean(process.env.WEDDING_KEYS?.trim())
  const file = batchesFile()
  const raw = fromEnv ? process.env.WEDDING_KEYS : existsSync(file) ? readFileSync(file, 'utf8') : '{}'
  const source = fromEnv ? 'WEDDING_KEYS' : file
  let batches
  try {
    batches = JSON.parse(raw)
  } catch {
    throw new Error(`${source}: niepoprawny JSON (wzór: { "nazwa-partii": "<klucz>" }).`)
  }
  if (!batches || typeof batches !== 'object' || Array.isArray(batches))
    throw new Error(`${source}: oczekiwany obiekt { "nazwa-partii": "<klucz>" }.`)
  for (const [name, key] of Object.entries(batches)) {
    if (!BATCH_NAME.test(name)) throw new Error(`${source}: niepoprawna nazwa partii "${name}" (małe litery, cyfry i „-”).`)
    if (!isValidKey(key)) throw new Error(`${source}: klucz partii "${name}" musi mieć 16 albo 32 bajty (base64url).`)
  }
  return { batches, fromEnv, file }
}

export function writeBatches(batches) {
  writeFileSync(batchesFile(), JSON.stringify(batches, null, 2) + '\n', { mode: 0o600 })
}

// { etykieta: { key, created } } osobistych linków; `fromEnv` – czy z sekretu WEDDING_LINKS.
export function readLinks() {
  const fromEnv = Boolean(process.env.WEDDING_LINKS?.trim())
  const file = linksFile()
  const raw = fromEnv ? process.env.WEDDING_LINKS : existsSync(file) ? readFileSync(file, 'utf8') : '{}'
  const source = fromEnv ? 'WEDDING_LINKS' : file
  let links
  try {
    links = JSON.parse(raw)
  } catch {
    throw new Error(`${source}: niepoprawny JSON (wzór: { "etykieta": { "key": "<klucz>", "created": "RRRR-MM-DD" } }).`)
  }
  if (!links || typeof links !== 'object' || Array.isArray(links))
    throw new Error(`${source}: oczekiwany obiekt { "etykieta": { "key": "<klucz>", "created": "RRRR-MM-DD" } }.`)
  for (const [label, link] of Object.entries(links)) {
    if (!isValidKey(link?.key)) throw new Error(`${source}: klucz linku nr ${Object.keys(links).indexOf(label) + 1} musi mieć 16 albo 32 bajty (base64url).`)
  }
  return { links, fromEnv, file }
}

export function writeLinks(links) {
  writeFileSync(linksFile(), JSON.stringify(links, null, 2) + '\n', { mode: 0o600 })
}

// Wszystkie aktywne klucze: [{ name, key }], najpierw główny, bez powtórzeń (ta sama wartość pod dwiema nazwami
// liczy się raz).
export function activeKeys() {
  const list = []
  const main = mainKey()
  if (main) {
    if (!isValidKey(main)) throw new Error('Klucz główny musi mieć 16 albo 32 bajty (base64url).')
    list.push({ name: MAIN_LABEL, key: main })
  }
  for (const [name, key] of Object.entries(readBatches().batches)) {
    if (!list.some((k) => k.key === key)) list.push({ name, key })
  }
  // Osobiste linki: nazwa w wynikach jest ogólna (etykiety gości zostają w pliku lokalnym).
  let n = 0
  for (const { key } of Object.values(readLinks().links)) {
    n++
    if (!list.some((k) => k.key === key)) list.push({ name: `osobisty link nr ${n}`, key })
  }
  return list
}
