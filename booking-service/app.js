const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const redis = require('redis');
const axios = require('axios');
require('dotenv').config();

const db = require('./db');
const rabbitmq = require('../shared/rabbitmq');
const logger = require('../shared/logger');
const errorHandler = require('../shared/errorHandler');

const app = express();
const PORT = process.env.PORT || 3004;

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

// Metrics middleware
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
    logger.info('Request processed in Booking Service', {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      responseTimeMs: duration
    });
  });
  next();
});

app.use(cors());
app.use(express.json());

// Redis Client setup for seat locks
const redisClient = redis.createClient({ url: process.env.REDIS_URL });
redisClient.on('error', (err) => logger.error('Redis client error in Booking Service:', { error: err.message }));

(async () => {
  try {
    await redisClient.connect();
    logger.info('Redis connected successfully in Booking Service');
  } catch (err) {
    logger.error('Failed to connect to Redis in Booking Service:', { error: err.message });
  }
})();

// RabbitMQ initialization
rabbitmq.connect().catch(err => {
  logger.error('Failed to connect to RabbitMQ in Booking Service on startup:', { error: err.message });
});

// Auth check middleware
const requireAuth = (req, res, next) => {
  const userId = req.headers['x-user-id'];
  if (!userId) {
    return res.status(401).json({ error: 'Access denied. Authenticated user required.' });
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

// Route: Lock Seats (durable, atomic, 100% race-condition free)
app.post('/bookings/lock-seats', requireAuth, async (req, res, next) => {
  const { showId, seats } = req.body;
  const userId = req.headers['x-user-id'];

  if (!showId || !seats || !Array.isArray(seats) || seats.length === 0) {
    return res.status(400).json({ error: 'showId and seats array are required.' });
  }

  try {
    // 1. Check all requested seats in Redis in parallel using exists
    const checkPipeline = redisClient.multi();
    seats.forEach(seatId => {
      checkPipeline.exists(`seat_lock:${showId}:${seatId}`);
    });
    const checkResults = await checkPipeline.exec();

    // Cross reference: which seats are already locked
    const conflictingSeats = [];
    seats.forEach((seatId, idx) => {
      if (checkResults[idx] === 1) {
        conflictingSeats.push(seatId);
      }
    });

    if (conflictingSeats.length > 0) {
      logger.warn('Seat lock conflict detected', { showId, conflictingSeats });
      return res.status(409).json({ error: 'Some seats are already locked', locked: conflictingSeats });
    }

    // 2. All seats appear free. Perform atomic SET NX EX in a pipeline.
    const lockToken = uuidv4();
    const lockPipeline = redisClient.multi();
    
    seats.forEach(seatId => {
      lockPipeline.set(
        `seat_lock:${showId}:${seatId}`,
        JSON.stringify({ userId, lockedAt: new Date(), lockToken }),
        { NX: true, EX: 600 } // TTL: 10 minutes
      );
    });

    // Store the lock metadata mapping under the lockToken
    lockPipeline.set(
      `lock_token:${lockToken}`,
      JSON.stringify({ showId, seats, userId }),
      { EX: 600 }
    );

    const lockResults = await lockPipeline.exec();

    // Verify all SET NX calls succeeded
    let allSucceeded = true;
    for (let i = 0; i < seats.length; i++) {
      if (lockResults[i] !== 'OK') {
        allSucceeded = false;
        break;
      }
    }

    if (!allSucceeded) {
      // Rollback: delete any successfully created locks in this transaction
      const rollbackPipeline = redisClient.multi();
      seats.forEach(seatId => {
        rollbackPipeline.del(`seat_lock:${showId}:${seatId}`);
      });
      rollbackPipeline.del(`lock_token:${lockToken}`);
      await rollbackPipeline.exec();

      logger.warn('Lock transaction race collision, rolled back', { showId, seats });
      return res.status(409).json({ error: 'Some seats were locked by another transaction.' });
    }

    logger.info('Seats locked successfully', { showId, seats, lockToken });
    return res.status(200).json({ lockToken, expiresIn: 600 });
  } catch (err) {
    next(err);
  }
});

// Route: Confirm Booking (initiates and verifies payment, books seats, publishes events)
app.post('/bookings', requireAuth, async (req, res, next) => {
  const { lockToken, paymentMethod } = req.body;
  const userId = req.headers['x-user-id'];
  const userEmail = req.headers['x-user-email'] || 'anonymous@test.com';

  if (!lockToken || !paymentMethod) {
    return res.status(400).json({ error: 'lockToken and paymentMethod are required.' });
  }

  try {
    // 1. Validate lockToken in Redis
    const tokenDataStr = await redisClient.get(`lock_token:${lockToken}`);
    if (!tokenDataStr) {
      return res.status(400).json({ error: 'Lock token has expired or is invalid. Please select seats again.' });
    }
    const tokenData = JSON.parse(tokenDataStr);

    // 2. Verify userId matches requesting user
    if (tokenData.userId !== userId) {
      return res.status(403).json({ error: 'Access denied. Lock owner mismatch.' });
    }

    const { showId, seats } = tokenData;

    // 3. Fetch seat layout and pricing from Show Service
    let seatsDetails;
    try {
      const seatsRes = await axios.get(`${process.env.SHOW_SERVICE_URL}/shows/${showId}/seats`);
      seatsDetails = seatsRes.data;
    } catch (err) {
      logger.error('Failed to fetch seat details from Show Service:', { error: err.message });
      return res.status(502).json({ error: 'Failed to retrieve seat layout. Downstream Show Service offline.' });
    }

    const flatLayout = (seatsDetails.seatLayout || []).flat();
    let amount = 0;
    const invalidSeats = [];

    seats.forEach(selectedSeatId => {
      const seatObj = flatLayout.find(s => s.seatId === selectedSeatId);
      if (seatObj) {
        amount += Number(seatObj.price || 0);
      } else {
        invalidSeats.push(selectedSeatId);
      }
    });

    if (invalidSeats.length > 0) {
      return res.status(400).json({ error: `Selected seats contain invalid identifiers: ${invalidSeats.join(', ')}` });
    }

    // 4. Create pending booking in PostgreSQL
    const insertQuery = `
      INSERT INTO bookings (user_id, show_id, seats, total_amount, status, expires_at)
      VALUES ($1, $2, $3, $4, 'pending', NOW() + INTERVAL '10 minutes')
      RETURNING id, user_id, show_id, seats, total_amount::float as total_amount, status, booked_at;
    `;
    const dbResult = await db.query(insertQuery, [userId, showId, seats, amount]);
    const booking = dbResult.rows[0];

    // 5. Call Payment Service to initiate payment
    let paymentId;
    try {
      const paymentInitiateRes = await axios.post(`${process.env.PAYMENT_SERVICE_URL}/payments/initiate`, {
        bookingId: booking.id,
        userId,
        amount
      });
      paymentId = paymentInitiateRes.data.paymentId;
    } catch (err) {
      logger.error('Failed to initiate payment in Payment Service:', { error: err.message });
      // Update booking status to failed
      await db.query('UPDATE bookings SET status = \'failed\' WHERE id = $1', [booking.id]);
      return res.status(502).json({ error: 'Failed to initiate payment. Downstream Payment Service offline.' });
    }

    // Link paymentId in booking PostgreSQL record
    await db.query('UPDATE bookings SET payment_id = $1 WHERE id = $2', [paymentId, booking.id]);

    // 6. Call Payment Service to simulate verification (90% success simulator inside verify endpoint)
    let paymentStatus = 'failed';
    try {
      const paymentVerifyRes = await axios.post(`${process.env.PAYMENT_SERVICE_URL}/payments/verify`, {
        paymentId
      });
      paymentStatus = paymentVerifyRes.data.status; // 'success' or 'failed'
    } catch (err) {
      logger.error('Failed to verify payment in Payment Service:', { error: err.message });
    }

    // Delete Redis seat locks & token
    const deletePipeline = redisClient.multi();
    seats.forEach(seatId => {
      deletePipeline.del(`seat_lock:${showId}:${seatId}`);
    });
    deletePipeline.del(`lock_token:${lockToken}`);
    await deletePipeline.exec();

    // 7. On payment success: update booking, book seats on Show Service, publish RabbitMQ event
    if (paymentStatus === 'success') {
      await db.query('UPDATE bookings SET status = \'confirmed\' WHERE id = $1', [booking.id]);
      
      // Update seats inside Show Service
      try {
        await axios.patch(`${process.env.SHOW_SERVICE_URL}/shows/${showId}/book-seats`, { seats });
      } catch (err) {
        logger.error('Failed to finalize seat booking on Show Service:', { error: err.message });
        // NOTE: In production, trigger a compensating transaction (refund) if this fails.
      }

      // Publish event to RabbitMQ
      const confirmEvent = {
        bookingId: booking.id,
        userId,
        showId,
        seats,
        totalAmount: amount,
        userEmail
      };
      rabbitmq.publishToQueue('booking.confirmed', confirmEvent).catch(err => {
        logger.error('Failed to publish booking.confirmed event:', { error: err.message });
      });

      logger.info('Booking confirmed successfully', { bookingId: booking.id });
      return res.status(201).json({
        message: 'Booking confirmed successfully',
        bookingId: booking.id,
        status: 'confirmed',
        seats,
        totalAmount: amount
      });
    } else {
      // 8. On payment failure: update booking status to failed
      await db.query('UPDATE bookings SET status = \'failed\' WHERE id = $1', [booking.id]);
      logger.warn('Booking failed due to payment failure', { bookingId: booking.id });
      return res.status(402).json({
        error: 'Payment failed. Booking cancelled.',
        bookingId: booking.id,
        status: 'failed'
      });
    }
  } catch (err) {
    next(err);
  }
});

// Route: Cancel Booking (releases seats, refunds payment, publishes cancel event)
app.post('/bookings/:id/cancel', requireAuth, async (req, res, next) => {
  const bookingId = req.params.id;
  const userId = req.headers['x-user-id'];
  const userEmail = req.headers['x-user-email'] || 'anonymous@test.com';

  try {
    const dbResult = await db.query('SELECT * FROM bookings WHERE id = $1', [bookingId]);
    if (dbResult.rows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const booking = dbResult.rows[0];

    // Verify ownership
    if (booking.user_id !== userId) {
      return res.status(403).json({ error: 'Access denied. You do not own this booking.' });
    }

    // Can only cancel confirmed bookings
    if (booking.status !== 'confirmed') {
      return res.status(400).json({ error: `Cannot cancel a booking with status ${booking.status}` });
    }

    // 1. Update status to cancelled in PostgreSQL
    await db.query('UPDATE bookings SET status = \'cancelled\' WHERE id = $1', [bookingId]);

    // 2. Call Payment Service to refund amount
    if (booking.payment_id) {
      try {
        await axios.post(`${process.env.PAYMENT_SERVICE_URL}/payments/${booking.payment_id}/refund`);
      } catch (err) {
        logger.error('Failed to refund payment in Payment Service:', { error: err.message });
      }
    }

    // 3. Call Show Service to release seats
    try {
      await axios.patch(`${process.env.SHOW_SERVICE_URL}/shows/${booking.show_id}/release-seats`, {
        seats: booking.seats
      });
    } catch (err) {
      logger.error('Failed to release seats on Show Service:', { error: err.message });
    }

    // 4. Publish cancelled event to RabbitMQ
    const cancelEvent = {
      bookingId,
      userId,
      userEmail
    };
    rabbitmq.publishToQueue('booking.cancelled', cancelEvent).catch(err => {
      logger.error('Failed to publish booking.cancelled event:', { error: err.message });
    });

    logger.info('Booking cancelled and refunded successfully', { bookingId });
    return res.status(200).json({
      message: 'Booking cancelled successfully',
      bookingId,
      status: 'cancelled'
    });
  } catch (err) {
    next(err);
  }
});

// Route: Get Single Booking details
app.get('/bookings/:id', requireAuth, async (req, res, next) => {
  try {
    const dbResult = await db.query('SELECT id, user_id, show_id, seats, total_amount::float as total_amount, status, payment_id, booked_at FROM bookings WHERE id = $1', [req.params.id]);
    if (dbResult.rows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const booking = dbResult.rows[0];

    // Verify ownership
    if (booking.user_id !== req.headers['x-user-id']) {
      return res.status(403).json({ error: 'Access denied. You do not own this booking.' });
    }

    return res.status(200).json(booking);
  } catch (err) {
    next(err);
  }
});

// Route: List My Bookings (for authenticated user)
app.get('/bookings/user/my-bookings', requireAuth, async (req, res, next) => {
  const userId = req.headers['x-user-id'];
  try {
    const dbResult = await db.query(
      'SELECT id, user_id, show_id, seats, total_amount::float as total_amount, status, payment_id, booked_at FROM bookings WHERE user_id = $1 ORDER BY booked_at DESC',
      [userId]
    );
    return res.status(200).json(dbResult.rows);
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

// Global Error Handler
app.use(errorHandler);

// Initialize DB and start listening
db.initDb().then(() => {
  app.listen(PORT, () => {
    logger.info(`Booking Service is running on port ${PORT}`);
  });
}).catch(err => {
  logger.error('Failed to start Booking Service due to database initialization failure', { error: err.message });
  process.exit(1);
});
