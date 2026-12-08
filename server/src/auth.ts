import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { HttpError } from './http.ts';

export type Role = 'manager' | 'seller' | 'cashier';
export type AuthUser = { id: number; name: string; email: string; role: Role };

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

const sessionCookie = 'meraki_session';
const sessionDuration = 8 * 60 * 60 * 1000;
const rememberedDuration = 7 * 24 * 60 * 60 * 1000;
const limitWindow = 15 * 60 * 1000;
const dummyHash = hashPassword(randomBytes(32).toString('hex'));

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

function matchesPassword(password: string, hash: string): boolean {
  const [salt, key] = hash.split(':');
  if (!salt || !key) return false;
  const expected = Buffer.from(key, 'hex');
  return expected.length === 64 && timingSafeEqual(scryptSync(password, salt, 64), expected);
}

function sessionToken(req: Request): string | undefined {
  return req.get('cookie')?.match(/(?:^|;\s*)meraki_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

function sessionHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function cookieOptions(req: Request) {
  return { httpOnly: true, sameSite: 'lax' as const, secure: req.secure || process.env.MERAKI_SECURE_COOKIES === '1', path: '/' };
}

export function sessionRequired(db: DatabaseSync): RequestHandler {
  return (req, _res, next) => {
    const token = sessionToken(req);
    if (token) {
      req.user = db.prepare(`
        SELECT u.id, u.name, u.email, u.role FROM users u
        JOIN sessions s ON s.user_id = u.id
        WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1
      `).get(sessionHash(token), Date.now()) as AuthUser | undefined;
    }
    if (!req.user) return next(new HttpError(401, 'SESION_REQUERIDA', 'Inicia sesión para continuar.'));
    next();
  };
}

export function userFrom(req: Request): AuthUser {
  if (!req.user) throw new HttpError(401, 'SESION_REQUERIDA', 'Inicia sesión para continuar.');
  return req.user;
}

export const managerOnly: RequestHandler = (req, _res, next) => {
  if (userFrom(req).role !== 'manager') {
    return next(new HttpError(403, 'PERMISO_INSUFICIENTE', 'Esta acción requiere el rol de gerente.'));
  }
  next();
};

const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(256),
  remember: z.boolean().optional(),
});

export function authRouter(db: DatabaseSync) {
  const router = Router();
  const attempts = new Map<string, { failures: number; expires: number }>();

  router.post('/login', (req, res) => {
    const now = Date.now();
    for (const [key, value] of attempts) {
      if (value.expires <= now) attempts.delete(key);
    }
    const address = req.ip ?? 'local';
    const attempt = attempts.get(address);
    if (attempt && attempt.failures >= 10) {
      res.set('Retry-After', String(Math.ceil((attempt.expires - now) / 1000)));
      throw new HttpError(429, 'DEMASIADOS_INTENTOS', 'Demasiados intentos. Espera unos minutos antes de intentar de nuevo.');
    }
    const { email, password, remember } = credentials.parse(req.body);
    const account = db.prepare('SELECT id, name, email, role, password_hash FROM users WHERE email = ? AND active = 1')
      .get(email) as (AuthUser & { password_hash: string }) | undefined;
    const valid = matchesPassword(password, account?.password_hash ?? dummyHash);
    if (!account || !valid) {
      if (attempt) attempt.failures++;
      else {
        if (attempts.size >= 10_000) attempts.delete(attempts.keys().next().value!);
        attempts.set(address, { failures: 1, expires: now + limitWindow });
      }
      throw new HttpError(401, 'CREDENCIALES_INVALIDAS', 'El correo o la contraseña no son correctos.');
    }

    attempts.delete(address);
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
    const oldToken = sessionToken(req);
    if (oldToken) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sessionHash(oldToken));

    const token = randomBytes(32).toString('hex');
    const duration = remember ? rememberedDuration : sessionDuration;
    db.prepare('INSERT INTO sessions(token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(sessionHash(token), account.id, now + duration);

    res.cookie(sessionCookie, token, { ...cookieOptions(req), ...(remember ? { maxAge: duration } : {}) });
    const { id, name, role } = account;
    res.json({ user: { id, name, email, role } });
  });

  router.get('/me', sessionRequired(db), (req, res) => {
    res.json({ user: userFrom(req) });
  });

  router.post('/logout', sessionRequired(db), (req, res) => {
    const token = sessionToken(req);
    if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sessionHash(token));
    res.clearCookie(sessionCookie, cookieOptions(req));
    res.sendStatus(204);
  });
  return router;
}
