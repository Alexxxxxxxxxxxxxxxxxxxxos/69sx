// one writer, one password. the password is set once, with a setup link, and only its hash is stored.
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { readJson, writeJson } from './_store.js';

const derive = promisify(scrypt), FILE = 'blog/auth.json', COOKIE = '__Host-writer', DAYS = 60;
const cost = { N: 2 ** 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
const expected = () => process.env.BLOG_SETUP_HASH || '';
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

// a new setup hash in the project settings retires the old password. that is also how to reset it
async function account() {
  const a = (await readJson(FILE))?.value;
  return a && expected() && same(a.setup, expected()) ? a : null;
}

const cookie = (value, age) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
const sign = (secret, until) => createHmac('sha256', secret).update(`writer:${until}`).digest('base64url');
const session = secret => { const until = Date.now() + DAYS * 864e5; return cookie(`${until}.${sign(secret, until)}`, DAYS * 86400); };

export const signedOut = () => cookie('', 0);

export async function state(request) {
  const a = await account();
  if (!a) return { in: false, setup: true };
  const raw = (request.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
  const [until, sig] = raw.split('.');
  return { in: !!sig && +until > Date.now() && same(sig, sign(a.secret, until)), setup: false };
}

export async function setup(code, password) {
  if (!expected()) return { error: 'the setup link hasn’t been switched on for this site.', status: 503 };
  if (await account()) return { error: 'the password’s already been set. sign in with it instead.', status: 409 };
  if (typeof code !== 'string' || !same(createHash('sha256').update(code).digest('hex'), expected())) return { error: 'that setup link isn’t right. open the full link you were given.', status: 403 };
  if (typeof password !== 'string' || password.length < 10 || password.length > 200) return { error: 'make it at least 10 characters.', status: 400 };
  const salt = randomBytes(16).toString('hex'), secret = randomBytes(32).toString('hex');
  await writeJson(FILE, { salt, secret, setup: expected(), hash: (await derive(password, salt, 64, cost)).toString('hex') });
  return { cookie: session(secret) };
}

let misses = [];
export async function login(password) {
  misses = misses.filter(t => t > Date.now() - 15 * 60e3);
  if (misses.length >= 8) return { error: 'too many tries. wait 15 minutes, then have another go.', status: 429 };
  const a = await account();
  if (!a) return { error: 'no password’s been set yet. open your setup link first.', status: 409 };
  const ok = typeof password === 'string' && password.length <= 200 && same((await derive(password, a.salt, 64, cost)).toString('hex'), a.hash);
  if (!ok) { misses.push(Date.now()); return { error: 'that’s not the password.', status: 403 }; }
  return { cookie: session(a.secret) };
}
