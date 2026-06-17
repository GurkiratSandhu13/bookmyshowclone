const amqp = require('amqplib');
const logger = require('./logger');

let connection = null;
let channel = null;
let isConnecting = false;

const connect = async (retries = 5, delay = 5000) => {
  if (connection && channel) return { connection, channel };
  if (isConnecting) {
    await new Promise(resolve => setTimeout(resolve, 1000));
    return connect(retries, delay);
  }
  
  isConnecting = true;
  const rabbitmqUrl = process.env.RABBITMQ_URL || 'amqp://127.0.0.1:5672';
  
  for (let i = 1; i <= retries; i++) {
    try {
      connection = await amqp.connect(rabbitmqUrl);
      channel = await connection.createChannel();
      
      connection.on('error', (err) => {
        logger.error('RabbitMQ Connection error', { error: err.message });
        handleReconnect();
      });
      
      connection.on('close', () => {
        logger.warn('RabbitMQ Connection closed, attempting reconnect...');
        handleReconnect();
      });
      
      logger.info('RabbitMQ connected successfully');
      isConnecting = false;
      return { connection, channel };
    } catch (err) {
      logger.warn(`RabbitMQ connection attempt ${i} failed. Retrying in ${delay / 1000}s...`, { error: err.message });
      await new Promise(resolve => setTimeout(resolve, delay));
      // Exponential backoff
      delay = delay * 2;
    }
  }
  
  isConnecting = false;
  logger.error('RabbitMQ connection failed after all retries');
  throw new Error('RabbitMQ connection failed');
};

const handleReconnect = () => {
  connection = null;
  channel = null;
  connect().catch(err => logger.error('Failed to reconnect to RabbitMQ', { error: err.message }));
};

const getChannel = () => channel;

const publishToQueue = async (queue, message) => {
  try {
    if (!channel) {
      await connect();
    }
    
    let queueOptions = { durable: true };
    if (['email.send', 'sms.send', 'push.send'].includes(queue)) {
      const dlqExchange = 'dlq.exchange';
      const dlqQueueName = `${queue}.dlq`;
      
      // Ensure DLQ exchange and queue exist and are bound
      await channel.assertExchange(dlqExchange, 'direct', { durable: true });
      await channel.assertQueue(dlqQueueName, { durable: true });
      await channel.bindQueue(dlqQueueName, dlqExchange, dlqQueueName);
      
      queueOptions.arguments = {
        'x-dead-letter-exchange': dlqExchange,
        'x-dead-letter-routing-key': dlqQueueName
      };
    }
    
    // Assert queue is durable
    await channel.assertQueue(queue, queueOptions);
    
    const buffer = Buffer.from(JSON.stringify(message));
    // Send persistent message
    channel.sendToQueue(queue, buffer, { persistent: true });
    logger.info(`Message published to queue: ${queue}`);
    return true;
  } catch (err) {
    logger.error(`Failed to publish message to queue ${queue}`, { error: err.message });
    throw err;
  }
};

module.exports = {
  connect,
  getChannel,
  publishToQueue
};
