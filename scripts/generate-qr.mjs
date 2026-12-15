// Generuje kod QR prowadzący do strony – do wydruku na zaproszeniu.
// Do adresu dopisywany jest klucz (#k=...) z WEDDING_KEY albo pliku .wedding-key –
// bez niego strona pokazuje tylko prośbę o zeskanowanie kodu.
// Użycie: npm run qr -- https://ewa-adam-2027.github.io/
import { existsSync, readFileSync } from 'node:fs'
import QRCode from 'qrcode'

const base = process.argv[2]
if (!base) {
  console.error('Podaj adres strony, np.: npm run qr -- https://ewa-adam-2027.github.io/')
  process.exit(1)
}
const key = (process.env.WEDDING_KEY || (existsSync('.wedding-key') ? readFileSync('.wedding-key', 'utf8') : '')).trim()
if (!key) {
  console.error('Brak klucza (.wedding-key albo WEDDING_KEY) – kod QR nie otworzyłby zaproszenia.')
  process.exit(1)
}
const url = `${base.split('#')[0]}#k=${key}`

const options = {
  errorCorrectionLevel: 'H',
  margin: 2,
  color: { dark: '#5b4a5eff', light: '#ffffffff' },
}

await QRCode.toFile('qr-zaproszenie.png', url, { ...options, width: 1200 })
await QRCode.toFile('qr-zaproszenie.svg', url, { ...options, type: 'svg' })
console.log(`Zapisano qr-zaproszenie.png i qr-zaproszenie.svg dla: ${url}`)
