const express = require('express');
const cors = require('cors');
const axios = require('axios');
require('dotenv').config();

const rabbitmq = require('../shared/rabbitmq');
const logger = require('../shared/logger');
const errorHandler = require('../shared/errorHandler');

const app = express();
const PORT = process.env.PORT || 3006;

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
    logger.info('Request processed in Notification Service', {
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

// Helper function to map notification type to queue name
const getQueueForType = (type) => {
  switch (type) {
    case 'email':
      return 'email.send';
    case 'sms':
      return 'sms.send';
    case 'push':
      return 'push.send';
    default:
      return null;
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

// Route: Send Notification (receives HTTP POST and publishes to appropriate queue)
app.post('/notifications/send', async (req, res, next) => {
  const { type, to, subject, body, userId } = req.body;

  if (!type || !to || !body) {
    return res.status(400).json({ error: 'type, to, and body are required.' });
  }

  const queue = getQueueForType(type);
  if (!queue) {
    return res.status(400).json({ error: `Invalid notification type: ${type}. Must be 'email', 'sms', or 'push'.` });
  }

  try {
    const message = {
      to,
      subject: subject || '',
      body,
      userId: userId || null,
      timestamp: new Date()
    };

    // Publish to durable RabbitMQ queue
    await rabbitmq.publishToQueue(queue, message);

    logger.info('Notification request queued', { type, to, queue });
    return res.status(200).json({ message: `Notification of type ${type} successfully queued.` });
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

// Helper function to set up internal RabbitMQ consumers
const setupConsumers = async (channel) => {
  // 1. Assert all target queues as durable
  const queues = ['booking.confirmed', 'payment.success'];
  for (const queue of queues) {
    await channel.assertQueue(queue, { durable: true });
  }

  const sendQueues = ['email.send', 'sms.send', 'push.send'];
  for (const queue of sendQueues) {
    const dlqExchange = 'dlq.exchange';
    const dlqQueueName = `${queue}.dlq`;
    await channel.assertExchange(dlqExchange, 'direct', { durable: true });
    await channel.assertQueue(dlqQueueName, { durable: true });
    await channel.bindQueue(dlqQueueName, dlqExchange, dlqQueueName);
    await channel.assertQueue(queue, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': dlqExchange,
        'x-dead-letter-routing-key': dlqQueueName
      }
    });
  }

  // 2. Consume from booking.confirmed queue
  channel.consume('booking.confirmed', async (msg) => {
    if (!msg) return;
    try {
      const data = JSON.parse(msg.content.toString());
      logger.info('Consumed booking.confirmed event internally', { bookingId: data.bookingId });

      const { bookingId, userId, showId, seats, totalAmount, userEmail } = data;

      // Automatically trigger email notification via HTTP self-call
      await axios.post(`http://127.0.0.1:${PORT}/notifications/send`, {
        type: 'email',
        to: userEmail,
        subject: `Booking Confirmed - Booking #${bookingId}`,
        body: `Hello! Your booking for show ID ${showId} has been confirmed. Seats: ${seats.join(', ')}. Total paid: INR ${totalAmount}. Thank you for choosing BookMyShow.`,
        userId
      });

      // Automatically trigger SMS notification via HTTP self-call
      await axios.post(`http://127.0.0.1:${PORT}/notifications/send`, {
        type: 'sms',
        to: '+1234567890', // Default dummy number since email is our main identifier
        subject: 'Booking Confirmed',
        body: `Booking Confirmed! Code: ${bookingId}. Seats: ${seats.join(', ')}. Amount: INR ${totalAmount}.`,
        userId
      });

      channel.ack(msg);
    } catch (err) {
      logger.error('Error handling booking.confirmed event inside Notification Service:', { error: err.message });
      // nack message and requeue
      channel.nack(msg, false, true);
    }
  });

  // 3. Consume from payment.success queue
  channel.consume('payment.success', async (msg) => {
    if (!msg) return;
    try {
      const data = JSON.parse(msg.content.toString());
      logger.info('Consumed payment.success event internally', { paymentId: data.paymentId });

      const { paymentId, bookingId, userId, amount } = data;

      // Automatically trigger push notification alert via HTTP self-call
      await axios.post(`http://127.0.0.1:${PORT}/notifications/send`, {
        type: 'push',
        to: `user_device_token_${userId}`,
        subject: 'Payment Successful',
        body: `Payment of INR ${amount} for booking #${bookingId} was successful. Transaction ID: ${paymentId}.`,
        userId
      });

      channel.ack(msg);
    } catch (err) {
      logger.error('Error handling payment.success event inside Notification Service:', { error: err.message });
      channel.nack(msg, false, true);
    }
  });

  logger.info('Internal RabbitMQ consumers successfully registered');
};

// Initialize server
rabbitmq.connect()
  .then(({ channel }) => setupConsumers(channel))
  .then(() => {
    app.listen(PORT, () => {
      logger.info(`Notification Service is running on port ${PORT}`);
    });
  })
  .catch(err => {
    logger.error('Failed to initialize Notification Service:', { error: err.message });
    process.exit(1);
  });
