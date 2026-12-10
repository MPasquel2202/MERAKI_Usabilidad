import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const [task, input, extra] = process.argv.slice(2)
const projectDir = fileURLToPath(new URL('../', import.meta.url))
const androidDir = join(projectDir, 'android')
const usage = 'Uso: npm run android:sync|android:apk -- <origen API, por ejemplo http://10.0.2.2:3000>'

function localHost(hostname) {
  const [first, second] = hostname.split('.').map(Number)
  return /^\d+\.\d+\.\d+\.\d+$/.test(hostname)
    && (first === 10
      || (first === 172 && second >= 16 && second <= 31)
      || (first === 192 && second === 168))
}

function apiOrigin(value) {
  const url = new URL(value)
  if (!['http:', 'https:'].includes(url.protocol)
    || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('Indica solo el origen de la API, sin ruta, credenciales, consulta ni fragmento.')
  }
  if (/^(localhost|127\.|0\.|\[::1\])/.test(url.hostname)) {
    throw new Error('Usa la IP privada del servidor o 10.0.2.2 para el emulador.')
  }
  if (url.protocol === 'http:' && !localHost(url.hostname)) {
    throw new Error('El APK de demostración solo admite HTTP hacia una dirección IPv4 privada.')
  }
  return url
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: projectDir, stdio: 'inherit', ...options })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

try {
  if (!['sync', 'apk'].includes(task) || extra || !(input || process.env.VITE_MERAKI_API_ORIGIN)) {
    throw new Error(usage)
  }
  const url = apiOrigin(input || process.env.VITE_MERAKI_API_ORIGIN)
  const env = { ...process.env, VITE_MERAKI_API_ORIGIN: url.origin }
  run(process.execPath, [
    'node_modules/vite/bin/vite.js', 'build', '--mode', 'android', '--outDir', '../dist/mobile',
  ], { env })
  run(process.execPath, ['node_modules/@capacitor/cli/bin/capacitor', 'sync', 'android'], { env })

  const networkResources = join(androidDir, 'app', 'src', 'debug', 'res', 'xml')
  mkdirSync(networkResources, { recursive: true })
  const debugException = url.protocol === 'http:' ? `
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">${url.hostname}</domain>
  </domain-config>` : ''
  writeFileSync(join(networkResources, 'meraki_network.xml'), `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />${debugException}
</network-security-config>
`)

  if (task === 'apk') {
    const windows = process.platform === 'win32'
    run(windows ? 'gradlew.bat' : './gradlew', ['assembleDebug'], {
      cwd: androidDir,
      shell: windows,
    })
    console.log('APK: android/app/build/outputs/apk/debug/app-debug.apk')
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
