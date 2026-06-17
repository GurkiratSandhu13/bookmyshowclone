import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

const MovieDetailPage = () => {
  const { id } = useParams();
  const { user } = useAuth();
  
  const [movie, setMovie] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [shows, setShows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showsLoading, setShowsLoading] = useState(false);
  const [error, setError] = useState(null);

  // Review form states
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');

  // Shows filters
  const [selectedCity, setSelectedCity] = useState('Mumbai');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);

  const cities = ['Mumbai', 'Delhi', 'Bangalore', 'Pune', 'Hyderabad', 'Chennai'];

  // Generate next 7 days for filtering
  const getNextDays = () => {
    const days = [];
    const today = new Date();
    for (let i = 0; i < 7; i++) {
      const date = new Date(today);
      date.setDate(today.getDate() + i);
      days.push({
        label: date.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' }),
        value: date.toISOString().split('T')[0],
      });
    }
    return days;
  };
  const dates = getNextDays();

  const getShowPriceString = (show) => {
    if (!show || !show.tierPricing) return 'Price unavailable';
    const prices = Object.values(show.tierPricing).filter(p => typeof p === 'number');
    if (prices.length === 0) return 'Price unavailable';
    const minPrice = Math.min(...prices);
    return `INR ${minPrice}+`;
  };

  useEffect(() => {
    fetchMovieDetails();
    fetchMovieReviews();
  }, [id]);

  useEffect(() => {
    fetchShows();
  }, [id, selectedCity, selectedDate]);

  const fetchMovieDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.get(`/movies/${id}`);
      setMovie(response.data);
    } catch (err) {
      console.error('Error fetching movie details:', err);
      setError('Failed to load movie details.');
    } finally {
      setLoading(false);
    }
  };

  const fetchMovieReviews = async () => {
    try {
      const response = await api.get(`/movies/${id}/reviews`);
      // Sort reviews newest first
      const sortedReviews = response.data.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      setReviews(sortedReviews);
    } catch (err) {
      console.error('Error fetching reviews:', err);
    }
  };

  const fetchShows = async () => {
    setShowsLoading(true);
    try {
      const response = await api.get(`/shows?movieId=${id}&city=${selectedCity}&date=${selectedDate}`);
      setShows(response.data);
    } catch (err) {
      console.error('Error fetching shows:', err);
    } finally {
      setShowsLoading(false);
    }
  };

  const handleAddReview = async (e) => {
    e.preventDefault();
    if (!reviewComment.trim()) {
      setReviewError('Please write a review comment.');
      return;
    }

    setSubmittingReview(true);
    setReviewError('');
    try {
      await api.post(`/movies/${id}/reviews`, {
        rating: reviewRating,
        comment: reviewComment,
      });
      // Reset form & refresh details + reviews
      setReviewComment('');
      setReviewRating(5);
      await fetchMovieDetails(); // Recalculate average rating
      await fetchMovieReviews();
    } catch (err) {
      setReviewError(err.response?.data?.error || 'Failed to submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  // Group shows by Theatre
  const getGroupedShows = () => {
    const grouped = {};
    shows.forEach((show) => {
      const theatreName = show.theatreId?.name || 'Theatre';
      const theatreId = show.theatreId?._id || 'unknown';
      const screenLayout = show.theatreId?.screens?.find(s => s.screenNumber === show.screenNumber);
      
      if (!grouped[theatreId]) {
        grouped[theatreId] = {
          name: theatreName,
          address: show.theatreId?.address || '',
          showsList: [],
        };
      }
      grouped[theatreId].showsList.push(show);
    });
    return Object.values(grouped);
  };
  const groupedTheatres = getGroupedShows();

  if (loading) {
    return (
      <div className="flex justify-center items-center h-[50vh]">
        <div className="w-8 h-8 rounded-full border-2 border-red-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (error || !movie) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center">
        <p className="text-red-400 text-lg mb-4">{error || 'Movie not found.'}</p>
        <Link to="/" className="text-red-500 hover:underline">Back to Home</Link>
      </div>
    );
  }

  return (
    <div className="w-full">
      {/* Backdrop Hero Frame */}
      <div className="relative w-full h-[350px] md:h-[450px] bg-slate-950 overflow-hidden">
        <div className="absolute inset-0 bg-[#0b0f19]/80 backdrop-blur-sm z-10" />
        <img
          src={movie.posterUrl}
          alt={movie.title}
          className="w-full h-full object-cover opacity-25 filter blur-md"
        />
        
        {/* Hero Content Grid */}
        <div className="absolute inset-0 z-20 max-w-7xl mx-auto px-4 md:px-8 flex items-end pb-8">
          <div className="flex flex-col md:flex-row gap-8 items-start md:items-end w-full">
            {/* Poster Frame */}
            <div className="w-36 md:w-56 shrink-0 aspect-[2/3] rounded-2xl overflow-hidden border border-white/10 shadow-2xl relative -mb-16 md:-mb-24 z-30">
              <img src={movie.posterUrl} alt={movie.title} className="w-full h-full object-cover" />
            </div>

            {/* Info Container */}
            <div className="flex-1 pb-2">
              <h1 className="text-3xl md:text-5xl font-black font-outfit text-white mb-3 tracking-wide">{movie.title}</h1>
              
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-slate-300 text-xs md:text-sm mb-4">
                {movie.rating !== undefined && (
                  <span className="flex items-center gap-1 font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/25">
                    ★ {movie.rating.toFixed(1)}/10
                  </span>
                )}
                <span>•</span>
                <span>{movie.duration} mins</span>
                <span>•</span>
                <span>{movie.genre.join(', ')}</span>
                <span>•</span>
                <span className="capitalize">{movie.language.join(', ')}</span>
                <span>•</span>
                <span>Released: {new Date(movie.releaseDate).toLocaleDateString()}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid Section */}
      <div className="max-w-7xl mx-auto px-4 md:px-8 pt-24 pb-12 grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left 2 Columns: Shows & Details */}
        <div className="lg:col-span-2 space-y-10">
          
          {/* Description */}
          <div className="glass rounded-2xl p-6 md:p-8">
            <h2 className="text-xl font-bold font-outfit text-white mb-4">About the Movie</h2>
            <p className="text-sm leading-relaxed text-slate-300">{movie.description}</p>
          </div>

          {/* Cast */}
          {movie.cast && movie.cast.length > 0 && (
            <div className="glass rounded-2xl p-6 md:p-8">
              <h2 className="text-xl font-bold font-outfit text-white mb-4">Cast</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {movie.cast.map((member, idx) => (
                  <div key={idx} className="bg-slate-900/60 p-3.5 rounded-xl border border-white/5 flex flex-col justify-center">
                    <span className="text-sm font-semibold text-white truncate">{member.name}</span>
                    <span className="text-xs text-slate-400 mt-0.5 truncate">{member.role}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Showtime Ticket Selection section */}
          <div className="glass rounded-2xl p-6 md:p-8">
            <h2 className="text-xl font-bold font-outfit text-white mb-6">Book Tickets</h2>

            {/* City & Date selectors */}
            <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center border-b border-white/5 pb-6 mb-6">
              {/* City */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 uppercase tracking-wide font-bold">City:</span>
                <select
                  value={selectedCity}
                  onChange={(e) => setSelectedCity(e.target.value)}
                  className="bg-[#080b12] text-sm text-white border border-white/10 rounded-lg px-3 py-1.5 focus:outline-none"
                >
                  {cities.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              {/* Date selection list */}
              <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-2 md:pb-0">
                {dates.map((d) => (
                  <button
                    key={d.value}
                    onClick={() => setSelectedDate(d.value)}
                    className={`text-xs px-3.5 py-2 rounded-xl border font-semibold whitespace-nowrap transition cursor-pointer ${
                      selectedDate === d.value
                        ? 'bg-red-600 border-red-500 text-white shadow-lg'
                        : 'bg-[#080b12] border-white/5 text-slate-300 hover:text-white'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Grouped Shows List */}
            {showsLoading ? (
              <div className="flex justify-center py-12">
                <div className="w-6 h-6 rounded-full border-2 border-red-500 border-t-transparent animate-spin" />
              </div>
            ) : groupedTheatres.length === 0 ? (
              <div className="text-center py-12 text-slate-400 text-sm">
                No shows available for {selectedCity} on this date.
              </div>
            ) : (
              <div className="space-y-6">
                {groupedTheatres.map((theatre, idx) => (
                  <div key={idx} className="border-b border-white/5 pb-6 last:border-b-0 last:pb-0">
                    <div className="mb-3">
                      <h3 className="font-bold text-white text-base md:text-lg">{theatre.name}</h3>
                      <p className="text-slate-400 text-xs mt-0.5">{theatre.address}</p>
                    </div>

                    <div className="flex flex-wrap gap-3">
                      {theatre.showsList.map((show) => (
                        <Link
                          key={show._id}
                          to={`/shows/${show._id}`}
                          className="bg-slate-900 hover:bg-slate-800 border border-white/5 hover:border-red-500/35 rounded-xl p-3 flex flex-col items-center gap-1 transition min-w-[95px] text-center"
                        >
                          <span className="text-sm font-bold text-white">{show.showTime}</span>
                          <span className="text-[10px] uppercase font-semibold text-slate-400">{show.format}</span>
                          <span className="text-[10px] font-bold text-red-400 mt-1">{getShowPriceString(show)}</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

          </div>
        </div>

        {/* Right 1 Column: Interactive Reviews */}
        <div className="space-y-6">
          <div className="glass rounded-2xl p-6">
            <h2 className="text-lg font-bold font-outfit text-white mb-6">User Reviews</h2>

            {/* Add Review Form */}
            {user ? (
              <form onSubmit={handleAddReview} className="space-y-4 mb-8 pb-8 border-b border-white/5">
                <h3 className="text-sm font-semibold text-white">Write a Review</h3>

                {reviewError && (
                  <p className="text-red-400 text-xs">{reviewError}</p>
                )}

                {/* Rating selection */}
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Rating: {reviewRating}/10</label>
                  <input
                    type="range"
                    min="1"
                    max="10"
                    value={reviewRating}
                    onChange={(e) => setReviewRating(parseInt(e.target.value))}
                    className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-red-500"
                  />
                </div>

                {/* Comment box */}
                <div>
                  <textarea
                    rows="3"
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Tell us what you liked or disliked..."
                    className="w-full bg-[#080b12] text-white border border-white/10 rounded-xl p-3 text-xs focus:outline-none focus:border-red-500/50 transition resize-none"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingReview}
                  className="w-full py-2 bg-red-600 hover:bg-red-500 disabled:bg-red-800 text-white font-semibold text-xs rounded-lg transition"
                >
                  {submittingReview ? 'Submitting...' : 'Submit Review'}
                </button>
              </form>
            ) : (
              <div className="bg-[#080b12] rounded-xl p-4 text-center text-xs text-slate-400 mb-8 border border-white/5">
                Please <Link to="/login" className="text-red-500 hover:underline font-semibold">Sign In</Link> to write a review.
              </div>
            )}

            {/* Reviews List */}
            {reviews.length === 0 ? (
              <p className="text-center py-6 text-slate-500 text-xs">No reviews submitted yet.</p>
            ) : (
              <div className="space-y-4 max-h-[400px] overflow-y-auto pr-1">
                {reviews.map((r, idx) => (
                  <div key={idx} className="bg-slate-900/40 p-4 rounded-xl border border-white/5">
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <span className="text-xs font-semibold text-white block capitalize">{r.userName}</span>
                        <span className="text-[10px] text-slate-500">{new Date(r.createdAt).toLocaleDateString()}</span>
                      </div>
                      <span className="text-xs font-extrabold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/25">
                        ★ {r.rating}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300">{r.comment}</p>
                  </div>
                ))}
              </div>
            )}

          </div>
        </div>

      </div>
    </div>
  );
};

export default MovieDetailPage;
