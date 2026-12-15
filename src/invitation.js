import { createContext, useContext } from 'react'

// Dane zaproszenia są publikowane tylko w postaci zaszyfrowanej (public/zaproszenie.enc,
// patrz scripts/encrypt-config.mjs). Klucz przychodzi w adresie z kodu QR: https://…/#k=<klucz>.
// Część adresu po „#” nie jest wysyłana do serwera. Po udanym odszyfrowaniu klucz zostaje
// zapamiętany w przeglądarce gościa i usunięty z paska adresu.

const STORAGE_KEY = 'zaproszenie-klucz'

const fromBase64Url = (text) => {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=')
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

const keyFromUrl = () => new URLSearchParams(window.location.hash.slice(1)).get('k')

const storedKey = () => {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

const rememberKey = (key) => {
  try {
    localStorage.setItem(STORAGE_KEY, key)
  } catch {
    // tryb prywatny – trudno, wystarczy klucz z adresu
  }
}

const forgetKey = () => {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // brak dostępu do pamięci przeglądarki
  }
}

async function decrypt(keyText, payload) {
  const key = await crypto.subtle.importKey('raw', fromBase64Url(keyText), 'AES-GCM', false, ['decrypt'])
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64Url(payload.iv) },
    key,
    fromBase64Url(payload.ct),
  )
  return JSON.parse(new TextDecoder().decode(plain))
}

// Zwraca { status: 'ready', invitation } albo { status: 'locked', reason: 'no-key' | 'bad-key' | 'error' }.
export async function loadInvitation() {
  const urlKey = keyFromUrl()
  const key = urlKey || storedKey()
  if (!key) return { status: 'locked', reason: 'no-key' }

  let payload
  try {
    const response = await fetch(new URL('zaproszenie.enc', document.baseURI), { cache: 'no-cache' })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    payload = await response.json()
  } catch {
    return { status: 'locked', reason: 'error' }
  }

  try {
    const invitation = await decrypt(key, payload)
    rememberKey(key)
    if (urlKey) history.replaceState(null, '', window.location.pathname + window.location.search)
    return { status: 'ready', invitation }
  } catch {
    if (!urlKey) forgetKey() // zapamiętany klucz jest nieaktualny (np. po zmianie klucza)
    return { status: 'locked', reason: 'bad-key' }
  }
}

export const InvitationContext = createContext(null)

export const useInvitation = () => useContext(InvitationContext)
