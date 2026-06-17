# SMS Consumer

This is a standalone Node.js background worker that consumes SMS notifications from the RabbitMQ `sms.send` queue and processes them (mocked in development, with instructions for production Twilio integration).

## Design Features
- **Dead Letter Queue (DLQ):** Programmatic direct exchange (`dlq.exchange`) binding to `sms.send.dlq` for handling failures.
- **Manual Acknowledgement:** Only acknowledges messages (`channel.ack()`) after successful processing, and sends negative acknowledgements (`channel.nack()`) to routing messages to the DLQ on failure.
- **Prefetch Limit:** Throttles execution rate with `prefetch(1)`.
- **Robust Reconnection:** Implements exponential backoff reconnection logic (up to 5 retries, starting at 5s delay and doubling) to survive RabbitMQ transient drops.

## Getting Started

1. Copy `.env.example` to `.env` (it specifies `RABBITMQ_URL`).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the worker:
   ```bash
   npm start
   ```
