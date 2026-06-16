# Auth Service

The **Auth Service** handles user registration, authentication, token issuance (Access & Refresh JWT), and token blacklisting using Redis.

## Technology Stack
- **Node.js** + **Express**
- **PostgreSQL** (via raw queries using `pg`)
- **Redis** (for blacklisting refresh tokens)
- **bcryptjs** (password hashing)
- **jsonwebtoken** (JWT token signing & verification)
- **prom-client** (metrics configuration)

## Port Allocation
- `3001`

## Setup & Run

1. Ensure the PostgreSQL database `bms_auth` is created and running.
2. Ensure Redis is running on port `6379`.
3. Create `.env` based on `.env.example`:
   ```env
   PORT=3001
   DATABASE_URL=postgresql://postgres:password@localhost:5432/bms_auth
   JWT_SECRET=super_secret_access_token_123
   JWT_REFRESH_SECRET=super_secret_refresh_token_456
   REDIS_URL=redis://localhost:6379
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

### 1. Register User
```bash
curl -X POST http://localhost:3001/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@test.com","password":"Test@1234"}'
```

### 2. Login User
```bash
curl -X POST http://localhost:3001/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"Test@1234"}'
```

### 3. Fetch current user (Me)
```bash
curl -X GET http://localhost:3001/auth/me \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

### 4. Refresh Token
```bash
curl -X POST http://localhost:3001/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{"refreshToken":"<REFRESH_TOKEN>"}'
```

### 5. Logout User
```bash
curl -X POST http://localhost:3001/auth/logout \
  -H "Content-Type: application/json" \
  -d '{"refreshToken":"<REFRESH_TOKEN>"}'
```
