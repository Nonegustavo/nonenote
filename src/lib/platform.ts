import { Capacitor } from '@capacitor/core'

/** True inside the Android app (Capacitor). */
export const isAndroidApp = (): boolean => Capacitor.getPlatform() === 'android'
