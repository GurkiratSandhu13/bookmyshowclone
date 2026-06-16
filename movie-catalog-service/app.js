const express = require('express');
const cors = require('cors');
require('dotenv').config();

const db = require('./db');
const Movie = require('./models/Movie');
const logger = require('../shared/logger');
const errorHandler = require('../shared/errorHandler');

const app = express();
const PORT = process.env.PORT || 3002;

// Prometheus metrics configuration
const client = require('prom-client');
const register = new client.Registry();
client.collectDefaultMetrics({ register });

const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5],
  registers: [register],
});

// Metrics middleware
app.use((req, res, next) => {
  if (req.path === '/metrics') return next();
  const end = httpRequestDuration.startTimer();
  res.on('finish', () => {
    end({ method: req.method, route: req.path, status_code: res.statusCode });
  });
  next();
});

// Global request logger
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info('Request processed in Movie Service', {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      responseTimeMs: duration
    });
  });
  next();
});

app.use(cors());
app.use(express.json());

// Auth & Admin Middleware (Header-based checking only, no JWT validation)
const requireAdmin = (req, res, next) => {
  const role = req.headers['x-user-role'];
  if (role !== 'admin') {
    return res.status(403).json({ error: 'Access denied. Administrator privileges required.' });
  }
  next();
};

const requireAuth = (req, res, next) => {
  const userId = req.headers['x-user-id'];
  if (!userId) {
    return res.status(401).json({ error: 'Access denied. Authenticated user required.' });
  }
  next();
};

// Route: Metrics
app.get('/metrics', async (req, res) => {
  try {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  } catch (err) {
    res.status(500).end(err);
  }
});

// Route: List Movies (supports filter, pagination, excludes soft-deleted)
app.get('/movies', async (req, res, next) => {
  const { genre, language, page = 1, limit = 20 } = req.query;
  const query = { isDeleted: false };
  if (genre) query.genre = genre;
  if (language) query.language = language;

  try {
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const movies = await Movie.find(query).skip(skip).limit(parseInt(limit)).sort({ createdAt: -1 });
    const total = await Movie.countDocuments(query);
    
    return res.status(200).json({
      movies,
      total,
      page: parseInt(page),
      limit: parseInt(limit)
    });
  } catch (err) {
    next(err);
  }
});

// Route: Text search on Title and Description
app.get('/movies/search', async (req, res, next) => {
  const { q, page = 1, limit = 20 } = req.query;
  if (!q) {
    return res.status(400).json({ error: 'Query parameter "q" is required for search.' });
  }

  try {
    const query = { $text: { $search: q }, isDeleted: false };
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Find and sort by text relevance score
    const movies = await Movie.find(query, { score: { $meta: 'textScore' } })
      .sort({ score: { $meta: 'textScore' } })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Movie.countDocuments(query);

    return res.status(200).json({
      movies,
      total,
      page: parseInt(page),
      limit: parseInt(limit)
    });
  } catch (err) {
    next(err);
  }
});

// Route: Single Movie Details
app.get('/movies/:id', async (req, res, next) => {
  try {
    const movie = await Movie.findOne({ _id: req.params.id, isDeleted: false });
    if (!movie) {
      return res.status(404).json({ error: 'Movie not found' });
    }
    return res.status(200).json(movie);
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid Movie ID format' });
    }
    next(err);
  }
});

// Route: Create Movie (Admin only)
app.post('/movies', requireAdmin, async (req, res, next) => {
  try {
    const movie = new Movie(req.body);
    await movie.save();
    logger.info('Movie created successfully', { movieId: movie._id, title: movie.title });
    return res.status(201).json(movie);
  } catch (err) {
    next(err);
  }
});

// Route: Update Movie (Admin only)
app.put('/movies/:id', requireAdmin, async (req, res, next) => {
  try {
    const movie = await Movie.findOneAndUpdate(
      { _id: req.params.id, isDeleted: false },
      req.body,
      { new: true, runValidators: true }
    );
    if (!movie) {
      return res.status(404).json({ error: 'Movie not found' });
    }
    logger.info('Movie updated successfully', { movieId: movie._id });
    return res.status(200).json(movie);
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid Movie ID format' });
    }
    next(err);
  }
});

// Route: Soft Delete Movie (Admin only)
app.delete('/movies/:id', requireAdmin, async (req, res, next) => {
  try {
    const movie = await Movie.findOneAndUpdate(
      { _id: req.params.id, isDeleted: false },
      { isDeleted: true },
      { new: true }
    );
    if (!movie) {
      return res.status(404).json({ error: 'Movie not found' });
    }
    logger.info('Movie soft deleted successfully', { movieId: movie._id });
    return res.status(200).json({ message: 'Movie soft-deleted successfully' });
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid Movie ID format' });
    }
    next(err);
  }
});

// Route: Paginated Reviews
app.get('/movies/:id/reviews', async (req, res, next) => {
  try {
    const movie = await Movie.findOne({ _id: req.params.id, isDeleted: false });
    if (!movie) {
      return res.status(404).json({ error: 'Movie not found' });
    }

    const { page = 1, limit = 10 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Fetch sliced reviews using MongoDB projection
    const movieWithSlicedReviews = await Movie.findOne(
      { _id: req.params.id, isDeleted: false },
      { reviews: { $slice: [skip, parseInt(limit)] } }
    );

    return res.status(200).json({
      reviews: movieWithSlicedReviews.reviews,
      total: movie.reviews.length,
      page: parseInt(page),
      limit: parseInt(limit)
    });
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid Movie ID format' });
    }
    next(err);
  }
});

// Route: Add Review (Authenticated User only)
app.post('/movies/:id/reviews', requireAuth, async (req, res, next) => {
  const { rating, comment, userName } = req.body;
  if (rating === undefined || !comment) {
    return res.status(400).json({ error: 'Rating and comment are required.' });
  }

  const userId = req.headers['x-user-id'];
  const userEmail = req.headers['x-user-email'] || 'anonymous';
  const resolvedUserName = userName || userEmail.split('@')[0];

  try {
    const movie = await Movie.findOne({ _id: req.params.id, isDeleted: false });
    if (!movie) {
      return res.status(404).json({ error: 'Movie not found' });
    }

    const newReview = {
      userId,
      userName: resolvedUserName,
      rating: parseFloat(rating),
      comment,
      createdAt: new Date()
    };

    movie.reviews.push(newReview);

    // Re-calculate average movie rating
    const totalRating = movie.reviews.reduce((acc, rev) => acc + rev.rating, 0);
    movie.rating = parseFloat((totalRating / movie.reviews.length).toFixed(1));

    await movie.save();
    logger.info('Review added to movie successfully', { movieId: movie._id, reviewId: newReview._id });
    return res.status(201).json(newReview);
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid Movie ID format' });
    }
    next(err);
  }
});

// Health check route
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date() });
});

// Catch-all route handler for 404
app.use((req, res, next) => {
  const err = new Error('Not Found');
  err.status = 404;
  next(err);
});

// Global Error Handler
app.use(errorHandler);

// Connect to Database and start server
db.connectDb().then(() => {
  app.listen(PORT, () => {
    logger.info(`Movie Catalog Service is running on port ${PORT}`);
  });
}).catch(err => {
  logger.error('Failed to start Movie Catalog Service due to DB connection error', { error: err.message });
  process.exit(1);
});
