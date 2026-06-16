const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
require('dotenv').config();

const db = require('./db');
const rabbitmq = require('../shared/rabbitmq');
const logger = require('../shared/logger');
const errorHandler = require('../shared/errorHandler');

const app = express();
const PORT = process.env.PORT || 3005;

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
    logger.info('Request processed in Payment Service', {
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

// Initialize RabbitMQ connection
rabbitmq.connect().catch(err => {
  logger.error('Failed to connect to RabbitMQ in Payment Service on startup:', { error: err.message });
});

// Require Auth Middleware (only check X-User-Id header for the refund route)
const requireAuth = (req, res, next) => {
  const userId = req.headers['x-user-id'];
  if (!userId) {
    return res.status(401).json({ error: 'Access denied. Authenticated user required.' });
  }
  next();
};

/*
================================================================================
PRODUCTION RAZORPAY INTEGRATION NOTES:
To swap the simulation with Razorpay:

1. Install Razorpay SDK:
   npm install razorpay

2. Import and initialize SDK:
   const Razorpay = require('razorpay');
   const razorpay = new Razorpay({
     key_id: process.env.RAZORPAY_KEY_ID,
     key_secret: process.env.RAZORPAY_KEY_SECRET
   });

3. Inside POST /payments/initiate:
   Instead of just saving a pending record, create a Razorpay Order:
   try {
     const order = await razorpay.orders.create({
       amount: amount * 100, // amount in paisa (e.g. 500 INR = 50000 paisa)
       currency: currency || "INR",
       receipt: `receipt_order_${bookingId}`,
       payment_capture: 1 // Auto-capture payments
     });
     
     // Save order.id as the gateway_transaction_id in PostgreSQL
     const insertQuery = 'INSERT INTO payments ... VALUES (..., order.id, ...)'
     
     // Return order.id to Booking Service so the frontend can open the Razorpay Checkout form
     return res.status(201).json({ paymentId: payment.id, gatewayOrderId: order.id, amount });
   } catch (error) {
     logger.error('Razorpay order creation failed:', error);
     throw error;
   }

4. Inside POST /payments/verify:
   Instead of a Math.random() simulation, verify the Razorpay Webhook signature:
   const crypto = require('crypto');
   
   // Webhook handler receiving events from Razorpay
   app.post('/payments/webhook', (req, res) => {
     const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
     const signature = req.headers['x-razorpay-signature'];
     
     const shasum = crypto.createHmac('sha256', secret);
     shasum.update(JSON.stringify(req.body));
     const digest = shasum.digest('hex');
     
     if (signature === digest) {
       // Signature verified! Process the event:
       const event = req.body.event;
       if (event === 'payment.captured') {
         const paymentEntity = req.body.payload.payment.entity;
         const orderId = paymentEntity.order_id;
         
         // 1. Find payment record by gateway_transaction_id = orderId
         // 2. Update status to 'success'
         // 3. Publish RabbitMQ payment.success event
       }
       res.json({ status: 'ok' });
     } else {
       res.status(400).send('Invalid signature');
     }
   });
================================================================================
*/

// Route: Metrics
app.get('/metrics', async (req, res) => {
  try {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  } catch (err) {
    res.status(500).end(err);
  }
});

// Route: Initiate Payment (called internally by Booking Service)
app.post('/payments/initiate', async (req, res, next) => {
  const { bookingId, userId, amount, currency, paymentMethod } = req.body;
  if (!bookingId || !userId || !amount) {
    return res.status(400).json({ error: 'bookingId, userId and amount are required.' });
  }

  try {
    const insertQuery = `
      INSERT INTO payments (booking_id, user_id, amount, currency, status, payment_method)
      VALUES ($1, $2, $3, $4, 'pending', $5)
      RETURNING id, booking_id, user_id, amount::float as amount, currency, status, payment_method, created_at;
    `;
    const result = await db.query(insertQuery, [
      bookingId,
      userId,
      amount,
      currency || 'INR',
      paymentMethod || 'card'
    ]);
    const payment = result.rows[0];

    logger.info('Payment initiated', { paymentId: payment.id, bookingId });
    return res.status(201).json({ paymentId: payment.id, amount: payment.amount });
  } catch (err) {
    next(err);
  }
});

// Route: Verify Payment (called internally by Booking Service, simulates 90% success rate)
app.post('/payments/verify', async (req, res, next) => {
  const { paymentId } = req.body;
  if (!paymentId) {
    return res.status(400).json({ error: 'paymentId is required.' });
  }

  try {
    const dbResult = await db.query('SELECT * FROM payments WHERE id = $1', [paymentId]);
    if (dbResult.rows.length === 0) {
      return res.status(404).json({ error: 'Payment record not found' });
    }

    const payment = dbResult.rows[0];
    if (payment.status !== 'pending') {
      return res.status(400).json({ error: `Payment already processed. Current status: ${payment.status}` });
    }

    // Simulate 90% success rate
    const isSuccess = Math.random() > 0.1;

    if (isSuccess) {
      const gatewayTxId = `tx_${uuidv4()}`;
      const updateQuery = `
        UPDATE payments
        SET status = 'success', gateway_transaction_id = $1, updated_at = NOW()
        WHERE id = $2
        RETURNING id, booking_id, user_id, amount::float as amount, status, gateway_transaction_id;
      `;
      const updateRes = await db.query(updateQuery, [gatewayTxId, paymentId]);
      const updatedPayment = updateRes.rows[0];

      // Publish event to RabbitMQ
      const successEvent = {
        paymentId: updatedPayment.id,
        bookingId: updatedPayment.booking_id,
        userId: updatedPayment.user_id,
        amount: updatedPayment.amount
      };

      rabbitmq.publishToQueue('payment.success', successEvent).catch(err => {
        logger.error('Failed to publish payment.success event:', { error: err.message });
      });

      logger.info('Payment successful and verified', { paymentId, gatewayTxId });
      return res.status(200).json({ status: 'success', gatewayTransactionId: gatewayTxId });
    } else {
      const updateQuery = `
        UPDATE payments
        SET status = 'failed', updated_at = NOW()
        WHERE id = $1
        RETURNING id, booking_id, status;
      `;
      await db.query(updateQuery, [paymentId]);

      logger.warn('Payment failed during verification simulation', { paymentId });
      return res.status(200).json({ status: 'failed' });
    }
  } catch (err) {
    next(err);
  }
});

// Route: Get Payment Status
app.get('/payments/:id', async (req, res, next) => {
  try {
    const dbResult = await db.query('SELECT id, booking_id, user_id, amount::float as amount, currency, status, payment_method, gateway_transaction_id, created_at, updated_at FROM payments WHERE id = $1', [req.params.id]);
    if (dbResult.rows.length === 0) {
      return res.status(404).json({ error: 'Payment not found' });
    }
    return res.status(200).json(dbResult.rows[0]);
  } catch (err) {
    next(err);
  }
});

// Route: Refund Payment (requires requireAuth check, validated against user ownership)
app.post('/payments/:id/refund', requireAuth, async (req, res, next) => {
  const paymentId = req.params.id;
  const userId = req.headers['x-user-id'];

  try {
    const dbResult = await db.query('SELECT * FROM payments WHERE id = $1', [paymentId]);
    if (dbResult.rows.length === 0) {
      return res.status(404).json({ error: 'Payment not found' });
    }

    const payment = dbResult.rows[0];

    // Verify ownership
    if (payment.user_id !== userId) {
      return res.status(403).json({ error: 'Access denied. You do not own this payment.' });
    }

    if (payment.status !== 'success') {
      return res.status(400).json({ error: `Cannot refund a payment with status: ${payment.status}` });
    }

    const updateQuery = `
      UPDATE payments
      SET status = 'refunded', updated_at = NOW()
      WHERE id = $1
      RETURNING id, booking_id, amount::float as amount, status, updated_at;
    `;
    const updateRes = await db.query(updateQuery, [paymentId]);
    const refundedPayment = updateRes.rows[0];

    logger.info('Payment refunded successfully', { paymentId });
    return res.status(200).json(refundedPayment);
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
    logger.info(`Payment Service is running on port ${PORT}`);
  });
}).catch(err => {
  logger.error('Failed to start Payment Service due to database initialization failure', { error: err.message });
  process.exit(1);
});
