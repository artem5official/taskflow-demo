import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { promisify } from 'node:util';
import { HttpError, json, readBody } from './http.js';

const derive = promisify(scrypt);
const sessionSeconds = 8 * 60 * 60;
const now = () => Math.floor(Date.now() / 1000);
const hashToken = token => createHash('sha256').update(token).digest('hex');
const publicUser = ({ id, email }) => ({ id, email });

function passwordKey(password, salt) {
  return derive(password, Buffer.from(salt, 'hex'), 32, {
    N: 16384, r: 8, p: 5, maxmem: 64 * 1024 * 1024,
  });
}

function credentials(input, minimumLength) {
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = input.password;
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || typeof password !== 'string' || password.length < minimumLength || password.length > 128) {
    throw new HttpError(400, 'Invalid email or password');
  }
  return { email, password };
}

function sessionStatements(db, user) {
  const token = randomBytes(32).toString('hex');
  const startedAt = now();
  return {
    token,
    prune: db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(startedAt),
    // INSERT ... SELECT lets a duplicate registration skip its session in the same batch.
    insert: db.prepare(
      'INSERT INTO sessions (token_hash, user_id, expires_at) SELECT ?, id, ? FROM users WHERE id = ?',
    ).bind(hashToken(token), startedAt + sessionSeconds, user.id),
  };
}

async function register(request, db) {
  const { email, password } = credentials(await readBody(request), 12);
  const user = { id: crypto.randomUUID(), email };
  const salt = randomBytes(16).toString('hex');
  const passwordHash = (await passwordKey(password, salt)).toString('hex');
  const session = sessionStatements(db, user);
  const [created] = await db.batch([
    db.prepare(
      'INSERT INTO users (id, email, password_hash, salt) VALUES (?, ?, ?, ?) ON CONFLICT(email) DO NOTHING',
    ).bind(user.id, email, passwordHash, salt),
    session.prune,
    session.insert,
  ]);
  if (!created.meta.changes) throw new HttpError(409, 'Email already registered');
  return json({ token: session.token, user: publicUser(user) }, 201);
}

async function login(request, db) {
  const { email, password } = credentials(await readBody(request), 1);
  const user = await db.prepare(
    'SELECT id, email, salt, password_hash FROM users WHERE email = ?',
  ).bind(email).first();
  const actual = await passwordKey(password, user?.salt ?? '00'.repeat(16));
  const expected = Buffer.from(user?.password_hash ?? '00'.repeat(32), 'hex');
  if (!timingSafeEqual(actual, expected) || !user) {
    throw new HttpError(401, 'Invalid credentials');
  }
  const session = sessionStatements(db, user);
  await db.batch([session.prune, session.insert]);
  return json({ token: session.token, user: publicUser(user) });
}

export async function currentSession(request, db) {
  const token = request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];
  if (!token) throw new HttpError(401, 'Unauthorized');
  const tokenHash = hashToken(token);
  const user = await db.prepare(
    'SELECT u.id, u.email FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.token_hash = ? AND s.expires_at > ?',
  ).bind(tokenHash, now()).first();
  if (!user) throw new HttpError(401, 'Unauthorized');
  return { user, tokenHash };
}

export async function authRoute(request, db, path) {
  const method = request.method;
  if (path === '/api/auth/register' && method === 'POST') return register(request, db);
  if (path === '/api/auth/login' && method === 'POST') return login(request, db);
  if (path === '/api/auth/me' && method === 'GET') {
    const { user } = await currentSession(request, db);
    return json(publicUser(user));
  }
  if (path === '/api/auth/logout' && method === 'POST') {
    const { tokenHash } = await currentSession(request, db);
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return json({ ok: true });
  }
  throw new HttpError(404, 'Not found');
}
