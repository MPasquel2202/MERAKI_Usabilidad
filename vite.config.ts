import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  return {
    root: 'client',
    envDir: '..',
    plugins: [react()],
    server: {
      host: env.MERAKI_WEB_HOST || '127.0.0.1',
      port: Number(env.MERAKI_WEB_PORT || 5173),
      strictPort: true,
      proxy: { '/api': { target: `http://127.0.0.1:${env.PORT || 3000}`, changeOrigin: false } },
    },
    build: { outDir: '../dist/client', emptyOutDir: true },
  }
})
