// Sprawdza, czy prawdziwe dane zaproszenia (z config.json) albo któryś z kluczy nie wyciekły do:
//   - zbudowanej strony (dist/, bez zaszyfrowanego zaproszenie.enc),
//   - plików śledzonych przez git (wszystko, co trafi na publiczny GitHub),
//   - opcjonalnie dodatkowych plików/tekstów podanych jako argumenty (np. opis PR).
// Użycie: node scripts/qa/leak-check.mjs [plik ...]
// Nigdy nie wypisuje samych kluczy.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { readAllKeys, sensitiveStrings } from './sensitive.mjs'

const files = []
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p)
    else if (name !== 'zaproszenie.enc') files.push(p)
  }
}
if (existsSync('dist')) walk('dist')
else console.warn('⚠ Brak dist/ – uruchom najpierw npm run build (sprawdzam tylko pliki w gicie).')

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean)
files.push(...tracked.filter((f) => existsSync(f) && !f.startsWith('config.example')))
files.push(...process.argv.slice(2))

const needles = sensitiveStrings()
const keys = readAllKeys() // klucz główny, kolejne partie i kopia klucza partii 1
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const patterns = needles.map((n) => [n, new RegExp(`(?<![\\p{L}\\d])${escape(n)}(?![\\p{L}\\d])`, 'u')])

let problems = 0
for (const file of files) {
  // Zdjęcia: w gicie tylko zaszyfrowane (losowe bajty – nie szukamy w nich nazw, mogłyby trafić się przypadkiem).
  if (/(^|\/)photos\/[^/]+\.enc$/.test(file)) {
    const head = readFileSync(file).subarray(0, 12)
    if (head.includes(Buffer.from([0xff, 0xd8, 0xff])) || /ftyp|PNG|WEBP/.test(head.toString('latin1'))) {
      console.log(`✖ ${file}: zdjęcie NIE jest zaszyfrowane`)
      problems++
    }
    continue
  }
  if (tracked.includes(file) && /\.(jpe?g|png|webp|avif|hei[cf])$/i.test(file)) {
    console.log(`✖ ${file}: niezaszyfrowane zdjęcie w repozytorium (npm run photo)`)
    problems++
  }
  const text = readFileSync(file, 'utf8')
  if (keys.some((key) => text.includes(key))) {
    console.log(`✖ ${file}: zawiera KLUCZ zaproszenia`)
    problems++
  }
  for (const [needle, re] of patterns) {
    if (re.test(text)) {
      console.log(`✖ ${file}: zawiera prawdziwe dane: "${needle}"`)
      problems++
    }
  }
}
console.log(problems ? `\nWYCIEK: ${problems} problem(ów).` : `✔ Brak wycieków (${files.length} plików, ${needles.length} wartości).`)
process.exit(problems ? 1 : 0)
