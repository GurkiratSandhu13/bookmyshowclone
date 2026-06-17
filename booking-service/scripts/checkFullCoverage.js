const mongoose = require('mongoose');
const path = require('path');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../../.env.root') });

const MONGODB_URI_MOVIE = process.env.MONGODB_URI_MOVIE || 'mongodb://127.0.0.1:27017/bms_movies';
const MONGODB_URI_SHOW = process.env.MONGODB_URI_SHOW || 'mongodb://127.0.0.1:27017/bms_shows';

const movieConn = mongoose.createConnection(MONGODB_URI_MOVIE);
const showConn = mongoose.createConnection(MONGODB_URI_SHOW);

const MovieSchema = new mongoose.Schema({
  title: { type: String, required: true },
  isDeleted: { type: Boolean, default: false }
});
const Movie = movieConn.model('Movie', MovieSchema);

const ShowSchema = new mongoose.Schema({
  movieId: { type: String, required: true },
  showDate: { type: Date, required: true }
});
const Show = showConn.model('Show', ShowSchema);

const run = async () => {
  try {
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

    const movies = await Movie.find({ isDeleted: false });
    const shows = await Show.find({});

    const showDatesMap = {};
    shows.forEach(s => {
      const dStr = s.showDate.toISOString().split('T')[0];
      showDatesMap[s.movieId] = showDatesMap[s.movieId] || new Set();
      showDatesMap[s.movieId].add(dStr);
    });

    const startDate = new Date('2026-06-17T00:00:00.000Z');
    const endDate = new Date('2026-07-15T00:00:00.000Z');
    const expectedDates = [];
    let current = new Date(startDate);
    while (current <= endDate) {
      expectedDates.push(current.toISOString().split('T')[0]);
      current.setUTCDate(current.getUTCDate() + 1);
    }

    console.log(`Checking coverage across ${expectedDates.length} days: ${expectedDates[0]} to ${expectedDates[expectedDates.length - 1]}`);
    console.log('-------------------------------------------------------------------------------------------');
    console.log('movieId                  | title                                     | daysWithZeroShows');
    console.log('-------------------------------------------------------------------------------------------');

    let fullCoverageCount = 0;
    movies.forEach(m => {
      const movieShowDates = showDatesMap[m._id.toString()] || new Set();
      const missingDates = expectedDates.filter(d => !movieShowDates.has(d));
      
      if (missingDates.length === 0) {
        fullCoverageCount++;
      }

      const truncatedTitle = m.title.padEnd(41).substring(0, 41);
      console.log(`${m._id.toString()} | ${truncatedTitle} | ${JSON.stringify(missingDates)}`);
    });

    console.log('-------------------------------------------------------------------------------------------');
    console.log(`Summary: ${fullCoverageCount} / ${movies.length} movies have full 29-day coverage.`);
    console.log('-------------------------------------------------------------------------------------------');

  } catch (err) {
    console.error('Error during diagnostic check:', err);
  } finally {
    movieConn.close();
    showConn.close();
    process.exit(0);
  }
};

run();
