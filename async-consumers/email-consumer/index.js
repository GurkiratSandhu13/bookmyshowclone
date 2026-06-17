const amqp = require('amqplib');
require('dotenv').config();

const queueName = 'email.send';
const dlqQueueName = `${queueName}.dlq`;
const dlqExchange = 'dlq.exchange';

/*
================================================================================
PRODUCTION NODEMAILER INTEGRATION:
To send real emails using Nodemailer:

1. Install Nodemailer:
   npm install nodemailer

2. Setup Transporter:
   const nodemailer = require('nodemailer');
   const transporter = nodemailer.createTransport({
     host: 'smtp.gmail.com',
     port: 465,
     secure: true,
     auth: {
       user: process.env.SMTP_USER, // e.g., your_email@gmail.com
       pass: process.env.SMTP_PASS  // your Gmail App Password
     }
   });
   
3. Inside the processMessage function, replace the console.log with:
   const mailOptions = {
     from: `"BookMyShow" <${process.env.SMTP_USER}>`,
     to: data.to,
     subject: data.subject,
     text: data.body,
     html: `<p>${data.body.replace(/\n/g, '<br>')}</p>`
   };
   await transporter.sendMail(mailOptions);
================================================================================
*/

const processMessage = async (data) => {
  // Simulate email processing
  console.log('==================================================');
  console.log(`[EMAIL WORKER] Processing notification:`);
  console.log(`To:      ${data.to}`);
  console.log(`Subject: ${data.subject}`);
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
      console.error('[EMAIL WORKER] Processing failed:', err.message);
      // Negative acknowledgement: requeue is set to false, sending it to the DLQ (email.send.dlq)
      channel.nack(msg, false, false);
    }
  }, { noAck: false });
};

const connectWithRetry = async (retries = 5, delay = 5000) => {
  const rabbitmqUrl = process.env.RABBITMQ_URL || 'amqp://127.0.0.1:5672';
  for (let i = 1; i <= retries; i++) {
    try {
      console.log(`[EMAIL WORKER] Connecting to RabbitMQ (attempt ${i})...`);
      const connection = await amqp.connect(rabbitmqUrl);
      const channel = await connection.createChannel();
      
      connection.on('error', (err) => {
        console.error('[EMAIL WORKER] Connection error:', err.message);
        setTimeout(() => connectWithRetry(), 5000);
      });
      
      connection.on('close', () => {
        console.warn('[EMAIL WORKER] Connection closed, attempting reconnect...');
        setTimeout(() => connectWithRetry(), 5000);
      });
      
      console.log('[EMAIL WORKER] RabbitMQ connected successfully');
      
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
      console.error(`[EMAIL WORKER] Connection attempt ${i} failed:`, err.message);
      if (i === retries) {
        console.error('[EMAIL WORKER] Max retries reached. Exiting.');
        process.exit(1);
      }
      console.log(`[EMAIL WORKER] Retrying in ${delay / 1000}s...`);
      await new Promise(resolve => setTimeout(resolve, delay));
      delay *= 2;
    }
  }
};

connectWithRetry();
