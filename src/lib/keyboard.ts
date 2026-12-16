import { Capacitor } from '@capacitor/core'
import { Keyboard } from '@capacitor/keyboard'
import { setKeyboardInset } from './caretInView'
import { isAndroidApp } from './platform'

/**
 * Opens the phone's keyboard right in the tap that makes a new note: a hidden field takes the focus at
 * once (a phone opens the keyboard only for a focus inside a tap), and the note's editor takes it over
 * when it shows, so the keyboard stays up.
 */
export function primeKeyboard(): void {
  if (typeof document === 'undefined') return
  const field = document.createElement('input')
  field.setAttribute('aria-hidden', 'true')
  field.tabIndex = -1
  field.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0'
  document.body.append(field)
  field.focus({ preventScroll: true })
  const done = () => field.remove()
  field.addEventListener('blur', done, { once: true })
  setTimeout(done, 4000)
}

/** Asks the Android app to show the keyboard (from the APK with the keyboard plugin); nothing elsewhere. */
export function showKeyboard(): void {
  if (isAndroidApp() && Capacitor.isPluginAvailable('Keyboard')) void Keyboard.show().catch(() => undefined)
}

/** Tells the cursor-keeping (caretInView) how tall the keyboard is, where the Android app can say. */
export function watchKeyboard(): void {
  if (!isAndroidApp() || !Capacitor.isPluginAvailable('Keyboard')) return
  void Keyboard.addListener('keyboardDidShow', (info) => setKeyboardInset(info.keyboardHeight)).catch(() => undefined)
  void Keyboard.addListener('keyboardDidHide', () => setKeyboardInset(0)).catch(() => undefined)
}
