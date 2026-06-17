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
  description: { type: String },
  genre: [{ type: String }],
  language: [{ type: String }],
  duration: { type: Number }, // minutes
  releaseDate: { type: Date },
  rating: { type: Number, min: 0, max: 10, default: 0 },
  posterUrl: { type: String },
  trailerUrl: { type: String },
  cast: [{
    name: { type: String, required: true },
    role: { type: String, required: true }
  }],
  reviews: [{
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    rating: { type: Number, required: true, min: 0, max: 10 },
    comment: { type: String, required: true },
    createdAt: { type: Date, default: Date.now }
  }],
  isDeleted: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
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
  city: { type: String, required: true, index: true },
  address: { type: String },
  screens: [ScreenSchema],
  createdAt: { type: Date, default: Date.now }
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

// Seat Layout Generator
const generateSeatLayout = ({ rows, seatsPerRow, tierRowMap }) => {
  const layout = [];
  const startChar = 'A'.charCodeAt(0);
  const map = tierRowMap || {};

  const getTierForRawIndex = (rowIndex1Based) => {
    for (const [tier, rowNumbers] of Object.entries(map)) {
      if (Array.isArray(rowNumbers) && rowNumbers.includes(rowIndex1Based)) {
        return tier;
      }
    }
    return 'normal';
  };

  for (let r = 0; r < rows; r++) {
    const rowLetter = String.fromCharCode(startChar + r);
    const row = [];
    const tier = getTierForRawIndex(r + 1);

    for (let s = 1; s <= seatsPerRow; s++) {
      row.push({
        seatId: `${rowLetter}${s}`,
        tier: tier
      });
    }
    layout.push(row);
  }
  return layout;
};

const getScreenLayoutConfig = (screenNum) => {
  if (screenNum === 1) {
    return {
      rows: 10,
      seatsPerRow: 12,
      tierRowMap: {
        normal: [1, 2, 3, 4],
        executive: [5, 6, 7],
        prime: [8, 9],
        recliner: [10]
      }
    };
  } else if (screenNum === 2) {
    return {
      rows: 8,
      seatsPerRow: 10,
      tierRowMap: {
        normal: [1, 2, 3],
        executive: [4, 5, 6],
        prime: [7, 8]
      }
    };
  } else if (screenNum === 3) {
    return {
      rows: 6,
      seatsPerRow: 8,
      tierRowMap: {
        normal: [1, 2, 3, 4],
        executive: [5, 6]
      }
    };
  } else {
    return {
      rows: 5,
      seatsPerRow: 6,
      tierRowMap: {
        prime: [1, 2, 3],
        recliner: [4, 5]
      }
    };
  }
};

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

// Movie Data List (50 Movies)
const moviesData = [
  { title: "Interstellar Journey", genre: ["Sci-Fi", "Adventure"], language: ["English"], duration: 169, rating: 8.7, posterUrl: "https://picsum.photos/seed/movie1/300/450", description: "A group of explorers travel through a wormhole in space in an attempt to ensure humanity's survival." },
  { title: "The Dark Vigilante", genre: ["Action", "Drama"], language: ["English"], duration: 152, rating: 9.0, posterUrl: "https://picsum.photos/seed/movie2/300/450", description: "When the menace known as the Joker wreaks havoc and chaos on the people of Gotham, Batman must accept one of the greatest psychological and physical tests of his ability to fight injustice." },
  { title: "Inception Chronicles", genre: ["Sci-Fi", "Thriller"], language: ["English", "Hindi"], duration: 148, rating: 8.8, posterUrl: "https://picsum.photos/seed/movie3/300/450", description: "A thief who steals corporate secrets through the use of dream-sharing technology is given the inverse task of planting an idea into the mind of a C.E.O." },
  { title: "The Matrix Reloaded v2", genre: ["Action", "Sci-Fi"], language: ["English"], duration: 138, rating: 8.7, posterUrl: "https://picsum.photos/seed/movie4/300/450", description: "A beautiful stranger leads computer hacker Neo to a forbidding underworld, where he discovers the shocking truth--the life he knows is the elaborate deception of an evil cyber-intelligence." },
  { title: "Gladiator Reborn", genre: ["Action", "Adventure", "Drama"], language: ["English"], duration: 155, rating: 8.5, posterUrl: "https://picsum.photos/seed/movie5/300/450", description: "A former Roman General sets out to exact vengeance against the corrupt emperor who murdered his family and sent him into slavery." },
  { title: "Spirited Forest", genre: ["Animation", "Family", "Fantasy"], language: ["Japanese", "English"], duration: 125, rating: 8.6, posterUrl: "https://picsum.photos/seed/movie6/300/450", description: "During her family's move to the suburbs, a sullen 10-year-old girl wanders into a world ruled by gods, witches, and spirits, and where humans are changed into beasts." },
  { title: "Parasite Intruder", genre: ["Drama", "Thriller"], language: ["Korean", "English"], duration: 132, rating: 8.6, posterUrl: "https://picsum.photos/seed/movie7/300/450", description: "Greed and class discrimination threaten the newly formed symbiotic relationship between the wealthy Park family and the destitute Kim clan." },
  { title: "The Lion King's Reign", genre: ["Animation", "Adventure", "Drama"], language: ["English", "Hindi"], duration: 88, rating: 8.5, posterUrl: "https://picsum.photos/seed/movie8/300/450", description: "Lion prince Simba and his father are targeted by his bitter uncle Scar, who wants to ascend the throne himself." },
  { title: "Pulp Tales", genre: ["Crime", "Drama"], language: ["English"], duration: 154, rating: 8.9, posterUrl: "https://picsum.photos/seed/movie9/300/450", description: "The lives of two mob hitmen, a boxer, a gangster and his wife, and a pair of diner bandits intertwine in four tales of violence and redemption." },
  { title: "Whiplash Beat", genre: ["Drama", "Music"], language: ["English"], duration: 107, rating: 8.5, posterUrl: "https://picsum.photos/seed/movie10/300/450", description: "A promising young drummer enrolls at a cut-throat music conservatory where his dreams of greatness are mentored by an instructor who will stop at nothing to realize a student's potential." },
  { title: "Django Unchained Melody", genre: ["Drama", "Western"], language: ["English"], duration: 165, rating: 8.4, posterUrl: "https://picsum.photos/seed/movie11/300/450", description: "With the help of a German bounty-hunter, a freed slave sets out to rescue his wife from a brutal Mississippi plantation owner." },
  { title: "The Departed Agent", genre: ["Crime", "Drama", "Thriller"], language: ["English"], duration: 151, rating: 8.5, posterUrl: "https://picsum.photos/seed/movie12/300/450", description: "An undercover cop and a mole in the police attempt to identify each other while infiltrating an Irish gang in South Boston." },
  { title: "Avengers: Endgame Saga", genre: ["Action", "Adventure", "Sci-Fi"], language: ["English", "Hindi", "Tamil", "Telugu"], duration: 181, rating: 8.4, posterUrl: "https://picsum.photos/seed/movie13/300/450", description: "After the devastating events of Avengers: Infinity War, the universe is in ruins. With the help of remaining allies, the Avengers assemble once more in order to reverse Thanos' actions and restore balance to the universe." },
  { title: "Dune: Imperial Prophecy", genre: ["Sci-Fi", "Adventure"], language: ["English"], duration: 155, rating: 8.0, posterUrl: "https://picsum.photos/seed/movie14/300/450", description: "A noble family becomes embroiled in a war for control over the galaxy's most valuable asset while its heir becomes troubled by visions of a dark future." },
  { title: "Dune: Part Two", genre: ["Sci-Fi", "Adventure"], language: ["English", "Hindi"], duration: 166, rating: 8.6, posterUrl: "https://picsum.photos/seed/movie15/300/450", description: "Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family." },
  { title: "Spider-Man: Spiderverse", genre: ["Animation", "Action", "Adventure"], language: ["English", "Hindi"], duration: 117, rating: 8.4, posterUrl: "https://picsum.photos/seed/movie16/300/450", description: "Teen Miles Morales becomes the Spider-Man of his universe and must join with five spider-powered individuals from other dimensions to stop a threat for all realities." },
  { title: "Bahubali: The Beginning", genre: ["Action", "Drama"], language: ["Telugu", "Tamil", "Hindi"], duration: 159, rating: 8.0, posterUrl: "https://picsum.photos/seed/movie17/300/450", description: "A child from Mahishmati is raised by tribal people and grows up to be a strong adventurer who rescues his mother from captivity." },
  { title: "Bahubali 2: Conclusion", genre: ["Action", "Drama"], language: ["Telugu", "Tamil", "Hindi"], duration: 167, rating: 8.2, posterUrl: "https://picsum.photos/seed/movie18/300/450", description: "When Shiva, the son of Bahubali, learns about his heritage, he begins to look for answers. His story is juxtaposed with past events." },
  { title: "RRR: Rise Roar Revolt", genre: ["Action", "Drama"], language: ["Telugu", "Tamil", "Hindi", "English"], duration: 187, rating: 7.9, posterUrl: "https://picsum.photos/seed/movie19/300/450", description: "A fearless warrior and a stealthy cop establish a deep friendship, unaware of each other's true identities, during the British Raj era." },
  { title: "K.G.F: Chapter 1", genre: ["Action", "Drama"], language: ["Kannada", "Hindi", "Tamil", "Telugu"], duration: 156, rating: 8.2, posterUrl: "https://picsum.photos/seed/movie20/300/450", description: "Rocky, a young man, seeks power and wealth in order to fulfill a promise to his dying mother. His quest takes him to the gold mines of KGF." },
  { title: "K.G.F: Chapter 2", genre: ["Action", "Drama"], language: ["Kannada", "Hindi", "Tamil", "Telugu"], duration: 168, rating: 8.3, posterUrl: "https://picsum.photos/seed/movie21/300/450", description: "In the blood-soaked Kolar Gold Fields, Rocky's name strikes fear into his foes. While his allies look up to him, the government sees him as a threat." },
  { title: "Kantara: Mystical Forest", genre: ["Drama", "Thriller"], language: ["Kannada", "Hindi", "Tamil", "Telugu"], duration: 150, rating: 8.3, posterUrl: "https://picsum.photos/seed/movie22/300/450", description: "It involves a rebellion of forest dwellers against a landlord when forest officers try to claim land that belongs to local deities." },
  { title: "Jawan: The Soldier", genre: ["Action", "Thriller"], language: ["Hindi", "Tamil", "Telugu"], duration: 168, rating: 7.0, posterUrl: "https://picsum.photos/seed/movie23/300/450", description: "A high-octane action thriller which outlines the emotional journey of a man who is set to rectify the wrongs in the society." },
  { title: "Pathaan: Shadow Agent", genre: ["Action", "Thriller"], language: ["Hindi"], duration: 146, rating: 6.5, posterUrl: "https://picsum.photos/seed/movie24/300/450", description: "An Indian house agent comes out of exile to stop a mercenary group from releasing a deadly virus across India." },
  { title: "Tiger 3: Mission", genre: ["Action", "Adventure"], language: ["Hindi"], duration: 154, rating: 6.8, posterUrl: "https://picsum.photos/seed/movie25/300/450", description: "Tiger and Zoya are framed as traitors by a vengeful terrorist. They go on a life-threatening crusade to clear their names." },
  { title: "Sholay: The Classic", genre: ["Action", "Adventure", "Drama"], language: ["Hindi"], duration: 204, rating: 8.1, posterUrl: "https://picsum.photos/seed/movie26/300/450", description: "After his family is murdered by a notorious bandit, a retired police officer enlists the help of two outlaws to capture him." },
  { title: "Dilwale Dulhania Le Jayenge", genre: ["Romance", "Comedy"], language: ["Hindi"], duration: 189, rating: 8.0, posterUrl: "https://picsum.photos/seed/movie27/300/450", description: "When Raj meets Simran in Europe, it isn't love at first sight but when Simran moves to India for an arranged marriage, love takes over." },
  { title: "3 Idiots: Engineering Life", genre: ["Comedy", "Drama"], language: ["Hindi"], duration: 170, rating: 8.4, posterUrl: "https://picsum.photos/seed/movie28/300/450", description: "Two friends search for their long-lost companion. They revisit their college days and recall the memories of their friend who inspired them." },
  { title: "Dangal: Wrestling Dreams", genre: ["Biography", "Drama", "Sport"], language: ["Hindi"], duration: 161, rating: 8.3, posterUrl: "https://picsum.photos/seed/movie29/300/450", description: "Former wrestler Mahavir Singh Phogat and his two wrestler daughters struggle towards glory at the Commonwealth Games." },
  { title: "Lagaan: Once Upon a Time", genre: ["Drama", "Musical", "Sport"], language: ["Hindi"], duration: 224, rating: 8.1, posterUrl: "https://picsum.photos/seed/movie30/300/450", description: "In Victorian India, a young man accepts the challenge of a cruel British officer to a game of cricket in exchange for avoiding high taxes." },
  { title: "Zindagi Na Milegi Dobara", genre: ["Comedy", "Drama", "Musical"], language: ["Hindi"], duration: 155, rating: 8.2, posterUrl: "https://picsum.photos/seed/movie31/300/450", description: "Three friends decide to turn their fantasy bachelor road trip into a reality after one of them gets engaged." },
  { title: "Queen: Solo Honeymoon", genre: ["Comedy", "Drama"], language: ["Hindi"], duration: 146, rating: 8.1, posterUrl: "https://picsum.photos/seed/movie32/300/450", description: "A Delhi girl from a traditional family goes on her honeymoon to Paris and Amsterdam by herself after her fiance calls off the wedding." },
  { title: "Barfi! Sweet Romance", genre: ["Comedy", "Drama", "Romance"], language: ["Hindi"], duration: 151, rating: 8.1, posterUrl: "https://picsum.photos/seed/movie33/300/450", description: "Three young people learn that love can neither be defined by society's norms nor by normal capabilities." },
  { title: "Gangs of Wasseypur", genre: ["Action", "Comedy", "Crime"], language: ["Hindi"], duration: 321, rating: 8.2, posterUrl: "https://picsum.photos/seed/movie34/300/450", description: "A clash between Sultan and Shahid Khan leads to the expulsion of Khan from Wasseypur, igniting a deadly three-generation feud." },
  { title: "Tumbbad: Hidden Wealth", genre: ["Drama", "Fantasy", "Horror"], language: ["Hindi", "English"], duration: 104, rating: 8.2, posterUrl: "https://picsum.photos/seed/movie35/300/450", description: "A mythological story about a goddess who created the entire universe. The plot revolves around a family who builds a shrine for her first-born son." },
  { title: "Super Deluxe Tales", genre: ["Action", "Comedy", "Drama"], language: ["Tamil"], duration: 176, rating: 8.3, posterUrl: "https://picsum.photos/seed/movie36/300/450", description: "An unpredictable spectrum of characters find themselves in the most bizarre situations, prepared to face their destiny." },
  { title: "Vikram: Secret Black Ops", genre: ["Action", "Thriller"], language: ["Tamil", "Telugu", "Hindi"], duration: 175, rating: 8.3, posterUrl: "https://picsum.photos/seed/movie37/300/450", description: "A high-octane actioner where a special black ops agent tracks down a gang of masked vigilantes." },
  { title: "Jailer: The Warden", genre: ["Action", "Comedy", "Crime"], language: ["Tamil", "Telugu", "Hindi"], duration: 168, rating: 7.1, posterUrl: "https://picsum.photos/seed/movie38/300/450", description: "A retired prison warden goes on a crusade to find his missing policeman son, only to cross paths with dangerous smugglers." },
  { title: "Leo: Bloody Sweet", genre: ["Action", "Crime", "Drama"], language: ["Tamil", "Telugu", "Hindi"], duration: 164, rating: 7.2, posterUrl: "https://picsum.photos/seed/movie39/300/450", description: "A mild-mannered cafe owner becomes a local hero, but old enemies from a drug cartel trace him, claiming he is their long-lost brother." },
  { title: "Pushpa: The Rise", genre: ["Action", "Adventure", "Crime"], language: ["Telugu", "Tamil", "Hindi"], duration: 179, rating: 7.6, posterUrl: "https://picsum.photos/seed/movie40/300/450", description: "Violence erupts between red sandalwood smugglers and the police in the Seshachalam forests of Andhra Pradesh." },
  { title: "Pushpa 2: The Rule", genre: ["Action", "Crime"], language: ["Telugu", "Tamil", "Hindi"], duration: 180, rating: 8.1, posterUrl: "https://picsum.photos/seed/movie41/300/450", description: "The clash continues as Pushpa controls the international red sandalwood smuggling ring while facing police inspector Bhanwar Singh." },
  { title: "Sita Ramam: Eternal Love", genre: ["Drama", "Mystery", "Romance"], language: ["Telugu", "Tamil", "Hindi"], duration: 163, rating: 8.6, posterUrl: "https://picsum.photos/seed/movie42/300/450", description: "An orphaned soldier's life changes after he receives a letter from a girl named Sita. He sets out to find her and declare his love." },
  { title: "Kabir Singh: Mad Love", genre: ["Drama", "Romance"], language: ["Hindi"], duration: 172, rating: 7.1, posterUrl: "https://picsum.photos/seed/movie43/300/450", description: "A short-tempered house surgeon goes down a self-destructive path of alcoholism and drug abuse when his lover is forced to marry another man." },
  { title: "Uri: The Surgical Strike", genre: ["Action", "Drama", "History"], language: ["Hindi"], duration: 138, rating: 8.2, posterUrl: "https://picsum.photos/seed/movie44/300/450", description: "Following the URI attack of 2016, Indian army special forces execute a covert surgical strike against terrorist launchpads." },
  { title: "Drishyam: The Coverup", genre: ["Crime", "Drama", "Mystery"], language: ["Malayalam", "Hindi"], duration: 160, rating: 8.3, posterUrl: "https://picsum.photos/seed/movie45/300/450", description: "A cable operator goes to extreme lengths to protect his family from police prosecution after they accidentally kill a corrupt officer's son." },
  { title: "Drishyam 2: The Sequel", genre: ["Crime", "Drama", "Mystery"], language: ["Malayalam", "Hindi"], duration: 152, rating: 8.4, posterUrl: "https://picsum.photos/seed/movie46/300/450", description: "An investigation is reopened, threating the family once more. The father must devise an even more elaborate defense strategy." },
  { title: "Sarkaar: Political Games", genre: ["Action", "Drama"], language: ["Tamil"], duration: 162, rating: 7.0, posterUrl: "https://picsum.photos/seed/movie47/300/450", description: "An NRI businessman returns to India to cast his vote, only to find someone else has voted illegally. He starts a political war." },
  { title: "Master: The Professor", genre: ["Action", "Thriller"], language: ["Tamil", "Telugu"], duration: 179, rating: 7.8, posterUrl: "https://picsum.photos/seed/movie48/300/450", description: "An alcoholic professor is sent to a juvenile detention home, where he clashes with a ruthless gangster who uses the kids for criminal activities." },
  { title: "Mahanati: The Actress", genre: ["Biography", "Drama"], language: ["Telugu", "Tamil"], duration: 177, rating: 8.5, posterUrl: "https://picsum.photos/seed/movie49/300/450", description: "Biography of Savitri, one of the most famous actresses in South Indian cinema, tracing her rise to fame and tragic downfall." },
  { title: "Jersey: The Comeback", genre: ["Drama", "Sport"], language: ["Telugu", "Hindi"], duration: 170, rating: 8.6, posterUrl: "https://picsum.photos/seed/movie50/300/450", description: "A late-thirties cricketer decides to return to the sport to fulfill his son's wish for a jersey, demonstrating grit against all odds." }
];

// Cast helper
const castList = [
  { name: "John Doe", role: "Protagonist" },
  { name: "Jane Smith", role: "Antagonist" },
  { name: "Sam Wilson", role: "Supporting Lead" },
  { name: "Emily Watson", role: "Supporting Actress" }
];

// 18 Theatres across 6 Cities
const cities = ['Mumbai', 'Delhi', 'Bangalore', 'Pune', 'Hyderabad', 'Chennai'];
const theatreNamesPattern = ['PVR Gold', 'Cinepolis IMAX', 'Inox Premium'];

const theatresData = [];
cities.forEach((city) => {
  theatreNamesPattern.forEach((namePat, idx) => {
    const screens = [];
    const numScreens = idx === 0 ? 4 : (idx === 1 ? 3 : 2);
    
    for (let s = 1; s <= numScreens; s++) {
      const config = getScreenLayoutConfig(s);
      const seatLayout = generateSeatLayout(config);
      const totalSeats = config.rows * config.seatsPerRow;
      screens.push({
        screenNumber: s,
        totalSeats,
        seatLayout
      });
    }

    theatresData.push({
      name: `${namePat} (${city})`,
      city,
      address: `Avenue ${idx + 1}, Block ${city.substring(0, 2).toUpperCase()}, ${city}`,
      screens
    });
  });
});

const run = async () => {
  try {
    // 1. Wipe Collections
    console.log('Purging existing MongoDB Catalog collections...');
    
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

    // Clear collections
    await Movie.deleteMany({});
    console.log('Cleared movies collection.');
    
    await Theatre.deleteMany({});
    console.log('Cleared theatres collection.');
    
    await Show.deleteMany({});
    console.log('Cleared shows collection.');

    // 2. Seed Movies
    console.log('Seeding movies...');
    const seededMovies = [];
    for (let i = 0; i < moviesData.length; i++) {
      const item = moviesData[i];
      const movie = new Movie({
        ...item,
        cast: castList,
        reviews: [
          { userId: "u1", userName: "Reviewer Alpha", rating: Math.round(item.rating), comment: "Incredible movie experience, absolutely loved the pacing and character arcs." },
          { userId: "u2", userName: "Reviewer Beta", rating: Math.max(0, Math.round(item.rating) - 1), comment: "Decent entertainment value. High production quality, and outstanding music score." }
        ]
      });
      const savedMovie = await movie.save();
      seededMovies.push(savedMovie);
    }
    console.log(`Seeded ${seededMovies.length} movies successfully.`);

    // 3. Seed Theatres
    console.log('Seeding theatres...');
    const seededTheatres = [];
    for (let i = 0; i < theatresData.length; i++) {
      const item = theatresData[i];
      const theatre = new Theatre(item);
      const savedTheatre = await theatre.save();
      seededTheatres.push(savedTheatre);
    }
    console.log(`Seeded ${seededTheatres.length} theatres successfully.`);

    // 4. Seed Shows (Guarantees 3-5 shows per movie across 7 days)
    console.log('Seeding shows...');
    const showTimes = ["10:00", "13:30", "17:00", "20:30"];
    let showsCount = 0;

    const today = new Date();
    const dates = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      d.setHours(0, 0, 0, 0);
      dates.push(d);
    }

    const getRandomElement = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const getRandomSubset = (arr, size) => {
      const shuffled = [...arr].sort(() => 0.5 - Math.random());
      return shuffled.slice(0, size);
    };

    for (let m = 0; m < seededMovies.length; m++) {
      const movie = seededMovies[m];
      const numShows = Math.floor(Math.random() * 3) + 3; // 3, 4, or 5 shows
      
      const selectedTheatres = getRandomSubset(seededTheatres, numShows);
      
      for (let i = 0; i < numShows; i++) {
        const theatre = selectedTheatres[i];
        const screen = getRandomElement(theatre.screens);
        const showDate = dates[i % dates.length];
        const showTime = showTimes[i % showTimes.length];
        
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

    console.log(`Seeded ${showsCount} shows successfully.`);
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
