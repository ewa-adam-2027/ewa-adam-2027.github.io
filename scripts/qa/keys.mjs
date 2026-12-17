// Testy kluczy zaproszenia (partie kodów QR, scripts/keys.mjs) w prawdziwych przeglądarkach i w pliku.
//   1. Partia 1 (grudzień 2026): klucz z wydrukowanych zaproszeń – prawdziwa wartość z kopii
//      ~/.local/share/wedding-page/klucze/partia-1-2026-12.key (albo .wedding-key), nigdy nie wypisywana –
//      otwiera zbudowaną stronę; tak samo każdy aktywny klucz kolejnych partii.
//   2. Narzędzia na tymczasowych kluczach (plik partii w katalogu tymczasowym): nowa partia bez zmiany
//      pozostałych, powtórzona/zła nazwa, lista bez kluczy, kod QR dla partii, usunięcie partii,
//      ochrona klucza partii 1 (zamrożony) przed usunięciem i przed budowaniem bez niego.
//   3. Plik zaproszenie.enc: bez nazw partii, liczba przegródek dopełniona do wielokrotności 16,
//      nowy klucz danych i szyfrogram przy każdym budowaniu.
//   5. Osobiste linki gości (scripts/link.mjs): nowy link, QR, lista bez kluczy, unieważnienie jednego linku,
//      etykiety poza plikiem i stroną, linki w przeglądarkach (odświeżenie, #miejsca).
//   4. Kilka kluczy i usunięta partia w przeglądarkach: każdy aktywny klucz otwiera zaproszenie (także po
//      odświeżeniu), po usunięciu partii jej klucz (z adresu i zapamiętany) daje komunikat o nieaktualnym
//      linku i jest zapominany, a pozostałe klucze – w tym partii 1 – nadal działają.
// Na końcu przywraca zaproszenie.enc zaszyfrowane prawdziwymi kluczami.
//
// Użycie: node scripts/qa/keys.mjs [--no-build]
// Kod wyjścia 0 = wszystko OK. Klucze nigdy nie są wypisywane.
import { execFileSync, execSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { randomBytes, webcrypto } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import QRCode from 'qrcode'
import { preview } from 'vite'
import { activeKeys, frozenKey, mainKey } from '../keys.mjs'
import { newContext, profiles } from './profiles.mjs'
import { texts } from '../../src/texts.js'

const args = process.argv.slice(2)
const SITE = 'https://ewa-adam-2027.github.io/'
const tmp = mkdtempSync(join(tmpdir(), 'qa-keys-'))
const PROFILES = ['desktop-chrome', 'android-pixel7', 'android-firefox', 'iphone15-webkit']

const results = []
const check = (group, name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? '✔' : '✖'} [${group}] ${name}${detail ? ` – ${detail}` : ''}`)
}

// Klucze dla testów (env bez prawdziwego WEDDING_KEYS, żeby plik tymczasowy był używany).
const realEnv = { ...process.env, CI: '1' }
const batch1 = frozenKey() ?? mainKey()
if (!batch1) throw new Error('Brak klucza partii 1 (kopia poza repozytorium albo .wedding-key).')
const realKeys = activeKeys()

// Uruchamia narzędzie (encrypt / qr); zwraca { ok, output } – output sprawdzany pod kątem kluczy.
const tool = (script, toolArgs, env) => {
  try {
    return { ok: true, output: execFileSync(process.execPath, [script, ...toolArgs], { env, encoding: 'utf8', stdio: 'pipe' }) }
  } catch (e) {
    return { ok: false, output: `${e.stdout ?? ''}${e.stderr ?? ''}` }
  }
}
const encrypt = (toolArgs, env) => tool('scripts/encrypt-config.mjs', toolArgs, env)
const noKeyIn = (output, keys) => !keys.some((key) => output.includes(key))

// Odszyfrowanie pliku jak w src/invitation.js (format v2) – do sprawdzeń bez przeglądarki.
const b64 = (s) => Buffer.from(s, 'base64url')
const aes = async (keyBytes, iv, data) => {
  const key = await webcrypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt'])
  return Buffer.from(await webcrypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data))
}
const opens = async (keyText, payload) => {
  for (const slot of payload.keys) {
    const bytes = b64(slot)
    try {
      const dataKey = await aes(b64(keyText), bytes.subarray(0, 12), bytes.subarray(12))
      await aes(dataKey, b64(payload.iv), b64(payload.ct))
      return true
    } catch {}
  }
  return false
}
const readEnc = () => JSON.parse(readFileSync('public/zaproszenie.enc', 'utf8'))
const publish = () => copyFileSync('public/zaproszenie.enc', 'dist/zaproszenie.enc') // jak przy wdrożeniu

// --- 1. Partia 1 i prawdziwe klucze ---------------------------------------------------------------
if (!args.includes('--no-build')) execSync('npm run -s build', { stdio: ['ignore', 'ignore', 'inherit'], env: realEnv })
const server = await preview({ preview: { port: 0, strictPort: false, host: '127.0.0.1' }, logLevel: 'silent' })
const base = server.resolvedUrls.local[0]
const t = texts.pl

const unlocked = (page) => page.locator('#potwierdzenie').waitFor({ timeout: 10000 }).then(() => true, () => false)
const badKey = (page) => page.getByText(t.locked['bad-key']).waitFor({ timeout: 10000 }).then(() => true, () => false)
const storedKey = (page) =>
  page.evaluate(() => [localStorage.getItem('zaproszenie-klucz'), sessionStorage.getItem('zaproszenie-klucz')])

const browsers = []
for (const profile of profiles.filter((p) => PROFILES.includes(p.name))) {
  try {
    browsers.push({ profile, browser: await profile.type.launch() })
  } catch (e) {
    console.log(`⚠ [${profile.name}] pominięto – przeglądarka nie startuje: ${e.message.split('\n')[0]}`)
  }
}
// Otwiera link z kodu QR w nowym kontekście; zwraca { context, page, ok } (kontekst do dalszych kroków).
const openWithKey = async ({ profile, browser }, key) => {
  const context = await newContext(browser, profile)
  const page = await context.newPage()
  await page.goto(`${base}#k=${key}`)
  return { context, page, ok: await unlocked(page) }
}

try {
  check('partia 1', 'klucz partii 1 jest wśród aktywnych kluczy', realKeys.some((k) => k.key === batch1))
  check('partia 1', 'plik otwiera się kluczem partii 1', await opens(batch1, readEnc()))
  for (const b of browsers) {
    const { context, page, ok } = await openWithKey(b, batch1)
    check(b.profile.name, 'partia 1: zaproszenie odblokowane', ok)
    await page.reload()
    check(b.profile.name, 'partia 1: po odświeżeniu nadal odblokowane', await unlocked(page))
    for (const { name, key } of realKeys.filter((k) => k.key !== batch1)) {
      const other = await openWithKey(b, key)
      check(b.profile.name, `partia „${name}”: zaproszenie odblokowane`, other.ok)
      await other.context.close()
    }
    await context.close()
  }

  // --- 2. Narzędzia na tymczasowych kluczach ------------------------------------------------------
  const store = join(tmp, 'partie.json')
  const frozenFile = join(tmp, 'partia-1.key')
  const tmpFrozen = randomBytes(16).toString('base64url') // „partia 1” w testach narzędzi
  writeFileSync(frozenFile, tmpFrozen + '\n')
  const env = { ...realEnv, WEDDING_KEY: tmpFrozen, WEDDING_KEYS_FILE: store, WEDDING_FROZEN_KEY_FILE: frozenFile }
  delete env.WEDDING_KEYS
  const storeKeys = () => JSON.parse(readFileSync(store, 'utf8'))

  let r = encrypt(['--new-key', '--batch', 'partia-a'], env)
  check('narzędzia', 'nowa partia A', r.ok && existsSync(store) && Object.keys(storeKeys()).join() === 'partia-a')
  check('narzędzia', 'plik partii tylko dla właściciela (600)', (statSync(store).mode & 0o777) === 0o600)
  const keyA = storeKeys()['partia-a']
  r = encrypt(['--new-key', '--batch', 'partia-b'], env)
  check('narzędzia', 'nowa partia B, klucz A bez zmian', r.ok && storeKeys()['partia-a'] === keyA && 'partia-b' in storeKeys())
  const keyB = storeKeys()['partia-b']
  check('narzędzia', 'wynik nie zawiera kluczy', noKeyIn(r.output, [keyA, keyB, tmpFrozen]))
  r = encrypt(['--new-key', '--batch', 'partia-a'], env)
  check('narzędzia', 'powtórzona nazwa partii odrzucona, klucz bez zmian', !r.ok && storeKeys()['partia-a'] === keyA)
  r = encrypt(['--new-key', '--batch', 'Partia A'], env)
  check('narzędzia', 'niepoprawna nazwa partii odrzucona', !r.ok)
  r = encrypt(['--new-key', '--batch', 'partia-c'], { ...env, WEDDING_KEYS: '{}' })
  check('narzędzia', 'przy ustawionym WEDDING_KEYS plik nie jest zmieniany', !r.ok && !('partia-c' in storeKeys()))
  r = encrypt(['--list'], env)
  check(
    'narzędzia',
    'lista: nazwy partii i oznaczona partia 1, bez kluczy',
    r.ok && r.output.includes('partia-a') && r.output.includes('partia-b') && r.output.includes('zamrożona') && noKeyIn(r.output, [keyA, keyB, tmpFrozen]),
  )

  const qrDir = join(tmp, 'qr')
  r = tool('scripts/generate-qr.mjs', [SITE, '--batch', 'partia-b', '--out', qrDir], env)
  const options = { errorCorrectionLevel: 'M', margin: 4, color: { dark: '#000000ff', light: '#ffffffff' }, type: 'svg' }
  const expected = await QRCode.toString([{ data: `${SITE}#k=${keyB}`, mode: 'byte' }], options)
  const svg = r.ok ? readFileSync(join(qrDir, 'qr-zaproszenie.svg'), 'utf8') : ''
  check('narzędzia', 'kod QR partii B zawiera link z kluczem B (bez wypisania klucza)', r.ok && svg.endsWith(expected.replace(/^<svg /, '')) && noKeyIn(r.output, [keyB]))
  r = tool('scripts/generate-qr.mjs', [SITE, '--batch', 'nie-ma-takiej', '--out', qrDir], env)
  check('narzędzia', 'kod QR dla nieistniejącej partii odrzucony', !r.ok)

  // Ochrona partii 1: nie da się jej usunąć ani zbudować strony bez niej.
  writeFileSync(store, JSON.stringify({ ...storeKeys(), 'kopia-partii-1': tmpFrozen }))
  r = encrypt(['--revoke', 'kopia-partii-1'], env)
  check('narzędzia', 'usunięcie partii z kluczem partii 1 odrzucone', !r.ok && 'kopia-partii-1' in storeKeys())
  r = encrypt([], { ...env, WEDDING_KEY: randomBytes(16).toString('base64url'), WEDDING_KEYS: JSON.stringify({ 'partia-a': keyA }) })
  check('narzędzia', 'budowanie bez klucza partii 1 odrzucone', !r.ok && /partii 1/.test(r.output))
  writeFileSync(store, JSON.stringify({ 'partia-a': keyA, 'partia-b': keyB }))

  // --- 3. Plik zaproszenie.enc ---------------------------------------------------------------------
  // Strona testowa: partia 1 = prawdziwy klucz (jak po wdrożeniu), A i B – tymczasowe.
  const siteEnv = { ...env, WEDDING_KEY: batch1 }
  delete siteEnv.WEDDING_FROZEN_KEY_FILE // prawdziwa ochrona partii 1
  r = encrypt([], siteEnv)
  check('plik', 'szyfrowanie trzema kluczami', r.ok && noKeyIn(r.output, [batch1, keyA, keyB]), r.ok ? '' : r.output.trim())
  const encText = readFileSync('public/zaproszenie.enc', 'utf8')
  const first = JSON.parse(encText)
  check('plik', 'format v2, bez nazw partii', first.v === 2 && !/partia-[ab]/.test(encText) && Object.keys(first).sort().join() === 'ct,iv,keys,v')
  check('plik', '16 przegródek tej samej długości (dokładna liczba kluczy ukryta)', first.keys.length === 16 && new Set(first.keys.map((k) => k.length)).size === 1)
  for (const [name, key] of [['partia 1', batch1], ['A', keyA], ['B', keyB]]) check('plik', `klucz ${name} otwiera plik`, await opens(key, first))
  check('plik', 'losowy klucz nie otwiera pliku', !(await opens(randomBytes(16).toString('base64url'), first)))
  const many = Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`p-${i}`, randomBytes(16).toString('base64url')]))
  r = encrypt([], { ...siteEnv, WEDDING_KEYS: JSON.stringify(many) })
  check('plik', '17 kluczy → 32 przegródki', r.ok && readEnc().keys.length === 32)

  // --- 4. Kilka kluczy i usunięcie partii w przeglądarkach -----------------------------------------
  r = encrypt([], siteEnv)
  const before = readEnc()
  publish()
  const stored = []
  for (const b of browsers) {
    for (const [name, key] of [['A', keyA], ['B', keyB]]) {
      const s = await openWithKey(b, key)
      check(b.profile.name, `partia ${name}: zaproszenie odblokowane`, s.ok)
      await s.page.reload()
      check(b.profile.name, `partia ${name}: po odświeżeniu nadal odblokowane`, await unlocked(s.page))
      if (name === 'B') stored.push({ b, ...s })
      else await s.context.close()
    }
  }

  r = encrypt(['--revoke', 'partia-b'], env)
  check('usunięcie', 'partia B usunięta, A zostaje', r.ok && Object.keys(storeKeys()).join() === 'partia-a' && storeKeys()['partia-a'] === keyA)
  r = encrypt([], siteEnv)
  const after = readEnc()
  publish()
  check('usunięcie', 'nowy szyfrogram i przegródki przy każdym budowaniu', after.iv !== before.iv && after.ct !== before.ct && !after.keys.some((k) => before.keys.includes(k)))
  check('usunięcie', 'klucz B nie otwiera nowego pliku', !(await opens(keyB, after)))
  check('usunięcie', 'partia 1 i A nadal otwierają plik', (await opens(batch1, after)) && (await opens(keyA, after)))

  for (const { b, context, page } of stored) {
    // Gość z zapamiętanym kluczem B wraca na stronę (bez klucza w adresie).
    await page.goto(base)
    check(b.profile.name, 'usunięta partia B (zapamiętana): komunikat o nieaktualnym linku', await badKey(page))
    check(b.profile.name, 'usunięta partia B: klucz zapomniany', (await storedKey(page)).every((v) => v === null))
    await context.close()
    const fresh = await openWithKey(b, keyB)
    check(b.profile.name, 'usunięta partia B (z kodu QR): komunikat o nieaktualnym linku', !fresh.ok && (await badKey(fresh.page)))
    await fresh.context.close()
    for (const [name, key] of [['partia 1', batch1], ['A', keyA]]) {
      const s = await openWithKey(b, key)
      check(b.profile.name, `po usunięciu B: ${name} nadal otwiera zaproszenie`, s.ok)
      await s.context.close()
    }
  }

  // --- 5. Osobiste linki gości (npm run link) ------------------------------------------------------
  const linkStore = join(tmp, 'linki.json')
  const linkOut = join(tmp, 'linki')
  const linkEnv = { ...env, WEDDING_LINKS_FILE: linkStore, WEDDING_KEYS_FILE: join(tmp, 'brak-partii.json') }
  delete linkEnv.WEDDING_LINKS
  const link = (toolArgs, e = linkEnv) => tool('scripts/link.mjs', [...toolArgs, '--out', linkOut], e)
  const labelA = 'Rodzina Testowa Aaa'
  const labelB = 'Bartosz Testowy Bbb'
  const links = () => JSON.parse(readFileSync(linkStore, 'utf8'))
  r = link([labelA])
  const keyLA = existsSync(linkStore) ? links()[labelA]?.key : null
  check('linki', 'nowy link: klucz 16 B, data, plik tylko dla właściciela (600)', r.ok && /^[\w-]{22}$/.test(keyLA ?? '') && /^\d{4}-\d{2}-\d{2}$/.test(links()[labelA].created) && (statSync(linkStore).mode & 0o777) === 0o600)
  check('linki', 'wypisany link ma format …/#k=<klucz> i jest jedyną wzmianką o kluczu', r.output.includes(`${SITE}#k=${keyLA}`) && r.output.split(keyLA).length === 2)
  const pngs = r.ok ? execSync(`ls ${linkOut}`, { encoding: 'utf8' }).split('\n').filter(Boolean) : []
  const svgFile = pngs.find((f) => f.endsWith('.svg'))
  const expectedLink = await QRCode.toString([{ data: `${SITE}#k=${keyLA}`, mode: 'byte' }], options)
  check('linki', 'zapisano PNG i SVG, kod QR zawiera link', pngs.some((f) => f.endsWith('.png')) && Boolean(svgFile) && readFileSync(join(linkOut, svgFile), 'utf8').endsWith(expectedLink.replace(/^<svg /, '')))
  r = link([labelB])
  const keyLB = links()[labelB]?.key
  check('linki', 'drugi link, pierwszy bez zmian', r.ok && Boolean(keyLB) && keyLB !== keyLA && links()[labelA].key === keyLA)
  r = link([labelA])
  check('linki', 'powtórzona etykieta odrzucona, klucz bez zmian', !r.ok && links()[labelA].key === keyLA && noKeyIn(r.output, [keyLA]))
  r = link([], linkEnv)
  check('linki', 'brak etykiety odrzucony', !r.ok)
  r = link([labelA], { ...linkEnv, WEDDING_LINKS: '{}' })
  check('linki', 'przy ustawionym WEDDING_LINKS plik nie jest zmieniany', !r.ok)
  r = link(['--list'])
  check('linki', 'lista: etykiety i daty, bez kluczy', r.ok && r.output.includes(labelA) && r.output.includes(labelB) && /\d{4}-\d{2}-\d{2}/.test(r.output) && noKeyIn(r.output, [keyLA, keyLB]))
  r = link(['--revoke', 'Nie ma takiego'])
  check('linki', 'usunięcie nieistniejącego linku odrzucone', !r.ok)
  writeFileSync(linkStore, JSON.stringify({ ...links(), kopia: { key: tmpFrozen, created: '2026-12-17' } }))
  r = link(['--revoke', 'kopia'])
  check('linki', 'usunięcie linku z kluczem partii 1 odrzucone', !r.ok && 'kopia' in links())
  writeFileSync(linkStore, JSON.stringify({ [labelA]: { key: keyLA, created: '2026-12-17' }, [labelB]: { key: keyLB, created: '2026-12-17' } }))

  // Strona: partia 1 (prawdziwy klucz) + A + dwa linki osobiste; zmiana wersji publikowanej.
  const linksSiteEnv = { ...siteEnv, WEDDING_LINKS_FILE: linkStore, WEDDING_KEYS_FILE: join(tmp, 'brak-partii.json') }
  r = encrypt([], linksSiteEnv)
  const withLinks = readEnc()
  publish()
  const withLinksText = readFileSync('public/zaproszenie.enc', 'utf8')
  check('linki', 'plik zaszyfrowany z linkami: klucze otwierają, w pliku brak etykiet', r.ok && (await opens(keyLA, withLinks)) && (await opens(keyLB, withLinks)) && (await opens(batch1, withLinks)) && !/Testow|Aaa|Bbb/.test(withLinksText))
  check('linki', 'wynik szyfrowania i listy nie zawiera kluczy ani etykiet', noKeyIn(r.output, [keyLA, keyLB, batch1]) && !r.output.includes(labelA))
  r = encrypt(['--list'], linksSiteEnv)
  check('linki', 'encrypt --list: bez etykiet i kluczy gości', r.ok && !r.output.includes(labelA) && noKeyIn(r.output, [keyLA, keyLB]))
  const personal = []
  for (const b of browsers) {
    for (const [name, key] of [['A', keyLA], ['B', keyLB]]) {
      const s = await openWithKey(b, key)
      check(b.profile.name, `osobisty link ${name}: zaproszenie odblokowane`, s.ok)
      await s.page.reload()
      check(b.profile.name, `osobisty link ${name}: po odświeżeniu nadal odblokowane`, await unlocked(s.page))
      await s.page.goto(`${base}#miejsca`)
      check(b.profile.name, `osobisty link ${name}: po kotwicy #miejsca nadal odblokowane`, await unlocked(s.page))
      check(b.profile.name, `osobisty link ${name}: bez etykiety gościa na stronie`, !(await s.page.content()).includes('Testow'))
      if (name === 'A') personal.push({ b, ...s })
      else await s.context.close()
    }
    const s1 = await openWithKey(b, batch1)
    check(b.profile.name, 'z linkami w pliku: partia 1 nadal otwiera zaproszenie', s1.ok)
    await s1.context.close()
  }

  // Unieważnienie jednego linku: kod QR (partia 1) i drugi link działają dalej.
  r = link(['--revoke', labelA])
  check('linki', 'link A usunięty, B zostaje', r.ok && !(labelA in links()) && links()[labelB].key === keyLB && noKeyIn(r.output, [keyLA, keyLB]))
  r = encrypt([], linksSiteEnv)
  const afterLinks = readEnc()
  publish()
  check('linki', 'klucz A nie otwiera nowego pliku, B i partia 1 tak', !(await opens(keyLA, afterLinks)) && (await opens(keyLB, afterLinks)) && (await opens(batch1, afterLinks)))
  for (const { b, context, page } of personal) {
    await page.goto(base)
    check(b.profile.name, 'unieważniony link A (zapamiętany): komunikat o nieaktualnym linku', await badKey(page))
    check(b.profile.name, 'unieważniony link A: klucz zapomniany', (await storedKey(page)).every((v) => v === null))
    await context.close()
    const fresh = await openWithKey(b, keyLA)
    check(b.profile.name, 'unieważniony link A (z adresu): komunikat o nieaktualnym linku', !fresh.ok && (await badKey(fresh.page)))
    await fresh.context.close()
    for (const [name, key] of [['B', keyLB], ['partia 1', batch1]]) {
      const s = await openWithKey(b, key)
      check(b.profile.name, `po unieważnieniu A: ${name} nadal otwiera zaproszenie`, s.ok)
      await s.context.close()
    }
  }
} catch (e) {
  check('test', 'przebieg testu', false, e.message.split('\n')[0])
} finally {
  for (const { browser } of browsers) await browser.close()
  await server.close()
  // Przywrócenie pliku zaszyfrowanego prawdziwymi kluczami.
  const r = encrypt([], realEnv)
  if (r.ok && existsSync('dist')) publish()
  check('koniec', 'przywrócono zaproszenie.enc z prawdziwymi kluczami', r.ok && (await opens(batch1, readEnc())))
}

const failed = results.filter((ok) => !ok).length
console.log(`\n${failed ? `NIEZALICZONE: ${failed} błędów` : 'ZALICZONE'} (${results.length} sprawdzeń; profile: ${browsers.map((b) => b.profile.name).join(', ')}).`)
process.exit(failed ? 1 : 0)
