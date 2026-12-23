/**
 * ERP backend-for-frontend (BFF).
 *
 * - The ERP browser app never sees a Magento token. Staff log in here with their
 *   Magento admin username and password; the BFF gets an admin token from
 *   POST /rest/V1/integration/admin/token and keeps it in a server-side session.
 * - The browser only holds an HttpOnly, SameSite=Strict session cookie.
 * - Only an allow-list of Magento REST endpoints is proxied. Magento's own admin
 *   role (System > Permissions > User Roles) decides what each user may do, which
 *   gives role-based access control without duplicating rules here.
 */
import { randomBytes } from 'node:crypto';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { ErpSession } from '@magentov2/shared-types';

const PORT = Number(process.env.PORT ?? 4000);
const MAGENTO_BASE_URL = (process.env.MAGENTO_BASE_URL ?? 'http://localhost:8081').replace(/\/$/, '');
const ERP_ORIGIN = process.env.ERP_ORIGIN ?? 'http://localhost:5173';
const SESSION_TTL_MS = Number(process.env.SESSION_TTL_MINUTES ?? 60) * 60_000;
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true';
const ALLOWED_IPS = (process.env.ERP_ALLOWED_IPS ?? '')
  .split(',')
  .map((ip) => ip.trim())
  .filter(Boolean);

const COOKIE_NAME = 'mv2_erp_sid';
const CSRF_HEADER = 'x-requested-with';
const CSRF_VALUE = 'magentov2-erp';

/* ------------------------------------------------------------------ */
/* Sessions (in memory; use Redis/Valkey when running more than one BFF) */
/* ------------------------------------------------------------------ */

interface Session {
  token: string;
  username: string;
  expiresAt: number;
}

const sessions = new Map<string, Session>();

setInterval(() => {
  const now = Date.now();
  for (const [sid, s] of sessions) if (s.expiresAt < now) sessions.delete(sid);
}, 60_000).unref();

function getSession(req: Request): { sid: string; session: Session } | null {
  const sid = req.cookies?.[COOKIE_NAME] as string | undefined;
  if (!sid) return null;
  const session = sessions.get(sid);
  if (!session || session.expiresAt < Date.now()) {
    sessions.delete(sid);
    return null;
  }
  return { sid, session };
}

/* ------------------------------------------------------------------ */
/* Allow-listed Magento REST endpoints                                 */
/* ------------------------------------------------------------------ */

interface Route {
  method: string;
  pattern: RegExp;
}

const SEGMENT = "[A-Za-z0-9_.\\-%]+";
const REST_ROUTES: Route[] = [
  // Products
  { method: 'GET', pattern: /^\/products$/ },
  { method: 'GET', pattern: new RegExp(`^/products/${SEGMENT}$`) },
  { method: 'POST', pattern: /^\/products$/ },
  { method: 'PUT', pattern: new RegExp(`^/products/${SEGMENT}$`) },
  // Multi-Source Inventory
  { method: 'GET', pattern: /^\/inventory\/sources$/ },
  { method: 'GET', pattern: /^\/inventory\/source-items$/ },
  { method: 'POST', pattern: /^\/inventory\/source-items$/ },
  // Orders and fulfilment
  { method: 'GET', pattern: /^\/orders$/ },
  { method: 'GET', pattern: /^\/orders\/\d+$/ },
  { method: 'POST', pattern: /^\/order\/\d+\/(invoice|ship|refund)$/ },
  // Customers
  { method: 'GET', pattern: /^\/customers\/search$/ },
  { method: 'GET', pattern: /^\/customers\/\d+$/ },
  // Async bulk operation status
  { method: 'GET', pattern: /^\/bulk\/[A-Za-z0-9-]+\/status$/ },
];

/** Async bulk endpoints (RabbitMQ consumers): /rest/async/bulk/V1/... */
const BULK_ROUTES: Route[] = [
  { method: 'POST', pattern: /^\/products$/ },
  { method: 'POST', pattern: /^\/inventory\/source-items$/ },
];

const isAllowed = (routes: Route[], method: string, path: string) =>
  !path.includes('..') && routes.some((r) => r.method === method && r.pattern.test(path));

/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback');
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

// Optional IP allow-list (the plan's "restrict erp.yourdomain.com by IP").
app.use((req, res, next) => {
  if (ALLOWED_IPS.length === 0) return next();
  const ip = (req.ip ?? '').replace(/^::ffff:/, '');
  if (ALLOWED_IPS.includes(ip)) return next();
  res.status(403).json({ message: 'This network is not allowed to use the ERP.' });
});

// CORS for the ERP origin only (in development the Vite proxy makes calls same-origin).
app.use((req, res, next) => {
  if (req.headers.origin === ERP_ORIGIN) {
    res.setHeader('Access-Control-Allow-Origin', ERP_ORIGIN);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Requested-With');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

// CSRF: state-changing requests must carry a custom header that other sites can't send.
app.use((req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get(CSRF_HEADER) === CSRF_VALUE) return next();
  res.status(403).json({ message: 'Missing CSRF header.' });
});

app.get('/bff/health', (_req, res) => {
  res.json({ ok: true, magento: MAGENTO_BASE_URL });
});

/* ---------------- auth ---------------- */

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function tooManyAttempts(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count += 1;
  return entry.count > 10;
}

app.post('/bff/auth/login', async (req, res) => {
  const { username, password } = (req.body ?? {}) as { username?: string; password?: string };
  if (!username || !password) {
    res.status(400).json({ message: 'Username and password are required.' });
    return;
  }
  if (tooManyAttempts(req.ip ?? 'unknown')) {
    res.status(429).json({ message: 'Too many login attempts. Wait a minute and try again.' });
    return;
  }

  let magentoRes: globalThis.Response;
  try {
    magentoRes = await fetch(`${MAGENTO_BASE_URL}/rest/V1/integration/admin/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ username, password }),
    });
  } catch {
    res.status(502).json({ message: `Can't reach Magento at ${MAGENTO_BASE_URL}.` });
    return;
  }
  const body = (await magentoRes.json().catch(() => null)) as string | { message?: string } | null;
  if (!magentoRes.ok || typeof body !== 'string') {
    const message = typeof body === 'object' && body?.message ? body.message : 'Login failed.';
    res.status(magentoRes.status === 401 ? 401 : 502).json({ message });
    return;
  }

  const sid = randomBytes(32).toString('base64url');
  const session: Session = { token: body, username, expiresAt: Date.now() + SESSION_TTL_MS };
  sessions.set(sid, session);
  res.cookie(COOKIE_NAME, sid, {
    httpOnly: true,
    sameSite: 'strict',
    secure: COOKIE_SECURE,
    maxAge: SESSION_TTL_MS,
    path: '/bff',
  });
  const payload: ErpSession = { username, expiresAt: new Date(session.expiresAt).toISOString() };
  res.json(payload);
});

app.post('/bff/auth/logout', (req, res) => {
  const current = getSession(req);
  if (current) sessions.delete(current.sid);
  res.clearCookie(COOKIE_NAME, { path: '/bff' });
  res.json({ ok: true });
});

app.get('/bff/auth/me', (req, res) => {
  const current = getSession(req);
  if (!current) {
    res.status(401).json({ message: 'Not signed in.' });
    return;
  }
  const payload: ErpSession = {
    username: current.session.username,
    expiresAt: new Date(current.session.expiresAt).toISOString(),
  };
  res.json(payload);
});

/* ---------------- REST proxy ---------------- */

function requireSession(req: Request, res: Response, next: NextFunction) {
  const current = getSession(req);
  if (!current) {
    res.status(401).json({ message: 'Not signed in.' });
    return;
  }
  res.locals.sid = current.sid;
  res.locals.session = current.session;
  next();
}

async function forward(req: Request, res: Response, magentoPath: string) {
  const session = res.locals.session as Session;
  const query = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
  const hasBody = !['GET', 'HEAD'].includes(req.method);

  let upstream: globalThis.Response;
  try {
    upstream = await fetch(`${MAGENTO_BASE_URL}${magentoPath}${query}`, {
      method: req.method,
      headers: {
        Authorization: `Bearer ${session.token}`,
        Accept: 'application/json',
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
      },
      body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
    });
  } catch {
    res.status(502).json({ message: `Can't reach Magento at ${MAGENTO_BASE_URL}.` });
    return;
  }

  if (upstream.status === 401) {
    // Magento token expired or revoked: end the BFF session too.
    sessions.delete(res.locals.sid as string);
    res.clearCookie(COOKIE_NAME, { path: '/bff' });
  }
  const text = await upstream.text();
  res.status(upstream.status).type(upstream.headers.get('content-type') ?? 'application/json').send(text);
}

app.use('/bff/api/async/bulk', requireSession, (req, res) => {
  if (!isAllowed(BULK_ROUTES, req.method, req.path)) {
    res.status(404).json({ message: 'This bulk endpoint is not exposed by the ERP BFF.' });
    return;
  }
  void forward(req, res, `/rest/async/bulk/V1${req.path}`);
});

app.use('/bff/api', requireSession, (req, res) => {
  if (!isAllowed(REST_ROUTES, req.method, req.path)) {
    res.status(404).json({ message: 'This endpoint is not exposed by the ERP BFF.' });
    return;
  }
  void forward(req, res, `/rest/V1${req.path}`);
});

app.listen(PORT, () => {
  console.log(`ERP BFF listening on http://localhost:${PORT} (Magento: ${MAGENTO_BASE_URL})`);
});
