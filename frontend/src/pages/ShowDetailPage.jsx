import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useBooking } from '../context/BookingContext';
import SeatGrid from '../components/SeatGrid';

const ShowDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { lockSeats } = useBooking();

  const [showDetails, setShowDetails] = useState(null);
  const [movieDetails, setMovieDetails] = useState(null);
  const [seatLayout, setSeatLayout] = useState([]);
  const [localSelectedSeats, setLocalSelectedSeats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lockError, setLockError] = useState(null);
  const [locking, setLocking] = useState(false);

  const pollingRef = useRef(null);

  useEffect(() => {
    fetchSeatStatus(true); // Initial load with spinner

    // Setup 15 seconds polling interval
    pollingRef.current = setInterval(() => {
      fetchSeatStatus(false); // Background update
    }, 15000);

    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [id]);

  const fetchSeatStatus = async (initial = false) => {
    if (initial) setLoading(true);
    try {
      const response = await api.get(`/shows/${id}/seats`);
      const { seatLayout: layout, movieId } = response.data;
      
      setShowDetails(response.data);
      setSeatLayout(layout);

      // Fetch movie details if not already loaded
      if (initial && movieId) {
        const movieResp = await api.get(`/movies/${movieId}`);
        setMovieDetails(movieResp.data);
      }

      // Check if any of currently selected seats have been booked/locked by someone else in background
      if (localSelectedSeats.length > 0) {
        const flatLayout = layout.flat();
        const conflictSeats = [];
        const validSelected = localSelectedSeats.filter(seatId => {
          const matched = flatLayout.find(s => s.seatId === seatId);
          if (!matched || matched.status === 'booked' || matched.status === 'locked') {
            conflictSeats.push(seatId);
            return false;
          }
          return true;
        });

        if (conflictSeats.length > 0) {
          setLocalSelectedSeats(validSelected);
          setLockError(`Notice: Seats [${conflictSeats.join(', ')}] were locked/booked by another user and removed from your selection.`);
        }
      }
    } catch (err) {
      console.error('Error fetching seat layout:', err);
      if (initial) setError('Failed to load show seat layout.');
    } finally {
      if (initial) setLoading(false);
    }
  };

  const handleSeatClick = (seat) => {
    if (seat.status === 'booked' || seat.status === 'locked') return;

    setLockError(null);
    setLocalSelectedSeats((prev) => {
      if (prev.includes(seat.seatId)) {
        return prev.filter(id => id !== seat.seatId);
      } else {
        return [...prev, seat.seatId];
      }
    });
  };

  const handleLockSeats = async () => {
    if (!user) {
      // Redirect to login if unauthenticated
      navigate('/login');
      return;
    }

    if (localSelectedSeats.length === 0) {
      setLockError('Please select at least one seat.');
      return;
    }

    setLocking(true);
    setLockError(null);
    try {
      const lockData = {
        _id: id,
        basePrice: showDetails.basePrice,
        ...showDetails
      };
      
      const result = await lockSeats(lockData, localSelectedSeats);
      if (result.success) {
        navigate('/booking/confirm');
      } else {
        setLockError(result.error);
        // Refresh seats on failure to show updated states
        fetchSeatStatus(false);
      }
    } catch (err) {
      setLockError('An error occurred. Please try again.');
    } finally {
      setLocking(false);
    }
  };


  if (loading) {
    return (
      <div className="flex justify-center items-center h-[60vh]">
        <div className="w-8 h-8 rounded-full border-2 border-red-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (error || !showDetails) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center">
        <p className="text-red-400 text-lg mb-4">{error || 'Show details not found.'}</p>
        <Link to="/" className="text-red-500 hover:underline">Back to Catalog</Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8">
      {/* Show Header */}
      <div className="glass rounded-2xl p-6 mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          {movieDetails && (
            <h1 className="text-2xl md:text-3xl font-black font-outfit text-white tracking-wide">{movieDetails.title}</h1>
          )}
          <p className="text-slate-300 text-sm mt-1">
            {showDetails.theatreName} • Screen {showDetails.screenNumber}
          </p>
        </div>
        <div className="bg-slate-900 border border-white/5 rounded-xl px-4 py-2 text-right">
          <span className="text-xs text-slate-400 block uppercase font-bold tracking-wider">Ticket Price</span>
          <span className="text-lg font-black text-red-400 font-outfit">INR {showDetails.basePrice || 250}</span>
        </div>
      </div>

      {/* Grid Layout (Seats & Summary) */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
        
        {/* Left 3 Columns: Interactive Seat Map */}
        <div className="lg:col-span-3 glass rounded-2xl p-8 flex flex-col items-center overflow-x-auto">
          
          {/* Seat Status Legends */}
          <div className="flex flex-wrap gap-6 mb-12 justify-center text-xs">
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-md bg-emerald-950/45 border border-emerald-500/40" />
              <span className="text-slate-300">Available</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-md bg-blue-600 border border-blue-500" />
              <span className="text-slate-300">Selected</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-md bg-amber-950/40 border border-amber-500/30" />
              <span className="text-slate-300">Locked (Other Users)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-md bg-red-950/30 border border-red-500/20" />
              <span className="text-slate-300">Sold</span>
            </div>
          </div>

          {/* Seat Map Layout */}
          <SeatGrid seatLayout={seatLayout} selectedSeats={localSelectedSeats} onSeatClick={handleSeatClick} />

          {/* The Screen Line Curve */}
          <div className="w-full max-w-xl text-center mb-4">
            <div className="w-full h-1 bg-gradient-to-r from-transparent via-red-500 to-transparent rounded-full shadow-[0_0_15px_rgba(239,68,68,0.5)] mb-1" />
            <span className="text-[10px] uppercase font-bold text-slate-500 tracking-widest">SCREEN THIS WAY</span>
          </div>

        </div>

        {/* Right 1 Column: Lock & Confirmation widget */}
        <div className="glass rounded-2xl p-6">
          <h2 className="text-lg font-bold font-outfit text-white mb-6">Booking Summary</h2>

          {lockError && (
            <div className="bg-red-950/20 border border-red-500/20 text-red-300 text-xs rounded-xl p-3 mb-6">
              {lockError}
            </div>
          )}

          <div className="space-y-4 mb-6">
            <div className="flex justify-between text-sm">
              <span className="text-slate-400">Selected Seats:</span>
              <span className="font-bold text-white font-mono">
                {localSelectedSeats.length > 0 ? localSelectedSeats.join(', ') : 'None'}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-400">Ticket Price:</span>
              <span className="text-slate-200">INR {showDetails.basePrice} x {localSelectedSeats.length}</span>
            </div>
            <div className="border-t border-white/5 pt-4 flex justify-between items-end">
              <span className="text-sm text-slate-400">Total Price:</span>
              <span className="text-xl font-black text-white font-outfit">
                INR {showDetails.basePrice * localSelectedSeats.length}
              </span>
            </div>
          </div>

          <button
            onClick={handleLockSeats}
            disabled={localSelectedSeats.length === 0 || locking}
            className="w-full py-3.5 bg-red-600 hover:bg-red-500 disabled:bg-red-800 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl shadow-lg transition cursor-pointer flex items-center justify-center gap-2"
          >
            {locking ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Locking Seats...</span>
              </>
            ) : (
              <span>Proceed to Booking</span>
            )}
          </button>
          
          <p className="text-[10px] text-slate-500 mt-3 text-center">
            Note: Seats will be reserved for 10 minutes once locked.
          </p>
        </div>

      </div>
    </div>
  );
};

export default ShowDetailPage;
