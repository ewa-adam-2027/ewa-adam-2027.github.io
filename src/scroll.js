import { useLayoutEffect } from 'react'

// Powrót w to samo miejsce strony (np. po wyjściu do Map Google i powrocie „wstecz” albo gdy
// telefon w tle wyrzucił kartę z pamięci i wczytuje ją ponownie).
//
// Przeglądarka sama przywraca przewinięcie tylko wtedy, gdy strona jest już wystarczająco długa.
// U nas treść pojawia się dopiero po odszyfrowaniu zaproszenia, więc w chwili przywracania strona
// jest pusta i gość ląduje na samej górze. Dlatego zapamiętujemy pozycję w history.state bieżącego
// wpisu historii (jak klucz w invitation.js) i przywracamy ją sami, gdy zaproszenie się wyrenderuje.
// Nowe wejście (np. ponowne zeskanowanie kodu) ma pusty stan historii, więc zaczyna od góry.

const STATE_FIELD = 'zaproszeniePozycja'

const savePosition = () => {
  try {
    const state = history.state && typeof history.state === 'object' ? history.state : {}
    const y = Math.round(window.scrollY)
    if (state[STATE_FIELD] === y) return
    history.replaceState({ ...state, [STATE_FIELD]: y }, '')
  } catch {
    // np. limit wywołań replaceState w Safari – przy następnej okazji spróbujemy znowu
  }
}

const savedPosition = () => {
  try {
    const y = history.state?.[STATE_FIELD]
    return Number.isFinite(y) ? y : null
  } catch {
    return null
  }
}

// Wywoływane raz w komponencie głównym zaproszenia.
export function useScrollMemory() {
  useLayoutEffect(() => {
    // przed pierwszym wyświetleniem treści, więc bez widocznego skoku
    const y = savedPosition()
    if (y !== null) window.scrollTo({ top: y, behavior: 'instant' })

    // Zapis: przy każdym kliknięciu (zanim link wyprowadzi ze strony – zapis przy samym opuszczaniu
    // strony nie zawsze się utrwala), przy chowaniu karty (przełączenie na aplikację Map) i w trakcie
    // przewijania – najwyżej raz na sekundę, bo Safari ogranicza liczbę wywołań replaceState,
    // a potrzebuje ich też zapamiętywanie klucza.
    let timer = null
    let last = 0
    const onScroll = () => {
      if (timer) return
      timer = setTimeout(() => {
        timer = null
        last = Date.now()
        savePosition()
      }, Math.max(250, last + 1000 - Date.now()))
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden') savePosition()
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('click', savePosition, true)
    window.addEventListener('pagehide', savePosition)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('click', savePosition, true)
      window.removeEventListener('pagehide', savePosition)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [])
}
