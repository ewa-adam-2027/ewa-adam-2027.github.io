// Zbiera „wrażliwe” wartości z config.json: wszystkie teksty, których NIE MA w config.example.json
// (imiona, daty, adresy, współrzędne, przystanki, telefony, e-maile...). Używane przez testy QA,
// żeby sprawdzić, czy prawdziwe dane nie trafiły do publikowanych plików ani do repozytorium.
import { existsSync, readFileSync } from 'node:fs'

const strings = (value, out = []) => {
  if (typeof value === 'string') out.push(value)
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out))
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => strings(v, out))
  return out
}

// Dłuższe teksty dzielimy też na fragmenty (pojedyncze nazwy własne, daty, numery),
// żeby wykryć wyciek nawet przepisanego zdania.
const fragments = (text) =>
  text.match(/[\p{Lu}][\p{L}-]{2,}(?:\s+[\p{Lu}][\p{L}-]{2,})*|\d{2}\.\d{2}\.\d{4}|\+?\d[\d ]{6,}\d|\d{2}\.\d{4,}|\S+@\S+/gu) ?? []

// Pola z nazwami własnymi i danymi kontaktowymi – dzielone na fragmenty (każda nazwa osobno).
// Pozostałe teksty (opisy, notatki) sprawdzane są tylko w całości, bo zawierają zwykłe słowa.
const identifying = (c) => [
  ...strings(c.couple),
  ...strings(c.wedding),
  ...(c.venues ?? []).flatMap((v) => [v.name, v.address, v.coords]),
  ...(c.bus?.outbound ?? []).concat(c.bus?.return ?? []).map((s) => s.place),
  ...strings(c.contacts),
].filter((s) => typeof s === 'string')

const ALLOWED = new Set(['Panna Młoda', 'Pan Młody', 'Kościół', 'Kościoła', 'Ślub', 'Wesele', 'Dwór', 'przystanek', 'wyjazd', 'powrót'])

export function sensitiveStrings() {
  if (!existsSync('config.json')) throw new Error('Brak config.json – testy QA potrzebują prawdziwych danych.')
  const config = JSON.parse(readFileSync('config.json', 'utf8'))
  const example = JSON.parse(readFileSync('config.example.json', 'utf8'))
  const exampleStrings = new Set([...strings(example), ...strings(example).flatMap(fragments)])
  const found = new Set()
  const add = (s) => {
    const t = s.trim()
    if (t.length >= 3 && !ALLOWED.has(t) && !exampleStrings.has(t)) found.add(t)
  }
  for (const text of identifying(config)) [text, ...fragments(text)].forEach(add)
  for (const text of strings(config)) add(text)
  return [...found].sort((a, b) => b.length - a.length)
}

export const readKey = () => {
  const key = (process.env.WEDDING_KEY || (existsSync('.wedding-key') ? readFileSync('.wedding-key', 'utf8') : '')).trim()
  if (!key) throw new Error('Brak klucza (.wedding-key) – testy QA go potrzebują.')
  return key
}
