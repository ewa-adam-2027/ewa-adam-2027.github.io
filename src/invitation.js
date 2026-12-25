import { createContext, useContext, useMemo } from 'react'
import { localize, useLanguage } from './i18n.js'

// Dane zaproszenia są publikowane tylko w postaci zaszyfrowanej (public/zaproszenie.enc,
// patrz scripts/encrypt-config.mjs). Klucz przychodzi w adresie z kodu QR: https://…/#k=<klucz>.
// Klucz ma 16 bajtów (AES-128-GCM) albo – w starszym formacie – 32 bajty (AES-256-GCM); WebCrypto
// sam dobiera wariant po długości, więc działają oba. Kolejne partie kodów QR mają własne klucze –
// każdy aktywny otwiera to samo zaproszenie; klucz usuniętej partii daje komunikat o nieaktualnym linku.
// Część adresu po „#” nie jest wysyłana do serwera. Po udanym odszyfrowaniu klucz zostaje
// zapamiętany w przeglądarce gościa i usunięty z paska adresu.
//
// Klucz pamiętamy w kilku miejscach, bo na części telefonów (np. iPhone z blokadą ciasteczek,
// tryb prywatny, przeglądarki w aplikacjach) localStorage rzuca wyjątek albo nie przetrwa
// przeładowania:
//   1. history.state – stan bieżącego wpisu w historii karty; przeglądarka zachowuje go przy
//      odświeżeniu, przy „wstecz/dalej” i przy przywracaniu karty, niezależnie od ustawień
//      pamięci strony. Dzięki temu odświeżenie działa zawsze, w tej samej karcie.
//   2. sessionStorage – ta sama karta, gdyby stan historii przepadł,
//   3. localStorage – ponowne otwarcie strony później (np. z historii) bez skanowania kodu.
// Klucz nigdy nie trafia do ciasteczek ani na serwer.

const STORAGE_KEY = 'zaproszenie-klucz'
const STATE_FIELD = 'zaproszenieKlucz'

const fromBase64Url = (text) => {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=')
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

const keyFromUrl = () => new URLSearchParams(window.location.hash.slice(1)).get('k')

const keyFromHistory = () => {
  try {
    return history.state?.[STATE_FIELD] ?? null
  } catch {
    return null
  }
}

// Zapisuje klucz w stanie bieżącego wpisu historii (opcjonalnie zmieniając adres, bez przeładowania).
const keepKeyInHistory = (key, url = window.location.href) => {
  try {
    const state = history.state && typeof history.state === 'object' ? history.state : {}
    history.replaceState({ ...state, [STATE_FIELD]: key }, '', url)
  } catch {
    // np. zbyt częste wywołania replaceState – zostają pozostałe miejsca
  }
}

const storages = () =>
  ['sessionStorage', 'localStorage'].map((name) => {
    try {
      return window[name] // w Safari z blokadą ciasteczek już sam dostęp rzuca wyjątek
    } catch {
      return null
    }
  })

const storedKeys = () =>
  storages().map((storage) => {
    try {
      return storage?.getItem(STORAGE_KEY) ?? null
    } catch {
      return null
    }
  })

const rememberKey = (key) => {
  keepKeyInHistory(key)
  for (const storage of storages()) {
    try {
      storage?.setItem(STORAGE_KEY, key)
    } catch {
      // tryb prywatny / zablokowana pamięć – wystarczy stan historii
    }
  }
}

const forgetKey = () => {
  try {
    if (history.state?.[STATE_FIELD]) {
      const { [STATE_FIELD]: _, ...rest } = history.state
      history.replaceState(rest, '', window.location.href)
    }
  } catch {
    // brak dostępu do historii
  }
  for (const storage of storages()) {
    try {
      storage?.removeItem(STORAGE_KEY)
    } catch {
      // brak dostępu do pamięci przeglądarki
    }
  }
}

// Linki w obrębie strony (#miejsca, #autokar…) tworzą nowy wpis w historii z pustym stanem.
// Dopisujemy do niego klucz, żeby odświeżenie po kliknięciu takiego linku też działało.
// „popstate” przychodzi od razu po zmianie wpisu, „hashchange” – chwilę później (zapas).
// Zmiana adresu na taki z „#k=” to nowy klucz do odczytania (patrz watchKeyInUrl), a nie link w obrębie strony.
let navigationKey = null
const followHashNavigation = (key) => {
  const first = navigationKey === null
  navigationKey = key
  if (!first) return
  const attach = () => {
    if (!keyFromUrl() && keyFromHistory() !== navigationKey) keepKeyInHistory(navigationKey)
  }
  window.addEventListener('popstate', attach)
  window.addEventListener('hashchange', attach)
}

// Gość wkleja link z kodu do paska adresu otwartej już karty: zmienia się tylko „#k=…”, strona się nie
// przeładowuje. Wołamy wtedy callback, żeby odczytać nowy klucz (loadInvitation) bez odświeżania.
export const watchKeyInUrl = (onKey) => window.addEventListener('hashchange', () => keyFromUrl() && onKey())

const IV_BYTES = 12

const importKey = (keyBytes) => crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt'])
const openAesGcm = (key, ivBytes, data) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivBytes }, key, data)

// Format v2 (szyfrowanie kopertowe, patrz scripts/encrypt-config.mjs): dane są zaszyfrowane losowym kluczem
// danych, a ten – osobno kluczem każdej partii kodów QR („przegródki” bez nazw, dopełnione losowymi).
// Klucz z adresu próbujemy na każdej przegródce (kilkadziesiąt bajtów, milisekundy); pasuje najwyżej jedna.
// Format v1 (jeden szyfrogram wprost kluczem z adresu) – dawne pliki, na wszelki wypadek.
async function decrypt(keyText, payload) {
  const key = await importKey(fromBase64Url(keyText))
  let dataKey = key
  if (payload.v === 2) {
    dataKey = null
    for (const slot of payload.keys) {
      const bytes = fromBase64Url(slot)
      try {
        dataKey = await importKey(await openAesGcm(key, bytes.slice(0, IV_BYTES), bytes.slice(IV_BYTES)))
        break
      } catch {
        // przegródka innej partii albo losowe dopełnienie
      }
    }
    if (!dataKey) throw new Error('Klucz nie pasuje do żadnej przegródki')
  }
  const plain = await openAesGcm(dataKey, fromBase64Url(payload.iv), fromBase64Url(payload.ct))
  return JSON.parse(new TextDecoder().decode(plain))
}

// Zdjęcie pary jest osobnym zaszyfrowanym plikiem (scripts/encrypt-photo.mjs); jego klucz jest w danych
// zaproszenia. Zwraca adres blob: odszyfrowanego JPEG-a; wynik pamiętamy, żeby nie pobierać go ponownie.
const photos = new Map()
export const loadPhoto = ({ file, key }) => {
  if (!photos.has(file)) {
    const load = async () => {
      const response = await fetch(new URL(file, document.baseURI))
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const bytes = new Uint8Array(await response.arrayBuffer())
      const plain = await openAesGcm(await importKey(fromBase64Url(key)), bytes.slice(0, IV_BYTES), bytes.slice(IV_BYTES))
      return URL.createObjectURL(new Blob([plain], { type: 'image/jpeg' }))
    }
    photos.set(file, load())
  }
  return photos.get(file)
}

// Przeglądarka bez WebCrypto (crypto.subtle z AES-GCM) nie odszyfruje zaproszenia – np. bardzo stara
// albo strona otwarta bez HTTPS. Wtedy prosimy o inną przeglądarkę, zamiast mylić gościa „złym linkiem”.
const canDecrypt = () => {
  try {
    return typeof crypto.subtle?.decrypt === 'function' && typeof TextDecoder === 'function'
  } catch {
    return false
  }
}

// Zwraca { status: 'ready', invitation }
// albo { status: 'locked', reason: 'no-key' | 'bad-key' | 'error' | 'unsupported' }.
export async function loadInvitation() {
  if (!canDecrypt()) return { status: 'locked', reason: 'unsupported' } // klucz zostaje w adresie i pamięci
  const urlKey = keyFromUrl()
  // Klucz z adresu (świeżo zeskanowany kod) ma pierwszeństwo; bez niego próbujemy zapamiętanych.
  const candidates = urlKey ? [urlKey] : [...new Set([keyFromHistory(), ...storedKeys()].filter(Boolean))]
  if (!candidates.length) return { status: 'locked', reason: 'no-key' }

  let payload
  try {
    const response = await fetch(new URL('zaproszenie.enc', document.baseURI), { cache: 'no-cache' })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    payload = await response.json()
  } catch {
    return { status: 'locked', reason: 'error' }
  }

  for (const key of candidates) {
    try {
      const invitation = await decrypt(key, payload)
      if (urlKey) keepKeyInHistory(key, window.location.pathname + window.location.search)
      rememberKey(key)
      followHashNavigation(key)
      return { status: 'ready', invitation }
    } catch {
      // zły albo nieaktualny klucz – próbujemy następnego
    }
  }
  if (!urlKey) forgetKey() // zapamiętane klucze są nieaktualne (np. po zmianie klucza)
  return { status: 'locked', reason: 'bad-key' }
}

export const InvitationContext = createContext(null)

// Dane zaproszenia w bieżącym języku (teksty { "pl": "…", "en": "…" } → jeden wariant, patrz i18n.js).
export const useInvitation = () => {
  const invitation = useContext(InvitationContext)
  const { lang } = useLanguage()
  return useMemo(() => localize(invitation, lang), [invitation, lang])
}
