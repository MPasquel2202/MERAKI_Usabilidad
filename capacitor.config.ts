import type { CapacitorConfig } from '@capacitor/cli'

const demo = process.env.VITE_MERAKI_OFFLINE_DEMO === '1'

const config: CapacitorConfig = {
  appId: demo ? 'ec.edu.espe.meraki.comercial.demo' : 'ec.edu.espe.meraki.comercial',
  appName: demo ? 'MERAKI Comercial Demo' : 'MERAKI Comercial',
  webDir: 'dist/mobile',
  loggingBehavior: 'none',
  android: {
    adjustMarginsForEdgeToEdge: 'auto',
    backgroundColor: '#f5f3f8',
  },
  plugins: {
    MerakiNative: {
      apiOrigin: demo ? '' : process.env.VITE_MERAKI_API_ORIGIN || '',
      offlineDemo: demo,
    },
  },
}

export default config
