# Booking Service

The **Booking Service** coordinates seat locking in Redis (durable, atomic, conflict-checked) and confirmed bookings in PostgreSQL (pending/confirmed states). It calls the Show Service and Payment Service internally, publishes messages to RabbitMQ, and keeps seat states in sync.

## Technology Stack
- **Node.js** + **Express**
- **PostgreSQL** (via **pg** pool connection)
- **Redis** (durable seat locks with TTL 600s)
- **amqplib** (RabbitMQ event broker)
- **axios** (internal microservices HTTP communication)
- **prom-client** (metrics configuration)

## Port Allocation
- `3004`

## Setup & Run

1. Ensure PostgreSQL is running and database `bms_booking_payment` is created.
2. Ensure Redis is running on port `6379`.
3. Ensure RabbitMQ is running on port `5672`.
4. Create `.env` based on `.env.example`:
   ```env
   PORT=3004
   DATABASE_URL=postgresql://postgres:password@127.0.0.1:5432/bms_booking_payment
   REDIS_URL=redis://127.0.0.1:6379
   RABBITMQ_URL=amqp://127.0.0.1:5672
   SHOW_SERVICE_URL=http://127.0.0.1:3003
   PAYMENT_SERVICE_URL=http://127.0.0.1:3005
   NODE_ENV=development
   ```
5. Install dependencies:
   ```bash
   npm install
   ```
6. Start the service:
   ```bash
   npm start
   ```

## Verification

### 1. Lock Seats
```bash
curl -X POST http://localhost:3004/bookings/lock-seats \
  -H "Content-Type: application/json" \
  -H "X-User-Id: 2e5381f2-7932-4b35-bb5a-ae0ce9be133b" \
  -d '{"showId":"6a310c29763e1a42814a8566","seats":["A1","A2"]}'
```
*(Returns `{ lockToken, expiresIn }`)*

### 2. Lock Seats Conflict (409 Conflict)
Run the same curl command again. It should return a 409 Conflict:
```json
{
  "error": "Some seats are already locked",
  "locked": ["A1", "A2"]
}
```
