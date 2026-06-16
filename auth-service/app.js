const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
const redis = require('redis');
require('dotenv').config();

const db = require('./db');
const authMiddleware = require('./authMiddleware');
const logger = require('../shared/logger');
const errorHandler = require('../shared/errorHandler');

const app = express();
const PORT = process.env.PORT || 3001;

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

// Metrics middleware (placed before other middlewares to track all requests)
app.use((req, res, next) => {
  // Avoid tracking /metrics requests
  if (req.path === '/metrics') return next();
  const end = httpRequestDuration.startTimer();
  res.on('finish', () => {
    end({ method: req.method, route: req.path, status_code: res.statusCode });
  });
  next();
});

app.use(cors());
app.use(express.json());

// Redis client setup for blacklisting refresh tokens
const redisClient = redis.createClient({ url: process.env.REDIS_URL });
redisClient.on('error', (err) => logger.error('Redis client error in Auth Service:', { error: err.message }));

(async () => {
  try {
    await redisClient.connect();
    logger.info('Redis connected successfully in Auth Service');
  } catch (err) {
    logger.error('Failed to connect to Redis in Auth Service:', { error: err.message });
  }
})();

// Rate limiter for /auth/login: max 5 requests per IP per 15 minutes
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: { error: 'Too many login attempts. Please try again after 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Middleware to check validation results
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array().map(err => ({ field: err.path, message: err.msg })) });
  }
  next();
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

// Route: Register
app.post('/auth/register',
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').isEmail().withMessage('A valid email address is required').normalizeEmail(),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
    body('role').optional().isIn(['user', 'admin']).withMessage('Invalid role'),
  ],
  validate,
  async (req, res, next) => {
    const { name, email, password, role } = req.body;
    try {
      // Check if user already exists
      const existingUser = await db.query('SELECT id FROM users WHERE email = $1', [email]);
      if (existingUser.rows.length > 0) {
        return res.status(400).json({ error: 'Email is already registered' });
      }

      // Hash password (rounds: 12)
      const saltRounds = 12;
      const passwordHash = await bcrypt.hash(password, saltRounds);

      // Insert new user
      const result = await db.query(
        'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role, created_at',
        [name, email, passwordHash, role || 'user']
      );

      const user = result.rows[0];

      // Sign tokens
      const accessToken = jwt.sign(
        { userId: user.id, email: user.email, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: '15m' }
      );
      const refreshToken = jwt.sign(
        { userId: user.id, email: user.email, role: user.role },
        process.env.JWT_REFRESH_SECRET,
        { expiresIn: '7d' }
      );

      logger.info('User registered successfully', { userId: user.id, email: user.email });
      return res.status(201).json({
        accessToken,
        refreshToken,
        user
      });
    } catch (err) {
      next(err);
    }
  }
);

// Route: Login
app.post('/auth/login',
  loginLimiter,
  [
    body('email').isEmail().withMessage('A valid email address is required').normalizeEmail(),
    body('password').notEmpty().withMessage('Password is required')
  ],
  validate,
  async (req, res, next) => {
    const { email, password } = req.body;
    try {
      const result = await db.query('SELECT * FROM users WHERE email = $1', [email]);
      if (result.rows.length === 0) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      const user = result.rows[0];

      // Verify bcrypt password hash
      const isMatch = await bcrypt.compare(password, user.password_hash);
      if (!isMatch) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      // Sign tokens
      const accessToken = jwt.sign(
        { userId: user.id, email: user.email, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: '15m' }
      );
      const refreshToken = jwt.sign(
        { userId: user.id, email: user.email, role: user.role },
        process.env.JWT_REFRESH_SECRET,
        { expiresIn: '7d' }
      );

      logger.info('User logged in successfully', { userId: user.id });
      return res.status(200).json({
        accessToken,
        refreshToken,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          created_at: user.created_at
        }
      });
    } catch (err) {
      next(err);
    }
  }
);

// Route: Refresh Token
app.post('/auth/refresh',
  [
    body('refreshToken').notEmpty().withMessage('Refresh token is required')
  ],
  validate,
  async (req, res, next) => {
    const { refreshToken } = req.body;
    try {
      // 1. Check if token is blacklisted in Redis
      const isBlacklisted = await redisClient.get(`blacklist:${refreshToken}`);
      if (isBlacklisted) {
        return res.status(401).json({ error: 'Token has been blacklisted/logged out' });
      }

      // 2. Verify token
      const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

      // 3. Generate new access token
      const accessToken = jwt.sign(
        { userId: decoded.userId, email: decoded.email, role: decoded.role },
        process.env.JWT_SECRET,
        { expiresIn: '15m' }
      );

      return res.status(200).json({ accessToken });
    } catch (err) {
      logger.warn('Refresh token verification failed', { error: err.message });
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }
  }
);

// Route: Logout (Blacklist token)
app.post('/auth/logout',
  [
    body('refreshToken').notEmpty().withMessage('Refresh token is required')
  ],
  validate,
  async (req, res, next) => {
    const { refreshToken } = req.body;
    try {
      // Decode or verify to check the expiration (so we blacklist it only for its remaining lifetime)
      let ttl = 7 * 24 * 3600; // Default: 7 days in seconds
      try {
        const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
        const nowSec = Math.floor(Date.now() / 1000);
        if (decoded.exp && decoded.exp > nowSec) {
          ttl = decoded.exp - nowSec;
        }
      } catch (err) {
        // Even if token verification fails (e.g. signature error), we still blacklist it using default TTL
      }

      // Add to Redis blacklist
      await redisClient.set(`blacklist:${refreshToken}`, 'true', { EX: ttl });

      logger.info('User logged out / Refresh token blacklisted');
      return res.status(200).json({ message: 'Logged out successfully' });
    } catch (err) {
      next(err);
    }
  }
);

// Route: Me (Protected)
app.get('/auth/me', authMiddleware, async (req, res, next) => {
  try {
    const result = await db.query(
      'SELECT id, name, email, role, created_at FROM users WHERE id = $1',
      [req.user.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User no longer exists' });
    }

    return res.status(200).json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date() });
});

// Catch-all route handler for 404
app.use((req, res, next) => {
  const err = new Error('Not Found');
  err.status = 404;
  next(err);
});

// Global Error Middleware
app.use(errorHandler);

// Initialize DB and start listening
db.initDb().then(() => {
  app.listen(PORT, () => {
    logger.info(`Auth Service is running on port ${PORT}`);
  });
}).catch(err => {
  logger.error('Failed to start Auth Service due to database initialization failure', { error: err.message });
  process.exit(1);
});
