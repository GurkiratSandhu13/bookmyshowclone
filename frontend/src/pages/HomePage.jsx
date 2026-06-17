import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import MovieCard from '../components/MovieCard';

const HomePage = () => {
  const [movies, setMovies] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Pagination states
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const limit = 8;

  const genres = ['Action', 'Comedy', 'Drama', 'Thriller', 'Sci-Fi', 'Romance', 'Horror', 'Animation', 'Adventure'];
  const languages = ['Hindi', 'English', 'Tamil', 'Telugu', 'Spanish'];

  useEffect(() => {
    fetchMovies();
  }, [searchQuery, selectedGenre, selectedLanguage, page]);

  const fetchMovies = async () => {
    setLoading(true);
    setError(null);
    try {
      let response;
      if (searchQuery.trim()) {
        // Full-text search
        response = await api.get(`/movies/search?q=${encodeURIComponent(searchQuery)}`);
        const moviesList = response.data.movies || response.data || [];
        setMovies(Array.isArray(moviesList) ? moviesList : []);
        setHasMore(false);
      } else {
        // Query listing with filters
        const params = new URLSearchParams();
        if (selectedGenre) params.append('genre', selectedGenre);
        if (selectedLanguage) params.append('language', selectedLanguage);
        params.append('page', page.toString());
        params.append('limit', limit.toString());

        response = await api.get(`/movies?${params.toString()}`);
        const data = response.data;
        const moviesList = data.movies || data || [];
        const isArray = Array.isArray(moviesList);
        
        if (page === 1) {
          setMovies(isArray ? moviesList : []);
        } else {
          setMovies((prev) => [...prev, ...(isArray ? moviesList : [])]);
        }
        
        // If we got fewer movies than the limit, there's no more pages
        const count = isArray ? moviesList.length : 0;
        setHasMore(count === limit);
      }
    } catch (err) {
      console.error('Error fetching movies:', err);
      setError('Failed to load movie catalog. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
    setPage(1); // Reset page on new search
  };

  const handleGenreSelect = (genre) => {
    setSelectedGenre(genre === selectedGenre ? '' : genre);
    setPage(1);
  };

  const handleLanguageSelect = (lang) => {
    setSelectedLanguage(lang === selectedLanguage ? '' : lang);
    setPage(1);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8">
      {/* Hero Header banner */}
      <div className="relative rounded-3xl overflow-hidden mb-12 h-64 md:h-80 flex flex-col justify-end p-8 md:p-12 bg-gradient-to-r from-red-950 via-slate-900 to-slate-950 border border-white/5">
        <div className="absolute inset-0 bg-radial-gradient from-transparent to-black/60 pointer-events-none" />
        <div className="relative z-10 max-w-xl">
          <span className="text-red-500 text-xs font-bold tracking-widest uppercase mb-2 block">NOW STREAMING & IN CINEMAS</span>
          <h1 className="text-3xl md:text-5xl font-extrabold font-outfit text-white mb-3">Explore the Latest Blockbusters</h1>
          <p className="text-slate-300 text-sm md:text-base">
            Book tickets for shows in your favorite screens. Instant confirmation, secure checkout, and seat locking.
          </p>
        </div>
      </div>

      {/* Filters & Search Bar Section */}
      <div className="glass rounded-2xl p-6 mb-8 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            placeholder="Search movies by title or description..."
            value={searchQuery}
            onChange={handleSearchChange}
            className="w-full bg-[#080b12] text-white border border-white/10 rounded-xl py-3 pl-11 pr-4 text-sm focus:outline-none focus:border-red-500/50 transition"
          />
          <svg className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>

        {/* Filters Selectors */}
        <div className="flex flex-wrap items-center gap-4">
          {/* Language Select */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 uppercase tracking-wide font-semibold">Language:</span>
            <div className="flex gap-1.5">
              {languages.map((lang) => (
                <button
                  key={lang}
                  onClick={() => handleLanguageSelect(lang)}
                  className={`text-xs px-3 py-1.5 rounded-lg border font-medium transition cursor-pointer ${
                    selectedLanguage === lang
                      ? 'bg-red-600 border-red-500 text-white shadow-lg shadow-red-600/15'
                      : 'bg-[#080b12] border-white/5 text-slate-300 hover:text-white hover:border-white/20'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Genre Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-8">
        <span className="text-xs text-slate-400 uppercase tracking-wide font-semibold whitespace-nowrap">Genre:</span>
        <div className="flex gap-2">
          {genres.map((genre) => (
            <button
              key={genre}
              onClick={() => handleGenreSelect(genre)}
              className={`text-xs px-3.5 py-2 rounded-full border transition whitespace-nowrap cursor-pointer ${
                selectedGenre === genre
                  ? 'bg-white text-black border-white font-semibold'
                  : 'bg-white/5 border-white/5 text-slate-300 hover:text-white hover:border-white/20'
              }`}
            >
              {genre}
            </button>
          ))}
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="bg-red-950/20 border border-red-500/20 text-red-300 rounded-xl p-4 text-center my-6">
          {error}
        </div>
      )}

      {/* Movies Grid */}
      {movies.length === 0 && !loading ? (
        <div className="text-center py-20 text-slate-400">
          <svg className="w-12 h-12 mx-auto mb-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z" />
          </svg>
          <p className="text-lg font-medium">No movies found matching criteria</p>
          <p className="text-sm text-slate-500 mt-1">Try resetting filters or changing search query.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-6">
          {movies.map((movie) => (
            <MovieCard key={movie._id} movie={movie} />
          ))}
        </div>
      )}

      {/* Loading state indicator */}
      {loading && (
        <div className="flex justify-center items-center py-12">
          <div className="w-8 h-8 rounded-full border-2 border-red-500 border-t-transparent animate-spin" />
        </div>
      )}

      {/* Load More pagination button */}
      {hasMore && !loading && !searchQuery && (
        <div className="flex justify-center mt-12">
          <button
            onClick={() => setPage((prev) => prev + 1)}
            className="bg-[#0f1422] hover:bg-[#161d31] text-white border border-white/10 font-semibold text-sm px-6 py-3 rounded-xl transition cursor-pointer"
          >
            Load More Movies
          </button>
        </div>
      )}
    </div>
  );
};

export default HomePage;
