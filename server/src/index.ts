import { createApp } from './app.ts';
import { createDb, isDemoDatabase } from './db.ts';

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error('PORT debe ser un número entre 1 y 65535.');
}

const db = createDb();
const loopback = ['localhost', '127.0.0.1', '::1'].includes(host);
if ((!loopback || process.env.NODE_ENV === 'production') && isDemoDatabase(db) && process.env.MERAKI_DEMO !== '1') {
  db.close();
  throw new Error('El uso explícito de una base de demostración fuera del modo local requiere MERAKI_DEMO=1.');
}

const server = createApp(db).listen(port, host, () => {
  const displayHost = host.includes(':') ? `[${host}]` : host;
  console.log(`MERAKI disponible en http://${displayHost}:${port}`);
});

function stop() {
  server.close(() => db.close());
}

process.once('SIGINT', stop);
process.once('SIGTERM', stop);
