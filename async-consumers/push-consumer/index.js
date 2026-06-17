const amqp = require('amqplib');
require('dotenv').config();

const queueName = 'push.send';
const dlqQueueName = `${queueName}.dlq`;
const dlqExchange = 'dlq.exchange';

/*
================================================================================
PRODUCTION FIREBASE PUSH NOTIFICATION INTEGRATION:
To send real push notifications using Firebase Admin SDK:

1. Install Firebase Admin SDK:
   npm install firebase-admin

2. Setup Client:
   const admin = require('firebase-admin');
   const serviceAccount = require('./path/to/firebase-service-account-key.json');
   admin.initializeApp({
     credential: admin.credential.cert(serviceAccount)
   });

3. Inside the processMessage function, replace the console.log with:
   const message = {
     token: data.to, // Device token/FCM token
     notification: {
       title: data.subject || 'New Notification',
       body: data.body
     },
     data: {
       userId: data.userId || '',
       timestamp: data.timestamp || new Date().toISOString()
     }
   };
   const response = await admin.messaging().send(message);
   console.log('[PUSH WORKER] Successfully sent message:', response);
================================================================================
*/

const processMessage = async (data) => {
  // Simulate Push Notification processing
  console.log('==================================================');
  console.log(`[PUSH WORKER] Processing notification:`);
  console.log(`To:      ${data.to}`);
  console.log(`Title:   ${data.subject || 'New Notification'}`);
  console.log(`Body:    ${data.body}`);
  console.log(`User ID: ${data.userId}`);
  console.log(`Time:    ${data.timestamp}`);
  console.log('==================================================');
};

const startConsuming = async (channel) => {
  channel.consume(queueName, async (msg) => {
    if (!msg) return;
    try {
      const data = JSON.parse(msg.content.toString());
      
      // Process the message payload
      await processMessage(data);
      
      // Acknowledge the message upon success
      channel.ack(msg);
    } catch (err) {
      console.error('[PUSH WORKER] Processing failed:', err.message);
      // Negative acknowledgement: requeue is set to false, sending it to the DLQ (push.send.dlq)
      channel.nack(msg, false, false);
    }
  }, { noAck: false });
};

const connectWithRetry = async (retries = 5, delay = 5000) => {
  const rabbitmqUrl = process.env.RABBITMQ_URL || 'amqp://127.0.0.1:5672';
  for (let i = 1; i <= retries; i++) {
    try {
      console.log(`[PUSH WORKER] Connecting to RabbitMQ (attempt ${i})...`);
      const connection = await amqp.connect(rabbitmqUrl);
      const channel = await connection.createChannel();
      
      connection.on('error', (err) => {
        console.error('[PUSH WORKER] Connection error:', err.message);
        setTimeout(() => connectWithRetry(), 5000);
      });
      
      connection.on('close', () => {
        console.warn('[PUSH WORKER] Connection closed, attempting reconnect...');
        setTimeout(() => connectWithRetry(), 5000);
      });
      
      console.log('[PUSH WORKER] RabbitMQ connected successfully');
      
      // Setup Dead Letter Exchange and Queue
      await channel.assertExchange(dlqExchange, 'direct', { durable: true });
      await channel.assertQueue(dlqQueueName, { durable: true });
      await channel.bindQueue(dlqQueueName, dlqExchange, dlqQueueName);
      
      // Setup main queue linked to DLQ
      await channel.assertQueue(queueName, {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': dlqExchange,
          'x-dead-letter-routing-key': dlqQueueName
        }
      });
      
      // Prefetch 1 message to throttle worker speed
      await channel.prefetch(1);
      
      // Start listening for messages
      await startConsuming(channel);
      return;
    } catch (err) {
      console.error(`[PUSH WORKER] Connection attempt ${i} failed:`, err.message);
      if (i === retries) {
        console.error('[PUSH WORKER] Max retries reached. Exiting.');
        process.exit(1);
      }
      console.log(`[PUSH WORKER] Retrying in ${delay / 1000}s...`);
      await new Promise(resolve => setTimeout(resolve, delay));
      delay *= 2;
    }
  }
};

connectWithRetry();
