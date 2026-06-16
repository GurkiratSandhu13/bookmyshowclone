# Movie Catalog Service

The **Movie Catalog Service** manages the movie listings, cast details, reviews, ratings, and supports full-text search.

## Technology Stack
- **Node.js** + **Express**
- **MongoDB** (via **Mongoose**)
- **prom-client** (metrics configuration)

## Port Allocation
- `3002`

## Setup & Run

1. Ensure MongoDB is running on port `27017`.
2. Create `.env` based on `.env.example`:
   ```env
   PORT=3002
   MONGODB_URI=mongodb://127.0.0.1:27017/bms_movies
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

### 1. Direct Call Block (without headers)
```bash
curl -i -X POST http://localhost:3002/movies \
  -H "Content-Type: application/json" \
  -d '{"title":"Test Movie"}'
```
*(Should return 403 Forbidden because no `X-User-Role: admin` header was supplied)*

### 2. Create Movie (with Admin headers)
```bash
curl -X POST http://localhost:3002/movies \
  -H "Content-Type: application/json" \
  -H "X-User-Role: admin" \
  -d '{"title":"Inception","description":"A mind-bending thriller","genre":["Sci-Fi"],"language":["English"],"duration":148,"rating":8.8}'
```

### 3. List Movies
```bash
curl -X GET http://localhost:3002/movies
```

### 4. Search Movies (Text Search)
```bash
curl -X GET "http://localhost:3002/movies/search?q=mind-bending"
```
