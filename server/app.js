const express = require('express');
const cookieParser = require('cookie-parser');
const { timingSafeEqual } = require('node:crypto');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { mapOrder } = require('./database');
const { calculatePriority } = require('./orderPriority');

const STATUSES = new Set(['Pending', 'In Progress', 'Completed']);
const AUTH_COOKIE = 'sudu_auth';
const TOKEN_LIFETIME_SECONDS = 8 * 60 * 60;
const TOKEN_ISSUER = 'sudu-production-orders';
const TOKEN_AUDIENCE = 'sudu-production-dashboard';

function safeEqual(value, expected) {
  const actualBuffer = Buffer.from(value);
  const expectedBuffer = Buffer.from(expected);
  return actualBuffer.length === expectedBuffer.length
    && timingSafeEqual(actualBuffer, expectedBuffer);
}

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function createApp({
  db,
  now = () => new Date(),
  authConfig = {
    username: process.env.AUTH_USERNAME,
    password: process.env.AUTH_PASSWORD,
    secret: process.env.JWT_SECRET,
  },
}) {
  if (!authConfig || typeof authConfig !== 'object') {
    throw new Error('Authentication configuration is required.');
  }
  if (
    typeof authConfig.username !== 'string'
    || !authConfig.username
    || typeof authConfig.password !== 'string'
    || !authConfig.password
    || typeof authConfig.secret !== 'string'
    || authConfig.secret.length < 32
  ) {
    throw new Error('Set AUTH_USERNAME, AUTH_PASSWORD, and a JWT_SECRET of at least 32 characters.');
  }

  const app = express();
  app.use(express.json({ limit: '10kb' }));
  app.use(cookieParser());

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many login attempts. Please try again later.' },
  });

  function cookieOptions() {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/api',
    };
  }

  function requireAuthentication(req, res, next) {
    const token = req.cookies[AUTH_COOKIE];
    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    try {
      const payload = jwt.verify(token, authConfig.secret, {
        algorithms: ['HS256'],
        issuer: TOKEN_ISSUER,
        audience: TOKEN_AUDIENCE,
      });
      req.auth = { username: payload.sub };
      next();
    } catch (_error) {
      res.clearCookie(AUTH_COOKIE, cookieOptions());
      res.status(401).json({ error: 'Session is invalid or expired. Please sign in again.' });
    }
  }

  app.post('/api/auth/login', loginLimiter, (req, res) => {
    const { username, password } = req.body || {};
    const validUsername = typeof username === 'string' && safeEqual(username, authConfig.username);
    const validPassword = typeof password === 'string' && safeEqual(password, authConfig.password);
    if (!validUsername || !validPassword) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const token = jwt.sign({ sub: authConfig.username }, authConfig.secret, {
      algorithm: 'HS256',
      expiresIn: TOKEN_LIFETIME_SECONDS,
      issuer: TOKEN_ISSUER,
      audience: TOKEN_AUDIENCE,
    });
    res.cookie(AUTH_COOKIE, token, {
      ...cookieOptions(),
      maxAge: TOKEN_LIFETIME_SECONDS * 1000,
    });
    res.json({ username: authConfig.username, expiresIn: TOKEN_LIFETIME_SECONDS });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.clearCookie(AUTH_COOKIE, cookieOptions());
    res.status(204).end();
  });

  app.get('/api/auth/session', requireAuthentication, (req, res) => {
    res.json({ authenticated: true, username: req.auth.username });
  });

  app.use('/api/orders', requireAuthentication);

  function toApiOrder(row) {
    const order = mapOrder(row);
    return { ...order, ...calculatePriority(order, now()) };
  }

  app.get('/api/orders', (_req, res, next) => {
    try {
      const orders = db.prepare(`
        SELECT id, product_name, quantity, status, due_date
        FROM orders
        ORDER BY due_date ASC, id ASC
      `).all();
      res.json(orders.map(toApiOrder));
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/orders', (req, res, next) => {
    const { productName, quantity, dueDate } = req.body || {};
    const normalizedName = typeof productName === 'string' ? productName.trim() : '';

    if (!normalizedName) {
      return res.status(400).json({ error: 'Product name is required.' });
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({ error: 'Quantity must be a positive whole number.' });
    }
    if (!isValidDate(dueDate)) {
      return res.status(400).json({ error: 'Due date must be a valid date in YYYY-MM-DD format.' });
    }

    try {
      const result = db.prepare(`
        INSERT INTO orders (product_name, quantity, due_date)
        VALUES (?, ?, ?)
      `).run(normalizedName, quantity, dueDate);
      const order = db.prepare(`
        SELECT id, product_name, quantity, status, due_date
        FROM orders WHERE id = ?
      `).get(result.lastInsertRowid);
      res.status(201).json(toApiOrder(order));
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/orders/:id', (req, res, next) => {
    const id = Number(req.params.id);
    const { status } = req.body || {};
    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ error: 'Order ID must be a positive integer.' });
    }
    if (!STATUSES.has(status)) {
      return res.status(400).json({ error: 'Status must be Pending, In Progress, or Completed.' });
    }

    try {
      const result = db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, id);
      if (result.changes === 0) {
        return res.status(404).json({ error: 'Production order not found.' });
      }
      const order = db.prepare(`
        SELECT id, product_name, quantity, status, due_date
        FROM orders WHERE id = ?
      `).get(id);
      res.json(toApiOrder(order));
    } catch (error) {
      next(error);
    }
  });

  app.use((req, res) => {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }
    if (error.type === 'entity.parse.failed' || (error instanceof SyntaxError && 'body' in error)) {
      return res.status(400).json({ error: 'Request body must be valid JSON.' });
    }
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body is too large. Maximum size is 10 KB.' });
    }
    console.error('API request failed', {
      method: req.method,
      path: req.path,
      error,
    });
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  return app;
}

module.exports = { createApp };
