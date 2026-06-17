const mongoose = require('mongoose');
const path = require('path');

// Load environment variables from booking-service or project root
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../../.env.root') });

const MONGODB_URI_MOVIE = process.env.MONGODB_URI_MOVIE || 'mongodb://127.0.0.1:27017/bms_movies';
const MONGODB_URI_SHOW = process.env.MONGODB_URI_SHOW || 'mongodb://127.0.0.1:27017/bms_shows';

console.log('Connecting to Movie Catalog DB:', MONGODB_URI_MOVIE);
console.log('Connecting to Show DB:', MONGODB_URI_SHOW);

const movieConn = mongoose.createConnection(MONGODB_URI_MOVIE);
const showConn = mongoose.createConnection(MONGODB_URI_SHOW);

// Schemas
const MovieSchema = new mongoose.Schema({
  title: { type: String, required: true },
  language: [{ type: String }],
  isDeleted: { type: Boolean, default: false }
});
const Movie = movieConn.model('Movie', MovieSchema);

const SeatSchema = new mongoose.Schema({
  seatId: { type: String, required: true },
  tier: { type: String, enum: ['normal', 'executive', 'prime', 'recliner'], required: true }
}, { _id: false });

const ScreenSchema = new mongoose.Schema({
  screenNumber: { type: Number, required: true },
  totalSeats: { type: Number, required: true },
  seatLayout: [[SeatSchema]]
});

const TheatreSchema = new mongoose.Schema({
  name: { type: String, required: true },
  city: { type: String, required: true },
  address: { type: String },
  screens: [ScreenSchema]
});
const Theatre = showConn.model('Theatre', TheatreSchema);

const ShowSchema = new mongoose.Schema({
  movieId: { type: String, required: true, index: true },
  theatreId: { type: mongoose.Schema.Types.ObjectId, ref: 'Theatre', required: true, index: true },
  screenNumber: { type: Number, required: true },
  showDate: { type: Date, required: true },
  showTime: { type: String, required: true },
  language: { type: String },
  format: { type: String, enum: ['2D', '3D', 'IMAX'], required: true },
  totalSeats: { type: Number, required: true },
  availableSeats: { type: Number, required: true },
  bookedSeats: [{ type: String }],
  tierPricing: {
    normal: { type: Number },
    executive: { type: Number },
    prime: { type: Number },
    recliner: { type: Number }
  },
  status: { type: String, enum: ['active', 'cancelled', 'housefull'], default: 'active' },
  createdAt: { type: Date, default: Date.now }
});
const Show = showConn.model('Show', ShowSchema);

// Pricing Generator
const generatePricing = (city, format) => {
  let baseNormal = 150;
  if (['Mumbai', 'Delhi', 'Bangalore'].includes(city)) {
    baseNormal = 220;
  }
  
  let multiplier = 1.0;
  if (format === 'IMAX') {
    multiplier = 2.0;
  } else if (format === '3D') {
    multiplier = 1.3;
  }
  
  const normal = Math.round(baseNormal * multiplier);
  const executive = Math.round(baseNormal * 1.4 * multiplier);
  const prime = Math.round(baseNormal * 1.8 * multiplier);
  const recliner = Math.round(baseNormal * 2.8 * multiplier);
  
  return { normal, executive, prime, recliner };
};

const getRandomElement = (arr) => arr[Math.floor(Math.random() * arr.length)];
const getRandomSubset = (arr, size) => {
  const shuffled = [...arr].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, size);
};

const run = async () => {
  try {
    // Wait for connections to open
    await new Promise((resolve) => {
      let opened = 0;
      const check = () => {
        opened++;
        if (opened === 2) resolve();
      };
      if (movieConn.readyState === 1) check();
      else movieConn.once('open', check);
      
      if (showConn.readyState === 1) check();
      else showConn.once('open', check);
    });

    console.log('MongoDB connections ready.');

    // Fetch existing movies and theatres
    const movies = await Movie.find({ isDeleted: false });
    const theatres = await Theatre.find({});

    console.log(`Fetched ${movies.length} movies and ${theatres.length} theatres from database.`);
    if (movies.length === 0 || theatres.length === 0) {
      console.error('Error: Movies or theatres collection is empty. Run seedLargeCatalog.js first.');
      process.exit(1);
    }

    // Clear shows collection only
    console.log('Clearing shows collection...');
    await Show.deleteMany({});
    console.log('Cleared shows collection.');

    // Generate date range from June 17, 2026 to July 15, 2026
    const startDate = new Date('2026-06-17T00:00:00.000Z');
    const endDate = new Date('2026-07-15T00:00:00.000Z');
    const dates = [];
    let current = new Date(startDate);
    while (current <= endDate) {
      dates.push(new Date(current));
      current.setUTCDate(current.getUTCDate() + 1);
    }

    console.log(`Generating shows for ${dates.length} days (June 17 to July 15)...`);
    const showTimes = ["10:00", "13:30", "17:00", "20:30"];
    let showsCount = 0;

    for (let d = 0; d < dates.length; d++) {
      const showDate = dates[d];
      
      for (let m = 0; m < movies.length; m++) {
        const movie = movies[m];
        
        // Popular movies (first 15) get slightly more shows (3-4), others get 2-3 shows
        const isPopular = m < 15;
        const numShows = isPopular
          ? (Math.random() > 0.5 ? 4 : 3)
          : (Math.random() > 0.5 ? 3 : 2);

        // Select theatres randomly
        const selectedTheatres = getRandomSubset(theatres, numShows);

        for (let i = 0; i < numShows; i++) {
          const theatre = selectedTheatres[i];
          const screen = getRandomElement(theatre.screens);
          
          // Rotate showtimes
          const showTime = showTimes[(m + i + d) % showTimes.length];
          
          // Pick format
          let format = '2D';
          if (theatre.name.includes('IMAX') && screen.screenNumber === 1) {
            format = 'IMAX';
          } else if (screen.screenNumber === 2) {
            format = '3D';
          }

          const tierPricing = generatePricing(theatre.city, format);

          const show = new Show({
            movieId: movie._id.toString(),
            theatreId: theatre._id,
            screenNumber: screen.screenNumber,
            showDate,
            showTime,
            language: movie.language[0] || 'English',
            format,
            totalSeats: screen.totalSeats,
            availableSeats: screen.totalSeats,
            bookedSeats: [],
            tierPricing,
            status: 'active'
          });

          await show.save();
          showsCount++;
        }
      }

      // Log progress every 5 days
      if (d % 5 === 0 || d === dates.length - 1) {
        console.log(`Seeded day ${d + 1}/${dates.length}: ${showDate.toISOString().split('T')[0]}`);
      }
    }

    console.log(`Successfully seeded ${showsCount} shows total.`);
    console.log('--- SEEDING COMPLETED SUCCESSFULLY ---');
  } catch (err) {
    console.error('Seeding process encountered an error:', err);
  } finally {
    movieConn.close();
    showConn.close();
    process.exit(0);
  }
};

run();
