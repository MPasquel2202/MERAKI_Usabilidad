import type { ErrorRequestHandler, RequestHandler } from 'express';
import { z, ZodError } from 'zod';

z.config(z.locales.es());

export class HttpError extends Error {
  status: number;
  code: string;
  fieldErrors?: Record<string, string>;

  constructor(status: number, code: string, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function positiveId(input: unknown): number {
  const id = typeof input === 'string' && /^\d+$/.test(input) ? Number(input) : input;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) {
    throw new HttpError(400, 'ID_INVALIDO', 'El identificador no es válido.');
  }
  return id;
}

export const sameOrigin: RequestHandler = (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const origin = req.get('origin');
  const fetchSite = req.get('sec-fetch-site');
  if (fetchSite === 'cross-site' || fetchSite === 'same-site') {
    return next(new HttpError(403, 'ORIGEN_NO_PERMITIDO', 'Abre MERAKI desde su dirección e inténtalo de nuevo.'));
  }
  if (origin) {
    let expected = process.env.MERAKI_ORIGIN;
    if (!expected) {
      const protocol = req.secure || process.env.MERAKI_SECURE_COOKIES === '1' ? 'https' : 'http';
      expected = `${protocol}://${req.get('host')}`;
    }
    if (origin !== expected) {
      return next(new HttpError(403, 'ORIGEN_NO_PERMITIDO', 'Abre MERAKI desde su dirección e inténtalo de nuevo.'));
    }
  }
  next();
};

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError) {
    res.status(error.status).json({ code: error.code, message: error.message, fieldErrors: error.fieldErrors });
    return;
  }
  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of error.issues) {
      if (issue.path.length) fieldErrors[issue.path.join('.')] ??= issue.message;
    }
    res.status(400).json({ code: 'DATOS_INVALIDOS', message: 'Revisa los datos ingresados.', fieldErrors });
    return;
  }
  if (error && typeof error === 'object' && 'type' in error) {
    if (error.type === 'entity.too.large') {
      res.status(413).json({ code: 'DATOS_DEMASIADO_GRANDES', message: 'El archivo o los datos superan el tamaño permitido.' });
      return;
    }
    if (error.type === 'entity.parse.failed') {
      res.status(400).json({ code: 'DATOS_INVALIDOS', message: 'Los datos de la solicitud no son válidos.' });
      return;
    }
  }
  console.error('Error de la API', error);
  res.status(500).json({ code: 'ERROR_INTERNO', message: 'Ocurrió un error. Vuelve a intentarlo.' });
};
