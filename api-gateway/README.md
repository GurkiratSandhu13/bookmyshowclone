# API Gateway

The **API Gateway** acts as the single entry point for client requests, routes them to downstream services, verifies JWTs on protected endpoints, forwards user details as headers, and performs global rate limiting.

## Technology Stack
- **Node.js** + **Express**
- **http-proxy-middleware** (reverse proxying)
- **jsonwebtoken** (access token verification)
- **express-rate-limit** (rate limiting)
- **prom-client** (metrics configuration)

## Port Allocation
- `3000`

## Setup & Run

1. Create `.env` based on `.env.example`:
   ```env
   PORT=3000
   JWT_SECRET=super_secret_access_token_123
   AUTH_SERVICE_URL=http://localhost:3001
   MOVIE_SERVICE_URL=http://localhost:3002
   SHOW_SERVICE_URL=http://localhost:3003
   BOOKING_SERVICE_URL=http://localhost:3004
   PAYMENT_SERVICE_URL=http://localhost:3005
   NOTIFICATION_SERVICE_URL=http://localhost:3006
   NODE_ENV=development
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the service:
   ```bash
   npm start
   ```

## Verification

### 1. Health Check
```bash
curl -X GET http://localhost:3000/health
```

### 2. Login through Gateway
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"Test@1234"}'
```

### 3. Check Authentication Block on Gateway
```bash
curl -X GET http://localhost:3000/movies
```
*(Should return 401 Unauthorized because movies is a non-auth path and no JWT is provided)*

### 4. Check Authentication Passing on Gateway
```bash
curl -X GET http://localhost:3000/auth/me \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```
