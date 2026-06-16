const express = require('express');
const cors = require('cors');
const { rateLimit } = require('express-rate-limit');
const { createProxyMiddleware } = require('http-proxy-middleware');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const logger = require('../shared/logger');
const errorHandler = require('../shared/errorHandler');

const app = express();
const PORT = process.env.PORT || 3000;

// Prometheus metrics configuration
const client = require('prom-client');
const register = new client.Registry();
client.collectDefaultMetrics({ register });

const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5],
  registers: [register],
});

// Metrics middleware (placed first)
app.use((req, res, next) => {
  if (req.path === '/metrics') return next();
  const end = httpRequestDuration.startTimer();
  res.on('finish', () => {
    end({ method: req.method, route: req.path, status_code: res.statusCode });
  });
  next();
});

// Global request logger
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info('Request processed', {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      responseTimeMs: duration
    });
  });
  next();
});

// Global Rate Limiter: max 100 requests per minute per IP
const globalLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  limit: 100,
  message: { error: 'Too many requests. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(cors());
app.use(globalLimiter);

// JWT verification and forwarding middleware
const gatewayAuthMiddleware = (req, res, next) => {
  // Allow all /auth endpoints, /health check, and /metrics to pass without token checks
  if (req.path.startsWith('/auth') || req.path === '/health' || req.path === '/metrics') {
    return next();
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    // Attach user payload: { userId, email, role } to request
    req.user = decoded;
    next();
  } catch (err) {
    logger.warn('Gateway JWT verification failed', { error: err.message, path: req.path });
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }
};

// Route: Metrics
app.get('/metrics', async (req, res) => {
  try {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  } catch (err) {
    res.status(500).end(err);
  }
});

// Route: Health Check
app.get('/health', async (req, res) => {
  const services = {
    auth: process.env.AUTH_SERVICE_URL,
    movies: process.env.MOVIE_SERVICE_URL,
    shows: process.env.SHOW_SERVICE_URL,
    bookings: process.env.BOOKING_SERVICE_URL,
    payments: process.env.PAYMENT_SERVICE_URL,
    notifications: process.env.NOTIFICATION_SERVICE_URL,
  };

  const healthChecks = {};

  await Promise.all(
    Object.entries(services).map(async ([name, url]) => {
      if (!url) {
        healthChecks[name] = 'not configured';
        return;
      }
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 1000); // 1-second timeout
        const response = await fetch(`${url}/health`, { signal: controller.signal });
        clearTimeout(timeoutId);
        
        if (response.ok) {
          const data = await response.json();
          healthChecks[name] = data.status || 'ok';
        } else {
          healthChecks[name] = `error: status ${response.status}`;
        }
      } catch (err) {
        healthChecks[name] = 'offline';
      }
    })
  );

  res.status(200).json({
    gateway: 'ok',
    timestamp: new Date(),
    services: healthChecks
  });
});

// Helper configuration creator for target microservices
const createServiceProxy = (pathPrefix, targetUrl) => {
  return createProxyMiddleware({
    pathFilter: pathPrefix,
    target: targetUrl,
    changeOrigin: true,
    on: {
      proxyReq: (proxyReq, req, res) => {
        // If JWT validated successfully, enrich headers for downstream services
        if (req.user) {
          proxyReq.setHeader('X-User-Id', req.user.userId);
          proxyReq.setHeader('X-User-Email', req.user.email);
          proxyReq.setHeader('X-User-Role', req.user.role);
        }
      },
      error: (err, req, res) => {
        logger.error(`Proxy connection failure to service starting with ${pathPrefix}`, { error: err.message, target: targetUrl });
        res.status(502).json({ error: 'Bad Gateway. Downstream service might be offline.', code: 502 });
      }
    }
  });
};

// Apply auth middleware on all proxy routes (will check JWT for non-auth paths)
app.use(gatewayAuthMiddleware);

// Setup Proxy routes using pathFilter
app.use(createServiceProxy('/auth', process.env.AUTH_SERVICE_URL));
app.use(createServiceProxy('/movies', process.env.MOVIE_SERVICE_URL));
app.use(createServiceProxy('/shows', process.env.SHOW_SERVICE_URL));
app.use(createServiceProxy('/bookings', process.env.BOOKING_SERVICE_URL));
app.use(createServiceProxy('/payments', process.env.PAYMENT_SERVICE_URL));
app.use(createServiceProxy('/notifications', process.env.NOTIFICATION_SERVICE_URL));

// Global Error Handler Middleware
app.use(errorHandler);

app.listen(PORT, () => {
  logger.info(`API Gateway is running on port ${PORT}`);
});
