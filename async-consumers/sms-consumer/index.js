const amqp = require('amqplib');
require('dotenv').config();

const queueName = 'sms.send';
const dlqQueueName = `${queueName}.dlq`;
const dlqExchange = 'dlq.exchange';

/*
================================================================================
PRODUCTION TWILIO INTEGRATION:
To send real SMS using Twilio:

1. Install Twilio:
   npm install twilio

2. Setup Client:
   const twilio = require('twilio');
   const client = new twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);

3. Inside the processMessage function, replace the console.log with:
   await client.messages.create({
     body: data.body,
     to: data.to, // User's phone number
     from: process.env.TWILIO_PHONE_NUMBER // Your Twilio phone number
   });
================================================================================
*/

const processMessage = async (data) => {
  // Simulate SMS processing
  console.log('==================================================');
  console.log(`[SMS WORKER] Processing notification:`);
  console.log(`To:      ${data.to}`);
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
      console.error('[SMS WORKER] Processing failed:', err.message);
      // Negative acknowledgement: requeue is set to false, sending it to the DLQ (sms.send.dlq)
      channel.nack(msg, false, false);
    }
  }, { noAck: false });
};

const connectWithRetry = async (retries = 5, delay = 5000) => {
  const rabbitmqUrl = process.env.RABBITMQ_URL || 'amqp://127.0.0.1:5672';
  for (let i = 1; i <= retries; i++) {
    try {
      console.log(`[SMS WORKER] Connecting to RabbitMQ (attempt ${i})...`);
      const connection = await amqp.connect(rabbitmqUrl);
      const channel = await connection.createChannel();
      
      connection.on('error', (err) => {
        console.error('[SMS WORKER] Connection error:', err.message);
        setTimeout(() => connectWithRetry(), 5000);
      });
      
      connection.on('close', () => {
        console.warn('[SMS WORKER] Connection closed, attempting reconnect...');
        setTimeout(() => connectWithRetry(), 5000);
      });
      
      console.log('[SMS WORKER] RabbitMQ connected successfully');
      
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
      console.error(`[SMS WORKER] Connection attempt ${i} failed:`, err.message);
      if (i === retries) {
        console.error('[SMS WORKER] Max retries reached. Exiting.');
        process.exit(1);
      }
      console.log(`[SMS WORKER] Retrying in ${delay / 1000}s...`);
      await new Promise(resolve => setTimeout(resolve, delay));
      delay *= 2;
    }
  }
};

connectWithRetry();
