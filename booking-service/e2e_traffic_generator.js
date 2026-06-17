const axios = require('axios');

const GATEWAY_URL = 'http://127.0.0.1:3000';

const run = async () => {
  try {
    console.log('==================================================');
    console.log('[E2E TRAFFIC GENERATOR] Starting integration run...');
    console.log('==================================================');

    // 1. Register a new user
    const randomEmail = `user_${Math.floor(Math.random() * 1000000)}@test.com`;
    console.log(`[Step 1] Registering user with email: ${randomEmail}`);
    const registerResp = await axios.post(`${GATEWAY_URL}/auth/register`, {
      name: 'E2E Test User',
      email: randomEmail,
      password: 'TestPassword123'
    });
    const token = registerResp.data.accessToken;
    console.log('User registered successfully. Token obtained.');

    const headers = { Authorization: `Bearer ${token}` };

    // Seed data if necessary to make sure there's an active movie, theatre, and show
    console.log('[SEED] Checking/seeding required movies and shows...');
    const todayStr = new Date().toISOString().split('T')[0];

    // Seed Movie
    const moviesSeedResp = await axios.get('http://127.0.0.1:3002/movies');
    let movie = (moviesSeedResp.data.movies || []).find(m => m.title === 'Inception' && !m.isDeleted);
    if (!movie) {
      console.log('[SEED] Creating new movie "Inception"');
      const movieResp = await axios.post('http://127.0.0.1:3002/movies', {
        title: 'Inception',
        description: 'A mind-bending thriller',
        genre: ['Sci-Fi', 'Action'],
        language: ['English'],
        duration: 148,
        rating: 9.0
      }, {
        headers: { 'x-user-role': 'admin' }
      });
      movie = movieResp.data;
    }

    // Seed Theatre
    const theatresSeedResp = await axios.get('http://127.0.0.1:3003/theatres');
    let theatre = theatresSeedResp.data.find(t => t.city === 'Mumbai');
    if (!theatre) {
      console.log('[SEED] Creating new theatre in Mumbai...');
      const theatreResp = await axios.post('http://127.0.0.1:3003/theatres', {
        name: 'PVR Select CityWalk Mumbai',
        city: 'Mumbai',
        address: 'Andheri',
        screens: [
          {
            screenNumber: 1,
            totalSeats: 4,
            rows: 2,
            seatsPerRow: 2
          }
        ]
      }, {
        headers: { 'x-user-role': 'admin' }
      });
      theatre = theatreResp.data;
    }

    // Seed Show
    const showsSeedResp = await axios.get(`http://127.0.0.1:3003/shows?movieId=${movie._id}&city=Mumbai&date=${todayStr}`);
    let show = showsSeedResp.data[0];
    if (!show) {
      console.log('[SEED] Creating new show for today...');
      const showResp = await axios.post('http://127.0.0.1:3003/shows', {
        movieId: movie._id,
        theatreId: theatre._id,
        screenNumber: 1,
        showDate: todayStr,
        showTime: '18:00',
        language: 'English',
        format: 'IMAX',
        basePrice: 350
      }, {
        headers: { 'x-user-role': 'admin' }
      });
      show = showResp.data;
    }

    // 2. Fetch movies
    console.log('[Step 2] Fetching movie catalog...');
    const moviesResp = await axios.get(`${GATEWAY_URL}/movies`, { headers });
    const movies = moviesResp.data.movies || moviesResp.data;
    console.log(`Retrieved ${movies.length} movies.`);
    if (!movies || movies.length === 0) {
      throw new Error('No movies found in catalog.');
    }
    const movieSelected = movies.find(m => m._id === movie._id.toString()) || movies[0];
    console.log(`Selected movie: "${movieSelected.title}" (ID: ${movieSelected._id})`);

    // 3. Fetch shows for the movie
    console.log('[Step 3] Fetching shows for the selected movie...');
    const showsResp = await axios.get(`${GATEWAY_URL}/shows?movieId=${movieSelected._id}&city=Mumbai&date=${todayStr}`, { headers });
    const shows = showsResp.data;
    console.log(`Retrieved ${shows.length} shows.`);
    if (shows.length === 0) {
      throw new Error('No shows found for this movie today.');
    }
    const showSelected = shows[0];
    console.log(`Selected show at ${showSelected.showTime} (ID: ${showSelected._id})`);

    // 4. Fetch seat layout and find available seats
    console.log('[Step 4] Fetching show seat layout...');
    const seatsResp = await axios.get(`${GATEWAY_URL}/shows/${showSelected._id}/seats`, { headers });
    const { seatLayout } = seatsResp.data;
    
    // Find two available seats
    const flatSeats = seatLayout.flat();
    const availableSeats = flatSeats.filter(s => s.status === 'available').map(s => s.seatId);
    console.log(`Found ${availableSeats.length} available seats.`);
    if (availableSeats.length < 2) {
      throw new Error('Not enough available seats for E2E booking.');
    }
    const selectedSeats = [availableSeats[0], availableSeats[1]];
    console.log(`Selected seats to book: ${selectedSeats.join(', ')}`);

    // 5. Lock seats
    console.log('[Step 5] Locking selected seats...');
    const lockResp = await axios.post(`${GATEWAY_URL}/bookings/lock-seats`, {
      showId: showSelected._id,
      seats: selectedSeats
    }, { headers });
    const { lockToken } = lockResp.data;
    console.log(`Seats locked successfully. Lock Token: ${lockToken}`);

    // 6. Confirm booking (creates booking and runs simulated checkout)
    console.log('[Step 6] Confirming booking with payment simulation...');
    const confirmResp = await axios.post(`${GATEWAY_URL}/bookings`, {
      lockToken,
      paymentMethod: 'card'
    }, { headers });
    
    const { bookingId, status } = confirmResp.data;
    console.log(`Booking checkout finished. Status: ${status}, Booking ID: ${bookingId}`);

    // 7. Verify booking state
    console.log('[Step 7] Retrieving booking details...');
    const bookingResp = await axios.get(`${GATEWAY_URL}/bookings/${bookingId}`, { headers });
    console.log('Booking details verified:', bookingResp.data);

    // 8. List all bookings for user
    console.log('[Step 8] Listing user history tickets...');
    const myBookingsResp = await axios.get(`${GATEWAY_URL}/bookings/user/my-bookings`, { headers });
    console.log(`User has ${myBookingsResp.data.length} total bookings.`);

    // 9. Cancel booking to trigger refund flow
    if (status === 'confirmed') {
      console.log('[Step 9] Cancelling booking to test refund flow...');
      const cancelResp = await axios.post(`${GATEWAY_URL}/bookings/${bookingId}/cancel`, {}, { headers });
      console.log('Booking cancelled successfully:', cancelResp.data);
    } else {
      console.log('[Step 9] Payment failed (as simulated by 90% success rate). Skipping cancellation/refund test.');
    }

    console.log('==================================================');
    console.log('[E2E TRAFFIC GENERATOR] Integration run completed successfully!');
    console.log('==================================================');
  } catch (err) {
    console.error('==================================================');
    console.error('[E2E TRAFFIC GENERATOR] Run failed with error:');
    console.error(err.response?.data?.error || err.message);
    console.error('==================================================');
    process.exit(1);
  }
};

run();
