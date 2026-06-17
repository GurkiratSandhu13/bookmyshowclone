const express = require('express');
const cors = require('cors');
const redis = require('redis');
require('dotenv').config();

const db = require('./db');
const Theatre = require('./models/Theatre');
const Show = require('./models/Show');
const { generateSeatLayout } = require('./helpers/layoutHelper');
const logger = require('../shared/logger');
const errorHandler = require('../shared/errorHandler');

const app = express();
const PORT = process.env.PORT || 3003;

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
    logger.info('Request processed in Show Service', {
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

// Redis client setup for seat lock checking
const redisClient = redis.createClient({ url: process.env.REDIS_URL });
redisClient.on('error', (err) => logger.error('Redis client error in Show Service:', { error: err.message }));

(async () => {
  try {
    await redisClient.connect();
    logger.info('Redis connected successfully in Show Service');
  } catch (err) {
    logger.error('Failed to connect to Redis in Show Service:', { error: err.message });
  }
})();

// Admin check middleware (header checks only)
const requireAdmin = (req, res, next) => {
  const role = req.headers['x-user-role'];
  if (role !== 'admin') {
    return res.status(403).json({ error: 'Access denied. Administrator privileges required.' });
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

// Route: List/Filter Shows (movie, city, date)
app.get('/shows', async (req, res, next) => {
  const { movieId, city, date } = req.query;
  const query = { status: { $ne: 'cancelled' } };

  try {
    if (movieId) {
      query.movieId = movieId;
    }

    if (city) {
      // Find theatres in the target city
      const theatres = await Theatre.find({ city: new RegExp(`^${city}$`, 'i') });
      const theatreIds = theatres.map(t => t._id);
      query.theatreId = { $in: theatreIds };
    }

    if (date) {
      const startDate = new Date(date);
      startDate.setHours(0, 0, 0, 0);
      const endDate = new Date(date);
      endDate.setHours(23, 59, 59, 999);
      query.showDate = { $gte: startDate, $lte: endDate };
    }

    const shows = await Show.find(query).populate('theatreId').sort({ showTime: 1 });
    return res.status(200).json(shows);
  } catch (err) {
    next(err);
  }
});

// Route: Single Show details
app.get('/shows/:id', async (req, res, next) => {
  try {
    const show = await Show.findById(req.params.id).populate('theatreId');
    if (!show) {
      return res.status(404).json({ error: 'Show not found' });
    }
    return res.status(200).json(show);
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid Show ID format' });
    }
    next(err);
  }
});

// Route: Show seat availability, cross-referencing booked seats (MongoDB) and locked seats (Redis)
app.get('/shows/:id/seats', async (req, res, next) => {
  try {
    const show = await Show.findById(req.params.id);
    if (!show) {
      return res.status(404).json({ error: 'Show not found' });
    }

    const theatre = await Theatre.findById(show.theatreId);
    if (!theatre) {
      return res.status(404).json({ error: 'Theatre not found' });
    }

    const screen = theatre.screens.find(s => s.screenNumber === show.screenNumber);
    if (!screen) {
      return res.status(404).json({ error: 'Screen not found on theatre' });
    }

    // Flatten seat layout to query Redis in one transaction
    const flatSeats = screen.seatLayout.flat();
    const pipeline = redisClient.multi();
    
    flatSeats.forEach(seat => {
      pipeline.exists(`seat_lock:${show._id}:${seat.seatId}`);
    });
    
    const existsResults = await pipeline.exec();

    // Map the 2D layout with statuses: available, booked, locked, plus tier and price
    let seatIndex = 0;
    const mappedLayout = screen.seatLayout.map(row => {
      return row.map(seat => {
        let status = 'available';
        
        if (show.bookedSeats.includes(seat.seatId)) {
          status = 'booked';
        } else if (existsResults[seatIndex] === 1) {
          status = 'locked';
        }
        
        const seatTier = seat.tier || 'normal';
        const baseNormalPrice = show.tierPricing?.normal || 200;
        let price = (show.tierPricing && typeof show.tierPricing[seatTier] === 'number')
          ? show.tierPricing[seatTier]
          : baseNormalPrice;
        
        if (price === 0) {
          price = baseNormalPrice;
        }

        seatIndex++;
        return { 
          seatId: seat.seatId, 
          status, 
          tier: seatTier,
          price 
        };
      });
    });

    const finalTierPricing = {
      normal: show.tierPricing?.normal || 200,
      executive: show.tierPricing?.executive || show.tierPricing?.normal || 200,
      prime: show.tierPricing?.prime || show.tierPricing?.normal || 200,
      recliner: show.tierPricing?.recliner || show.tierPricing?.normal || 200
    };

    return res.status(200).json({
      showId: show._id,
      movieId: show.movieId,
      theatreName: theatre.name,
      screenNumber: show.screenNumber,
      tierPricing: finalTierPricing,
      bookedSeats: show.bookedSeats,
      seatLayout: mappedLayout
    });
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid Show ID format' });
    }
    next(err);
  }
});

// Route: Create Show (Admin only)
app.post('/shows', requireAdmin, async (req, res, next) => {
  const { movieId, theatreId, screenNumber, showDate, showTime, language, format, totalSeats, tierPricing, basePrice } = req.body;
  try {
    // Check if theatre exists and contains specified screen
    const theatre = await Theatre.findById(theatreId);
    if (!theatre) {
      return res.status(404).json({ error: 'Theatre not found' });
    }
    
    const screen = theatre.screens.find(s => s.screenNumber === screenNumber);
    if (!screen) {
      return res.status(404).json({ error: `Screen ${screenNumber} not found on theatre` });
    }

    const finalTierPricing = tierPricing || { normal: basePrice || 200 };

    const show = new Show({
      movieId,
      theatreId,
      screenNumber,
      showDate: new Date(showDate),
      showTime,
      language,
      format,
      totalSeats: totalSeats || screen.totalSeats,
      availableSeats: totalSeats || screen.totalSeats,
      tierPricing: finalTierPricing,
      bookedSeats: []
    });

    await show.save();
    logger.info('Show created successfully', { showId: show._id });
    return res.status(201).json(show);
  } catch (err) {
    next(err);
  }
});

// Route: Book Seats (internal only, updates Show's bookedSeats and availableSeats count)
app.patch('/shows/:id/book-seats', async (req, res, next) => {
  const { seats } = req.body;
  if (!seats || !Array.isArray(seats) || seats.length === 0) {
    return res.status(400).json({ error: 'Seats array is required.' });
  }

  try {
    const show = await Show.findById(req.params.id);
    if (!show) {
      return res.status(404).json({ error: 'Show not found' });
    }

    // Verify seats are not already booked
    const alreadyBooked = seats.filter(seat => show.bookedSeats.includes(seat));
    if (alreadyBooked.length > 0) {
      return res.status(409).json({ error: 'Seats already booked', booked: alreadyBooked });
    }

    show.bookedSeats.push(...seats);
    show.availableSeats = Math.max(0, show.availableSeats - seats.length);
    if (show.availableSeats === 0) {
      show.status = 'housefull';
    }

    await show.save();
    logger.info('Seats booked successfully on Show', { showId: show._id, seats });
    return res.status(200).json(show);
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid Show ID format' });
    }
    next(err);
  }
});

// Route: Release Seats (internal only, updates Show's bookedSeats and availableSeats count on cancellation)
app.patch('/shows/:id/release-seats', async (req, res, next) => {
  const { seats } = req.body;
  if (!seats || !Array.isArray(seats) || seats.length === 0) {
    return res.status(400).json({ error: 'Seats array is required.' });
  }

  try {
    const show = await Show.findById(req.params.id);
    if (!show) {
      return res.status(404).json({ error: 'Show not found' });
    }

    show.bookedSeats = show.bookedSeats.filter(seat => !seats.includes(seat));
    show.availableSeats = show.availableSeats + seats.length;
    if (show.status === 'housefull' && show.availableSeats > 0) {
      show.status = 'active';
    }

    await show.save();
    logger.info('Seats released successfully on Show', { showId: show._id, seats });
    return res.status(200).json(show);
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid Show ID format' });
    }
    next(err);
  }
});

// Route: Update Show (Admin only)
app.put('/shows/:id', requireAdmin, async (req, res, next) => {
  try {
    const show = await Show.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!show) {
      return res.status(404).json({ error: 'Show not found' });
    }
    logger.info('Show updated successfully', { showId: show._id });
    return res.status(200).json(show);
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid Show ID format' });
    }
    next(err);
  }
});

// Route: List Theatres
app.get('/theatres', async (req, res, next) => {
  try {
    const theatres = await Theatre.find({}).sort({ name: 1 });
    return res.status(200).json(theatres);
  } catch (err) {
    next(err);
  }
});

// Route: Get Single Theatre details
app.get('/theatres/:id', async (req, res, next) => {
  try {
    const theatre = await Theatre.findById(req.params.id);
    if (!theatre) {
      return res.status(404).json({ error: 'Theatre not found' });
    }
    return res.status(200).json(theatre);
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid Theatre ID format' });
    }
    next(err);
  }
});

// Route: Create Theatre (Admin only)
app.post('/theatres', requireAdmin, async (req, res, next) => {
  const { name, city, address, screens } = req.body;
  try {
    const screensWithLayouts = (screens || []).map(screen => {
      const { screenNumber, totalSeats, rows, seatsPerRow, tierRowMap } = screen;
      // Generate the 2D layout dynamically
      const seatLayout = generateSeatLayout({ rows, seatsPerRow, tierRowMap });
      return { screenNumber, totalSeats, seatLayout };
    });

    const theatre = new Theatre({
      name,
      city,
      address,
      screens: screensWithLayouts
    });

    await theatre.save();
    logger.info('Theatre created successfully', { theatreId: theatre._id, name: theatre.name });
    return res.status(201).json(theatre);
  } catch (err) {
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
    logger.info(`Show Service is running on port ${PORT}`);
  });
}).catch(err => {
  logger.error('Failed to start Show Service due to database connection error', { error: err.message });
  process.exit(1);
});
