const axios = require('axios');

const MOVIE_SVC_URL = 'http://127.0.0.1:3002';
const SHOW_SVC_URL = 'http://127.0.0.1:3003';

const adminHeaders = { 'x-user-role': 'admin' };

const moviesData = [
  {
    title: "The Dark Knight",
    description: "When the menace known as the Joker wreaks havoc and chaos on Gotham, Batman must accept one of the greatest psychological and physical tests.",
    genre: ["Action", "Crime", "Drama"],
    language: ["English", "Hindi"],
    duration: 152,
    rating: 9.0
  },
  {
    title: "The Shawshank Redemption",
    description: "Over the course of several years, two convicts form a friendship, seeking consolation and redemption through basic compassion.",
    genre: ["Drama"],
    language: ["English"],
    duration: 142,
    rating: 9.3
  },
  {
    title: "The Grand Budapest Hotel",
    description: "A writer relates his adventures at a renowned European resort with a concierge who is wrongly framed for murder.",
    genre: ["Comedy", "Drama"],
    language: ["English"],
    duration: 99,
    rating: 8.1
  },
  {
    title: "The Conjuring",
    description: "Paranormal investigators Ed and Lorraine Warren work to help a family terrorized by a dark presence in their farmhouse.",
    genre: ["Horror", "Mystery", "Thriller"],
    language: ["English", "Hindi"],
    duration: 112,
    rating: 7.5
  },
  {
    title: "Spirited Away",
    description: "A sullen 10-year-old girl wanders into a world ruled by gods, witches, and spirits, and where humans are changed into beasts.",
    genre: ["Animation", "Adventure", "Fantasy"],
    language: ["Japanese", "English"],
    duration: 125,
    rating: 8.6
  },
  {
    title: "La La Land",
    description: "While navigating their careers in Los Angeles, a pianist and an actress fall in love while attempting to reconcile their aspirations.",
    genre: ["Romance", "Comedy", "Musical"],
    language: ["English"],
    duration: 128,
    rating: 8.0
  }
];

const theatresData = [
  {
    name: "PVR Icon Infiniti Andheri",
    city: "Mumbai",
    address: "Infiniti Mall, Andheri West",
    screens: [
      { screenNumber: 1, totalSeats: 4, rows: 2, seatsPerRow: 2 },
      { screenNumber: 2, totalSeats: 6, rows: 2, seatsPerRow: 3 }
    ]
  },
  {
    name: "PVR Plaza Connaught Place",
    city: "Delhi",
    address: "Connaught Place",
    screens: [
      { screenNumber: 1, totalSeats: 4, rows: 2, seatsPerRow: 2 },
      { screenNumber: 2, totalSeats: 9, rows: 3, seatsPerRow: 3 }
    ]
  },
  {
    name: "PVR Forum Mall Koramangala",
    city: "Bangalore",
    address: "Forum Mall, Koramangala",
    screens: [
      { screenNumber: 1, totalSeats: 4, rows: 2, seatsPerRow: 2 },
      { screenNumber: 2, totalSeats: 6, rows: 2, seatsPerRow: 3 }
    ]
  },
  {
    name: "PVR Phoenix Marketcity Pune",
    city: "Pune",
    address: "Phoenix Marketcity, Viman Nagar",
    screens: [
      { screenNumber: 1, totalSeats: 4, rows: 2, seatsPerRow: 2 },
      { screenNumber: 2, totalSeats: 6, rows: 2, seatsPerRow: 3 }
    ]
  }
];

async function seed() {
  try {
    console.log('--- STARTING DATABASE SEEDING ---');

    // 1. Create movies
    const seededMovies = [];
    for (const movie of moviesData) {
      console.log(`Seeding movie: ${movie.title}...`);
      const resp = await axios.post(`${MOVIE_SVC_URL}/movies`, movie, { headers: adminHeaders });
      seededMovies.push(resp.data);
    }
    console.log(`Successfully seeded ${seededMovies.length} movies.`);

    // 2. Create theatres
    const seededTheatres = [];
    for (const theatre of theatresData) {
      console.log(`Seeding theatre: ${theatre.name} in ${theatre.city}...`);
      const resp = await axios.post(`${SHOW_SVC_URL}/theatres`, theatre, { headers: adminHeaders });
      seededTheatres.push(resp.data);
    }
    console.log(`Successfully seeded ${seededTheatres.length} theatres.`);

    // 3. Create shows
    // For each movie, create 4 shows across the 4 cities/theatres on different dates
    const formats = ['2D', '3D', 'IMAX'];
    const times = ['10:00', '14:00', '18:00', '22:00'];
    const prices = [250, 300, 450, 500];

    let showCount = 0;
    for (let mIdx = 0; mIdx < seededMovies.length; mIdx++) {
      const movie = seededMovies[mIdx];
      
      // Create shows for this movie
      for (let tIdx = 0; tIdx < seededTheatres.length; tIdx++) {
        const theatre = seededTheatres[tIdx];
        
        // Date offset (today through today + 3 days)
        const date = new Date();
        date.setDate(date.getDate() + tIdx);
        const dateStr = date.toISOString().split('T')[0];

        // Format, time, and price selection
        const format = formats[tIdx % formats.length];
        const time = times[mIdx % times.length];
        const price = prices[(mIdx + tIdx) % prices.length];

        const showData = {
          movieId: movie._id,
          theatreId: theatre._id,
          screenNumber: 1, // seed on screen 1
          showDate: dateStr,
          showTime: time,
          language: movie.language[0],
          format: format,
          basePrice: price
        };

        console.log(`Seeding show: Movie: ${movie.title}, Theatre: ${theatre.name}, Date: ${dateStr}, Time: ${time}...`);
        await axios.post(`${SHOW_SVC_URL}/shows`, showData, { headers: adminHeaders });
        showCount++;
      }
    }
    console.log(`Successfully seeded ${showCount} shows.`);
    console.log('--- SEEDING COMPLETED SUCCESSFULLY ---');
  } catch (error) {
    console.error('Seeding failed with error:', error.response?.data || error.message);
    process.exit(1);
  }
}

seed();
