import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import type { Server } from 'node:http'
import express from 'express'
import { createApp } from '../../server/src/app.ts'
import { createDb, seedDemo } from '../../server/src/db.ts'

const root = process.cwd()
const base = mkdtempSync(resolve(tmpdir(), 'meraki-android-test-'))
const apiPort = Number(process.argv[2])
const bundlePort = Number(process.argv[3])
const host = '127.0.0.1'
const desktopPath = resolve(base, 'dist/client')
const androidPath = resolve(base, 'android')
const vite = resolve(root, 'node_modules/vite/bin/vite.js')
const listeners: Server[] = []
let db: ReturnType<typeof createDb> | undefined

async function stop() {
  await Promise.all(listeners.map(server => new Promise<void>(done => {
    server.close(() => done())
    server.closeAllConnections()
  })))
  db?.close()
  rmSync(base, { recursive: true, force: true })
}

async function listen(app: ReturnType<typeof express>, port: number) {
  await new Promise<void>((done, reject) => {
    const server = app.listen(port, host, () => done())
    server.once('error', reject)
    listeners.push(server)
  })
}

try {
  for (const port of [apiPort, bundlePort]) {
    if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Puerto de prueba no válido.')
  }
  execFileSync(process.execPath, [vite, 'build', '--outDir', desktopPath], { cwd: root, stdio: 'inherit' })
  execFileSync(process.execPath, [vite, 'build', '--mode', 'android', '--outDir', androidPath], {
    cwd: root, stdio: 'inherit',
    env: { ...process.env, VITE_MERAKI_API_ORIGIN: `http://${host}:${apiPort}` },
  })

  process.chdir(base)
  process.env.MERAKI_ORIGIN = `http://${host}:${apiPort}`
  process.env.MERAKI_SECURE_COOKIES = '0'
  db = createDb(resolve(base, 'test.sqlite'))
  seedDemo(db)

  await listen(createApp(db), apiPort)
  const bundle = express()
  bundle.use(express.static(androidPath))
  bundle.all(/^\/api(?:\/|$)/, (_req, res) => { res.sendStatus(404) })
  bundle.get(/.*/, (_req, res) => { res.sendFile(resolve(androidPath, 'index.html')) })
  await listen(bundle, bundlePort)
  process.once('SIGINT', () => { void stop() })
  process.once('SIGTERM', () => { void stop() })
} catch (failure) {
  await stop()
  throw failure
}
