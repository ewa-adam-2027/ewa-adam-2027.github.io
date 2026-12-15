import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import Locked from './components/Locked.jsx'
import { ThemeContext, currentTheme } from './theme.js'
import { InvitationContext, loadInvitation } from './invitation.js'
import './styles.css'
import './theme-lace.css'
import './theme-classic.css'

// Skrypt w index.html sprawdził już, czy przeglądarka ma wszystko, czego potrzebujemy;
// jeśli nie – pokazuje komunikat o zbyt starej przeglądarce i aplikacja go nie zastępuje.
if (!window.zaproszenieNieobslugiwane) {
  const root = createRoot(document.getElementById('root'))

  loadInvitation().then((result) =>
    root.render(
      <StrictMode>
        <ThemeContext.Provider value={currentTheme()}>
          {result.status === 'ready' ? (
            <InvitationContext.Provider value={result.invitation}>
              <App />
            </InvitationContext.Provider>
          ) : (
            <Locked reason={result.reason} />
          )}
        </ThemeContext.Provider>
      </StrictMode>,
    ),
  )
}
