# Show Service

The **Show Service** handles theatre setup, screen assignments, show schedule creation, and checks real-time seat availability status (available, locked, or booked) by cross-referencing MongoDB with Redis seat locks.

## Technology Stack
- **Node.js** + **Express**
- **MongoDB** (via **Mongoose**)
- **Redis** (checking seat lock keys)
- **prom-client** (metrics configuration)

## Port Allocation
- `3003`

## Setup & Run

1. Ensure MongoDB is running on port `27017` and Redis is running on port `6379`.
2. Create `.env` based on `.env.example`:
   ```env
   PORT=3003
   MONGODB_URI=mongodb://127.0.0.1:27017/bms_shows
   REDIS_URL=redis://127.0.0.1:6379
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

### 1. Create Theatre (with seat layout generation)
```bash
curl -X POST http://localhost:3003/theatres \
  -H "Content-Type: application/json" \
  -H "X-User-Role: admin" \
  -d '{"name":"PVR Select CityWalk","city":"Delhi","address":"Saket","screens":[{"screenNumber":1,"totalSeats":4,"rows":2,"seatsPerRow":2}]}'
```
*(Should return the generated layout `[["A1","A2"],["B1","B2"]]`)*

### 2. Create Show
```bash
curl -X POST http://localhost:3003/shows \
  -H "Content-Type: application/json" \
  -H "X-User-Role: admin" \
  -d '{"movieId":"6a3108e464d8842b2ae3eba2","theatreId":"<THEATRE_ID>","screenNumber":1,"showDate":"2026-06-20","showTime":"18:00","language":"English","format":"IMAX","totalSeats":4,"basePrice":350}'
```

### 3. Check Seat Availability (default available)
```bash
curl -X GET http://localhost:3003/shows/<SHOW_ID>/seats
```

### 4. Check Seat Availability (with Redis locks)
- Mock a Redis seat lock key:
  ```bash
  redis-cli SET seat_lock:<SHOW_ID>:A1 "locked_by_user_id" EX 600
  ```
- Fetch seats again:
  ```bash
  curl -X GET http://localhost:3003/shows/<SHOW_ID>/seats
  ```
  *(Seat `A1` should now report status `locked`)*
