import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import Locked from './components/Locked.jsx'
import { LanguageProvider } from './components/LanguageSwitch.jsx'
import { ThemeContext, currentTheme } from './theme.js'
import { InvitationContext, loadInvitation, watchKeyInUrl } from './invitation.js'
import { applyDocumentLanguage, followHashNavigation, initialLanguage } from './i18n.js'
import './styles.css'
import './theme-lace.css'
import './theme-classic.css'

// Skrypt w index.html sprawdził już, czy przeglądarka ma wszystko, czego potrzebujemy;
// jeśli nie – pokazuje komunikat o zbyt starej przeglądarce i aplikacja go nie zastępuje.
if (!window.zaproszenieNieobslugiwane) {
  const root = createRoot(document.getElementById('root'))
  // Język ustalamy od razu (zapamiętany wybór albo język telefonu), jeszcze przed odszyfrowaniem.
  const lang = initialLanguage()
  applyDocumentLanguage(lang)
  followHashNavigation()

  let latest = 0
  const show = (result) =>
    root.render(
      <StrictMode>
        <LanguageProvider initial={lang}>
          <ThemeContext.Provider value={currentTheme()}>
            {result.status === 'ready' ? (
              <InvitationContext.Provider value={result.invitation}>
                <App />
              </InvitationContext.Provider>
            ) : (
              <Locked reason={result.reason} />
            )}
          </ThemeContext.Provider>
        </LanguageProvider>
      </StrictMode>,
    )

  const open = () => {
    const mine = ++latest
    loadInvitation().then((result) => mine === latest && show(result))
  }
  open()
  // Nowy „#k=” wklejony w otwartej karcie odblokowuje zaproszenie bez przeładowania.
  watchKeyInUrl(open)
}
