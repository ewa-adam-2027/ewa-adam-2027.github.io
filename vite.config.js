import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Względna ścieżka bazowa – strona działa na GitHub Pages (https://<user>.github.io/<repo>/)
// niezależnie od nazwy repozytorium, a także na własnej domenie.
// Publikowana jest tylko jedna strona: index.html (motyw klasyczny: biel, złoto i koronka).
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    // Najstarsze wspierane przeglądarki (README → „Wspierane przeglądarki”): Chrome / Samsung Internet
    // na silniku Chromium 88+, Firefox 78+, Safari 14.1+ (iOS 14.5; układ używa CSS gap we flexboxie i inset) – to także stare telefony z Androidem 5–7,
    // które nie dostają już nowych wersji Chrome. Nowsza składnia JS i CSS jest przepisywana
    // przy budowaniu. Starsze przeglądarki dostają komunikat z index.html zamiast pustej strony.
    target: ['es2020', 'chrome88', 'edge88', 'firefox78', 'safari14'],
  },
})
