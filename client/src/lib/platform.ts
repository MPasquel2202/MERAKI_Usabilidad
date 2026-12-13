import { Capacitor } from '@capacitor/core'

export const isAndroidApp = Capacitor.getPlatform() === 'android'

export const isOfflineDemo = isAndroidApp && import.meta.env.MODE === 'android'
  && import.meta.env.VITE_MERAKI_OFFLINE_DEMO === '1'
