import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './theme.css'
import App from './App'
import { usePreferences } from './core/preferences/preferences'
import { preloadProductTourIfInitialEntry } from './core/preferences/productTour'
import { installGlobalErrorHandlers } from './core/runtime/globalErrorHandlers'
import { prefetchInitialRoute } from './app/router/routePrefetch'

installGlobalErrorHandlers()

const { language, setLanguage } = usePreferences.getState()
if (language === 'ru') {
  void setLanguage(language, false).catch(() => setLanguage('uz', false))
}

prefetchInitialRoute()
await preloadProductTourIfInitialEntry()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
