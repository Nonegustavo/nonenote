import type { CapacitorConfig } from '@capacitor/cli'

// The Android app wraps the same web build (`npm run build:android`), with the web part updating itself
// (src/ota). Photos come from the camera through the WebView's file picker (no camera permission).
const config: CapacitorConfig = {
  appId: 'io.github.nonegustavo.nonenote',
  appName: 'NoneNote',
  webDir: 'dist',
}

export default config
