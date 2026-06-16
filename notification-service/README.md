# Notification Service

The **Notification Service** acts as a central events router. It receives HTTP notification dispatch requests and publishes them into durable RabbitMQ queues (`email.send`, `sms.send`, `push.send`). It also consumes from `booking.confirmed` and `payment.success` internally, automatically triggering HTTP notifications to decouple other services.

## Technology Stack
- **Node.js** + **Express**
- **amqplib** (RabbitMQ client pool)
- **axios** (internal HTTP self-calls)
- **prom-client** (metrics configuration)

## Port Allocation
- `3006`

## Setup & Run

1. Ensure RabbitMQ is running on port `5672`.
2. Create `.env` based on `.env.example`:
   ```env
   PORT=3006
   RABBITMQ_URL=amqp://127.0.0.1:5672
   NODE_ENV=development
   ```
3. Install dependencies:
   ```bash
   npm install
   ```
4. Start the service:
   ```bash
   npm start
   ```

## Verification

### 1. Send Notification (HTTP POST)
```bash
curl -X POST http://localhost:3006/notifications/send \
  -H "Content-Type: application/json" \
  -d '{"type":"email","to":"user@test.com","subject":"Test Subject","body":"Hello World","userId":"2e5381f2-7932-4b35-bb5a-ae0ce9be133b"}'
```
*(Check RabbitMQ management console to see `email.send` queue incremented)*
