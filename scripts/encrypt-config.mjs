// Szyfruje dane zaproszenia (AES-GCM) do public/zaproszenie.enc.
// Na GitHubie publikowany jest tylko szyfrogram; klucz trafia do gościa w kodzie QR (po znaku #).
//
// Źródła (pierwsze dostępne):
//   dane:   zmienna WEDDING_CONFIG (JSON)  albo plik config.json
//   klucze: zmienna WEDDING_KEY            albo plik .wedding-key        – klucz główny (partia 1)
//           zmienna WEDDING_KEYS (JSON)    albo plik .wedding-keys.json  – kolejne partie (opcjonalnie)
//
// Użycie:
//   npm run encrypt                                – szyfruje (wywoływane automatycznie przed dev/build)
//   npm run encrypt -- --new-key --batch <nazwa>   – nowy klucz dla kolejnej partii kodów QR
//                                                    w .wedding-keys.json (istniejące klucze bez zmian)
//   npm run encrypt -- --list                      – lista aktywnych partii (bez kluczy)
//   npm run encrypt -- --revoke <nazwa>            – usuwa partię: po wdrożeniu tylko jej kod QR przestaje działać
//   npm run encrypt -- --new-key                   – tworzy klucz główny w .wedding-key (stare kody QR przestaną działać!)
//   --long – dawny, dłuższy klucz (32 bajty) zamiast domyślnego 16-bajtowego
//
// Teksty mogą mieć wersję angielską: { "pl": "…", "en": "…" } – patrz README („Wersja angielska”).
//
// Klucz: 16 bajtów (128 bitów, AES-128-GCM, 22 znaki base64url) – krótszy link, więc mniej gęsty kod QR –
// albo 32 bajty (256 bitów, AES-256-GCM, 43 znaki; pierwotny format). Oba są w pełni losowe,
// a szyfrowanie zawsze uwierzytelnione (GCM); strona przyjmuje oba (WebCrypto rozpoznaje długość klucza).
//
// Format pliku (v2, szyfrowanie kopertowe): przy każdym budowaniu dane są szyfrowane raz nowym, losowym
// kluczem danych (AES-256-GCM), a ten klucz – osobno każdym aktywnym kluczem partii („przegródki”):
//   { "v": 2, "keys": ["<iv+zaszyfrowany klucz danych>", …], "iv": "…", "ct": "…" }
// Przegródki nie mają nazw, są w losowej kolejności, a ich liczba jest dopełniana losowymi przegródkami
// do wielokrotności 16 – z pliku nie da się odczytać nazw partii ani dokładnej liczby kluczy.
// Usunięta partia nie odszyfruje kolejnego wdrożenia (nowy klucz danych przy każdym budowaniu).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes, randomInt, webcrypto } from 'node:crypto'
import {
  BATCH_NAME,
  MAIN_KEY_FILE as KEY_FILE,
  activeKeys,
  frozenKey,
  mainKey,
  readBatches,
  writeBatches,
} from './keys.mjs'

const CONFIG_FILE = 'config.json'
const OUT_FILE = 'public/zaproszenie.enc'
const SLOT_BLOCK = 16 // liczba przegródek: wielokrotność 16 (ukrywa dokładną liczbę kluczy)
const IV_BYTES = 12

const fail = (msg) => {
  console.error(`✖ ${msg}`)
  process.exit(1)
}
const args = process.argv.slice(2)
const option = (name) => {
  const i = args.indexOf(name)
  if (i < 0) return null
  if (!args[i + 1] || args[i + 1].startsWith('--')) fail(`Podaj nazwę partii po ${name}, np. ${name} partia-2-2027-04`)
  return args[i + 1]
}
const newKey = () => randomBytes(args.includes('--long') ? 32 : 16).toString('base64url')
const loadBatches = () => {
  try {
    return readBatches()
  } catch (e) {
    fail(e.message)
  }
}
const editableBatches = () => {
  const store = loadBatches()
  if (store.fromEnv) fail('Ustawiona jest zmienna WEDDING_KEYS – partie zmienia się w pliku .wedding-keys.json (bez tej zmiennej).')
  return store
}

const batch = option('--batch')
const revoke = option('--revoke')

if (args.includes('--new-key') && batch) {
  if (!BATCH_NAME.test(batch)) fail(`Niepoprawna nazwa partii "${batch}" – małe litery, cyfry i „-”, np. partia-2-2027-04.`)
  const { batches, file } = editableBatches()
  if (batch in batches) fail(`Partia "${batch}" już istnieje – jej klucz zostaje bez zmian (wybierz inną nazwę).`)
  writeBatches({ ...batches, [batch]: newKey() })
  console.log(`Dodano partię "${batch}" z nowym kluczem w ${file} (pozostałe klucze bez zmian). Dalej:`)
  console.log(`  gh secret set WEDDING_KEYS < ${file}`)
  console.log('  gh workflow run deploy.yml --ref develop')
  console.log(`  npm run qr -- https://ewa-adam-2027.github.io/ --batch ${batch}`)
  process.exit(0)
}

if (args.includes('--new-key')) {
  if (existsSync(KEY_FILE) && !args.includes('--force')) {
    fail(
      `${KEY_FILE} już istnieje. Nowy klucz główny unieważni wydrukowane kody QR – dodaj --force, jeśli na pewno. ` +
        'Kod QR dla kolejnej partii: --new-key --batch <nazwa>.',
    )
  }
  writeFileSync(KEY_FILE, newKey() + '\n', { mode: 0o600 })
  console.log(`Zapisano nowy klucz w ${KEY_FILE}. Ustaw go też na GitHubie: gh secret set WEDDING_KEY < ${KEY_FILE}`)
  process.exit(0)
}

if (revoke) {
  const { batches, file } = editableBatches()
  if (!(revoke in batches)) fail(`Nie ma partii "${revoke}" w ${file} (lista: npm run encrypt -- --list).`)
  if (batches[revoke] === frozenKey()) fail(`Partia "${revoke}" ma klucz partii 1 – zamrożony do ślubu, nie można go usunąć.`)
  if (batches[revoke] === mainKey())
    fail(`Partia "${revoke}" ma ten sam klucz co klucz główny – usunięcie jej nic nie zmieni (kod QR nadal by działał).`)
  const { [revoke]: _, ...rest } = batches
  writeBatches(rest)
  console.log(`Usunięto partię "${revoke}" z ${file}. Po wdrożeniu jej kod QR przestanie działać. Dalej:`)
  console.log(`  gh secret set WEDDING_KEYS < ${file}`)
  console.log('  gh workflow run deploy.yml --ref develop')
  process.exit(0)
}

let keys
try {
  keys = activeKeys()
} catch (e) {
  fail(e.message)
}

if (args.includes('--list')) {
  const frozen = frozenKey()
  const { fromEnv, file } = loadBatches()
  console.log(`Aktywne klucze (${keys.length}; partie z ${fromEnv ? 'WEDDING_KEYS' : file}):`)
  for (const { name, key } of keys) {
    const bytes = Buffer.from(key, 'base64url').length
    console.log(`  - ${name} – ${bytes} B${key === frozen ? ', partia 1 (zamrożona do ślubu)' : ''}`)
  }
  if (frozen && !keys.some((k) => k.key === frozen)) console.log('⚠ Brak klucza partii 1 – wydrukowane zaproszenia nie zadziałają!')
  process.exit(0)
}

const rawConfig =
  process.env.WEDDING_CONFIG || (existsSync(CONFIG_FILE) ? readFileSync(CONFIG_FILE, 'utf8') : null)
if (!rawConfig) fail(`Brak danych: ustaw WEDDING_CONFIG albo utwórz ${CONFIG_FILE} (wzór: config.example.json).`)

if (!keys.length) fail(`Brak klucza: ustaw WEDDING_KEY albo utwórz go: npm run encrypt -- --new-key`)
// Kod QR z wydrukowanych zaproszeń (partia 1) musi zawsze otwierać stronę – patrz CLAUDE.md.
const frozen = frozenKey()
if (frozen && !keys.some((k) => k.key === frozen))
  fail('Wśród aktywnych kluczy brak klucza partii 1 (grudzień 2026) – wydrukowane zaproszenia przestałyby działać.')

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

const encrypt = async (keyBytes, iv, data) => {
  const key = await webcrypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt'])
  return Buffer.from(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data))
}

// Nowy klucz danych przy każdym budowaniu – stare szyfrogramy i przegródki nie są używane ponownie.
const dataKey = randomBytes(32)
const iv = randomBytes(IV_BYTES)
const ciphertext = await encrypt(dataKey, iv, new TextEncoder().encode(JSON.stringify(config)))

const slots = []
for (const { key } of keys) {
  const slotIv = randomBytes(IV_BYTES)
  slots.push(Buffer.concat([slotIv, await encrypt(Buffer.from(key, 'base64url'), slotIv, dataKey)]))
}
const slotBytes = slots[0].length // iv + klucz danych + znacznik GCM
const total = Math.ceil(slots.length / SLOT_BLOCK) * SLOT_BLOCK
while (slots.length < total) slots.push(randomBytes(slotBytes)) // nieodróżnialne od prawdziwych
for (let i = slots.length - 1; i > 0; i--) {
  const j = randomInt(i + 1)
  ;[slots[i], slots[j]] = [slots[j], slots[i]]
}

writeFileSync(
  OUT_FILE,
  JSON.stringify({
    v: 2,
    keys: slots.map((slot) => slot.toString('base64url')),
    iv: iv.toString('base64url'),
    ct: ciphertext.toString('base64url'),
  }),
)
console.log(
  `Zaszyfrowano dane zaproszenia → ${OUT_FILE} (aktywne klucze: ${keys.length}; ` +
    `teksty z wersją angielską: ${english}; pozostałe po angielsku = polski)`,
)
// Klucz nie trafia do terminala (logi, zrzuty ekranu, wklejone wyniki) – adres z kluczem tylko na wyraźną prośbę.
if (args.includes('--show-url')) console.log(`Podgląd lokalny: http://localhost:5173/#k=${keys[0].key}`)
else if (!process.env.CI) console.log('Podgląd lokalny: http://localhost:5173/#k=<klucz z .wedding-key> (pełny adres: npm run encrypt -- --show-url)')
