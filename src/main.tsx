// First of all: it may have to put the address back before the router (in App) reads it.
import './ota/early'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { bundleStarted, switchBundle } from './ota/boot'
import { startSync } from './sync/controller'
// The family's fonts, served with the app (they work offline): Inter for the app, Newsreader (with its
// optical sizes) for the notes.
import '@fontsource-variable/inter'
import '@fontsource-variable/newsreader/opsz.css'
import '@fontsource-variable/newsreader/opsz-italic.css'
import './index.css'

async function boot() {
  // In the Android app, a newer version already downloaded takes over here: the page reloads into it,
  // and this one starts nothing. Whatever goes wrong with that, the app opens.
  if (await switchBundle().catch(() => false)) return

  startSync()
  // All data lives in IndexedDB first; ask the browser not to evict it under storage pressure.
  void navigator.storage?.persist?.()

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  bundleStarted()
}

void boot()
