import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import type { Theme } from '../db/types'

/** Where the choice is kept on this device, for index.html to read before the app draws (no flash). */
export const THEME_KEY = 'nonenote:theme'

/** The color of the browser's and the phone's bars around the app: the page's own (--plane). */
export const BAR_COLOR = { dark: '#15161a', light: '#f4f3ef' } as const

const LIGHT_QUERY = '(prefers-color-scheme: light)'

/** Light or dark, as the screen shows it: 'system' follows the device. */
export function resolveTheme(theme: Theme | undefined, prefersLight: boolean): 'light' | 'dark' {
  if (theme === 'light' || theme === 'dark') return theme
  return prefersLight ? 'light' : 'dark'
}

const prefersLight = (): boolean => typeof window !== 'undefined' && Boolean(window.matchMedia?.(LIGHT_QUERY).matches)

/** Puts the resolved theme on the page, its bars and (in the Android app) the status bar's icons. */
function paint(theme: Theme) {
  const resolved = resolveTheme(theme, prefersLight())
  const root = document.documentElement
  root.dataset.theme = resolved
  root.style.colorScheme = resolved
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLOR[resolved])
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', resolved)
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('SystemBars')) {
    // Light: dark icons on the light page.
    SystemBars.setStyle({ style: resolved === 'light' ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => undefined)
  }
}

let stopFollowing: (() => void) | undefined

/**
 * Shows the app in the chosen theme and keeps it for the next start. With 'system' it follows the device
 * while the app is open (the device switching to dark at night, say).
 */
export function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Storage may be off (a private window): the theme still applies, it just isn't remembered.
  }
  stopFollowing?.()
  stopFollowing = undefined
  paint(theme)
  const query = window.matchMedia?.(LIGHT_QUERY)
  if (theme === 'system' && query) {
    const onChange = () => paint('system')
    query.addEventListener('change', onChange)
    stopFollowing = () => query.removeEventListener('change', onChange)
  }
}
