// Szyfruje zdjęcie pary (AES-256-GCM) do public/photos/para-<skrót>.enc – repozytorium jest publiczne,
// więc trafia do niego tylko szyfrogram. Losowy klucz zdjęcia zapisywany jest w config.json
// (couple.encryptedPhoto), czyli dociera do gościa wewnątrz zaszyfrowanych danych zaproszenia:
// zdjęcie otwiera każdy działający kod QR i osobisty link, bez dodatkowych sekretów.
//
// Użycie: npm run photo -- <plik.jpg>      (JPEG, najlepiej 4:5, ok. 1200×1500)
// Każde uruchomienie tworzy nowy klucz i nową nazwę pliku; poprzedni szyfrogram jest usuwany.
// Format pliku: 12 bajtów IV + szyfrogram ze znacznikiem GCM.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createHash, randomBytes, webcrypto } from 'node:crypto'

const CONFIG_FILE = 'config.json'
const DIR = 'public/photos'
const NAME = /^\.\/photos\/para-[0-9a-f]{12}\.enc$/

const fail = (msg) => {
  console.error(`✖ ${msg}`)
  process.exit(1)
}

const source = process.argv[2]
if (!source || !existsSync(source)) fail('Podaj plik ze zdjęciem: npm run photo -- <plik.jpg>')
if (!existsSync(CONFIG_FILE)) fail(`Brak ${CONFIG_FILE} (wzór: config.example.json).`)
const photo = readFileSync(source)
if (photo[0] !== 0xff || photo[1] !== 0xd8) fail('To nie jest plik JPEG (np. HEIC z iPhone’a trzeba najpierw zapisać jako JPEG).')
if (photo.length > 1_000_000) fail('Zdjęcie ma ponad 1 MB – zmniejsz je (np. do 1200×1500), żeby szybko wczytało się w telefonie.')
if (photo.includes('Exif\0\0')) fail('Zdjęcie ma metadane EXIF (np. miejsce wykonania) – zapisz je bez metadanych.')

const config = JSON.parse(readFileSync(CONFIG_FILE, 'utf8'))
const keyBytes = randomBytes(32)
const iv = randomBytes(12)
const key = await webcrypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt'])
const file = Buffer.concat([iv, Buffer.from(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, photo))])
const name = `para-${createHash('sha256').update(file).digest('hex').slice(0, 12)}.enc`

mkdirSync(DIR, { recursive: true })
writeFileSync(`${DIR}/${name}`, file)
const previous = config.couple.encryptedPhoto?.file
config.couple.encryptedPhoto = { file: `./photos/${name}`, key: keyBytes.toString('base64url') }
writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2) + '\n')
if (NAME.test(previous ?? '')) rmSync(`public/${previous.slice(2)}`, { force: true })

console.log(`Zaszyfrowano zdjęcie → ${DIR}/${name} (${Math.round(file.length / 1024)} KB), klucz zapisany w ${CONFIG_FILE}. Dalej:`)
console.log(`  gh secret set WEDDING_CONFIG < ${CONFIG_FILE}`)
console.log(`  dodaj ${DIR}/${name} do gita i otwórz PR (wdrożenie po scaleniu)`)
