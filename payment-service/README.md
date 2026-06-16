# Payment Service

The **Payment Service** handles payment records, processes payments internally via verification simulations, triggers refunds, and publishes success logs to RabbitMQ. It includes a design description showing exactly how to wire up the production-grade Razorpay API.

## Technology Stack
- **Node.js** + **Express**
- **PostgreSQL** (via **pg** pool connection, sharing the `bms_booking_payment` database)
- **amqplib** (RabbitMQ event broker)
- **prom-client** (metrics configuration)

## Port Allocation
- `3005`

## Setup & Run

1. Ensure PostgreSQL is running and database `bms_booking_payment` is created.
2. Ensure RabbitMQ is running on port `5672`.
3. Create `.env` based on `.env.example`:
   ```env
   PORT=3005
   DATABASE_URL=postgresql://postgres:password@127.0.0.1:5432/bms_booking_payment
   RABBITMQ_URL=amqp://127.0.0.1:5672
   NODE_ENV=development
   ```
4. Install dependencies:
   ```bash
   npm install
   ```
5. Start the service:
   ```bash
   npm start
   ```

## Verification

### 1. Initiate Payment
```bash
curl -X POST http://localhost:3005/payments/initiate \
  -H "Content-Type: application/json" \
  -d '{"bookingId":"96a82d46-796f-4097-aeb5-3284200633de","userId":"2e5381f2-7932-4b35-bb5a-ae0ce9be133b","amount":700}'
```
*(Returns `{ paymentId, amount }`)*

### 2. Verify Payment (90% success rate simulation)
```bash
curl -X POST http://localhost:3005/payments/verify \
  -H "Content-Type: application/json" \
  -d '{"paymentId":"<PAYMENT_ID>"}'
```
*(Returns `{ status: "success", gatewayTransactionId }` or `{ status: "failed" }`)*
