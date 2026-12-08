import { existsSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import express from 'express';
import { authRouter, sessionRequired } from './auth.ts';
import { commercialRouter } from './commercial.ts';
import { errorHandler, HttpError, sameOrigin } from './http.ts';
import { inventoryRouter } from './inventory.ts';

export function createApp(db: DatabaseSync) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    });
    next();
  });

  const api = express.Router();
  api.use(sameOrigin);
  api.use(express.json({ limit: '3mb' }));
  api.use('/auth', authRouter(db));
  api.use(sessionRequired(db));
  api.use(inventoryRouter(db));
  api.use(commercialRouter(db));
  api.use((_req, _res, next) => next(new HttpError(404, 'RUTA_NO_ENCONTRADA', 'Esta ruta no está disponible.')));
  app.use('/api', api);

  const client = resolve('dist/client');
  const index = resolve(client, 'index.html');
  if (existsSync(index)) {
    app.use((_req, res, next) => {
      res.set('Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'");
      next();
    });
    app.use(express.static(client));
    app.get(/.*/, (req, res, next) => {
      if (extname(req.path) || !req.accepts('html')) return next();
      res.sendFile(index);
    });
  }

  app.use((_req, res) => res.status(404).json({ code: 'RUTA_NO_ENCONTRADA', message: 'Esta ruta no está disponible.' }));
  app.use(errorHandler);
  return app;
}
