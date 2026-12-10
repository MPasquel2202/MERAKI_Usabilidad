import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'ec.edu.espe.meraki.comercial',
  appName: 'MERAKI Comercial',
  webDir: 'dist/mobile',
  loggingBehavior: 'none',
  android: {
    adjustMarginsForEdgeToEdge: 'auto',
    backgroundColor: '#f5f3f8',
  },
  plugins: {
    MerakiNative: {
      apiOrigin: process.env.VITE_MERAKI_API_ORIGIN || '',
    },
  },
}

export default config
