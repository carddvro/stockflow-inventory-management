// Builds and configures the Express application (without starting the
// listener) so that it can be imported both by server.js and by the tests.
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const config = require('./config');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

// Render/Railway run the app behind a reverse proxy that terminates TLS.
// Trusting the proxy lets express-rate-limit see the real client IP.
app.set('trust proxy', 1);
app.disable('x-powered-by');

// ---- Security headers ----
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://cdn.jsdelivr.net'],
        styleSrc: ["'self'", 'https://cdn.jsdelivr.net', "'unsafe-inline'"],
        fontSrc: ["'self'", 'https://cdn.jsdelivr.net', 'data:'],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  }),
);

// ---- CORS ----
// The frontend is served from the same origin as the API, so browsers only
// need same-origin access. Browsers still send an Origin header on POST/PUT/
// DELETE even for same-origin requests, so the server's own origin is always
// accepted. Extra origins (e.g. a separately hosted client) can be
// whitelisted through CORS_ORIGINS; everything else is rejected.
app.use(
  cors((req, callback) => {
    const origin = req.header('Origin');
    const ownOrigin = `${req.protocol}://${req.get('host')}`;
    const allowed = !origin || origin === ownOrigin || config.corsOrigins.includes(origin);
    if (!allowed) return callback(new Error(`Origin ${origin} not allowed by CORS`));
    return callback(null, {
      origin: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      maxAge: 600,
    });
  }),
);

// ---- Body parsing with size limits ----
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));

// ---- Request logging ----
if (!config.isTest) {
  app.use(morgan(config.isProduction ? 'combined' : 'dev'));
}

// ---- Rate limiting ----
// General limit for the API, and a much stricter one for login/registration
// to slow down credential-stuffing and brute-force attacks.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { status: 429, message: 'Too many requests, please try again later' } },
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.isTest ? 1000 : 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { status: 429, message: 'Too many login attempts, please wait 15 minutes' } },
});
app.use('/api', apiLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// ---- Health check (used by Docker/Render) ----
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', env: config.env, time: new Date().toISOString() });
});

// ---- API routes ----
app.use('/api', routes);

// ---- Static frontend ----
const publicDir = path.join(__dirname, '..', 'public');
// HTML, CSS and JS are revalidated on every load ("no-cache" + ETag, a cheap
// 304 when unchanged) so a redeploy is picked up immediately. Images rarely
// change and may be cached for a day.
app.use(
  express.static(publicDir, {
    setHeaders: (res, filePath) => {
      if (/\.(html|css|js)$/.test(filePath)) {
        res.setHeader('Cache-Control', 'no-cache');
      } else if (config.isProduction) {
        res.setHeader('Cache-Control', 'public, max-age=86400');
      }
    },
  }),
);

// ---- 404 + error handling ----
app.use('/api', notFound);
app.use((req, res) => {
  res.status(404).sendFile(path.join(publicDir, '404.html'));
});
app.use(errorHandler);

module.exports = app;
