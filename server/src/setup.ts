import { createDb, databasePath, seedDemo } from './db.ts';

const filename = databasePath();
const db = createDb(filename);
try {
  if (process.argv.includes('--demo')) {
    console.log(seedDemo(db) ? 'Datos de demostración preparados.' : 'Los datos de demostración ya están preparados.');
  }
  console.log(`Base de datos lista en ${filename}`);
} finally {
  db.close();
}
