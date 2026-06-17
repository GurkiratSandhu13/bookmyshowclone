import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

const ProfilePage = () => {
  const { user } = useAuth();
  
  const [bookings, setBookings] = useState([]);
  const [resolvedBookings, setResolvedBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);

  useEffect(() => {
    fetchBookings();
  }, []);

  const fetchBookings = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.get('/bookings/user/my-bookings');
      const bookingsList = response.data;
      setBookings(bookingsList);
      
      // Resolve show and movie details for each booking dynamically
      await resolveBookingDetails(bookingsList);
    } catch (err) {
      console.error('Error fetching bookings:', err);
      setError('Failed to retrieve booking history.');
    } finally {
      setLoading(false);
    }
  };

  const resolveBookingDetails = async (list) => {
    try {
      const resolved = await Promise.all(
        list.map(async (booking) => {
          try {
            // 1. Get show details
            const showResp = await api.get(`/shows/${booking.show_id}`);
            const show = showResp.data;

            // 2. Get movie details
            const movieResp = await api.get(`/movies/${show.movieId}`);
            const movie = movieResp.data;

            return {
              ...booking,
              show,
              movie,
            };
          } catch (err) {
            console.warn(`Failed to resolve show/movie details for show ID ${booking.show_id}:`, err.message);
            return {
              ...booking,
              show: null,
              movie: null,
            };
          }
        })
      );
      setResolvedBookings(resolved);
    } catch (err) {
      console.error('Error resolving booking metadata:', err);
      // Fallback to unresolved
      setResolvedBookings(list.map(b => ({ ...b, show: null, movie: null })));
    }
  };

  const handleCancelBooking = async (bookingId) => {
    const confirmCancel = window.confirm('Are you sure you want to cancel this booking? You will receive a full refund.');
    if (!confirmCancel) return;

    setCancellingId(bookingId);
    try {
      await api.post(`/bookings/${bookingId}/cancel`);
      alert('Booking cancelled successfully and refund initiated.');
      
      // Reload booking list
      await fetchBookings();
    } catch (err) {
      console.error('Error cancelling booking:', err);
      alert(err.response?.data?.error || 'Failed to cancel booking.');
    } finally {
      setCancellingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-[50vh]">
        <div className="w-8 h-8 rounded-full border-2 border-red-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      
      {/* Profile Overview Card */}
      <div className="glass rounded-3xl p-8 mb-12 flex flex-col md:flex-row items-center gap-6 border border-white/5 shadow-2xl">
        <div className="w-20 h-20 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-500 text-3xl font-bold font-outfit uppercase">
          {user?.name.charAt(0)}
        </div>
        <div className="text-center md:text-left">
          <h1 className="text-2xl font-black font-outfit text-white tracking-wide">{user?.name}</h1>
          <p className="text-slate-400 text-sm">{user?.email}</p>
          <div className="mt-2 flex items-center justify-center md:justify-start gap-2">
            <span className="text-[10px] uppercase font-bold tracking-widest bg-red-500/10 border border-red-500/20 text-red-400 px-2.5 py-0.5 rounded-full">
              {user?.role} Role
            </span>
          </div>
        </div>
      </div>

      {/* Booking History list */}
      <div className="space-y-6">
        <h2 className="text-xl font-bold font-outfit text-white mb-6 border-b border-white/5 pb-4">
          Booking History
        </h2>

        {error && (
          <div className="bg-red-950/20 border border-red-500/20 text-red-300 rounded-xl p-4 text-center">
            {error}
          </div>
        )}

        {resolvedBookings.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-sm glass rounded-2xl">
            No bookings found. You haven't booked any tickets yet.
          </div>
        ) : (
          <div className="space-y-6">
            {resolvedBookings.map((booking) => {
              const isConfirmed = booking.status === 'confirmed';
              const isCancelled = booking.status === 'cancelled';
              
              return (
                <div
                  key={booking.id}
                  className={`glass rounded-2xl overflow-hidden border transition relative flex flex-col md:flex-row ${
                    isCancelled
                      ? 'border-white/5 opacity-60'
                      : 'border-white/5 hover:border-red-500/15'
                  }`}
                >
                  
                  {/* Left Section: Movie Info/Poster */}
                  <div className="w-full md:w-48 bg-slate-950/50 aspect-video md:aspect-[3/4] overflow-hidden shrink-0 border-r border-white/5 relative">
                    {booking.movie?.posterUrl ? (
                      <img
                        src={booking.movie.posterUrl}
                        alt={booking.movie.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-slate-900 text-slate-600 text-xs">
                        No Poster
                      </div>
                    )}
                    {/* Status Badge */}
                    <div className="absolute top-3 left-3 z-10">
                      <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                        isConfirmed
                          ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
                          : isCancelled
                          ? 'bg-slate-500/10 border-slate-500/20 text-slate-400'
                          : 'bg-red-500/10 border-red-500/20 text-red-400'
                      }`}>
                        {booking.status}
                      </span>
                    </div>
                  </div>

                  {/* Right Section: Details Summary */}
                  <div className="p-6 md:p-8 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="font-extrabold text-white text-lg font-outfit mb-2">
                        {booking.movie?.title || `Show ID: ${booking.show_id}`}
                      </h3>
                      
                      <div className="space-y-1.5 text-xs text-slate-300">
                        {booking.show && (
                          <>
                            <p>Theatre: <span className="font-semibold text-white">{booking.show.theatreName}</span></p>
                            <p>Screen: <span className="font-semibold text-white">Screen {booking.show.screenNumber} • {booking.show.format}</span></p>
                            <p>Show: <span className="font-semibold text-white">{booking.show.showTime} • {new Date(booking.show.showDate).toLocaleDateString()}</span></p>
                          </>
                        )}
                        <p>Seats: <span className="font-mono font-bold text-white">{booking.seats.join(', ')}</span></p>
                        <p>Booked At: <span className="font-semibold text-slate-400">{new Date(booking.booked_at).toLocaleString()}</span></p>
                        <p className="truncate text-slate-500 font-mono text-[10px]">Booking Code: {booking.id}</p>
                      </div>
                    </div>

                    {/* Price and Cancellation Action */}
                    <div className="border-t border-white/5 pt-4 mt-6 flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
                      <div>
                        <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold block">Total Paid</span>
                        <span className="text-lg font-black text-white font-outfit">INR {booking.total_amount}</span>
                      </div>
                      
                      {isConfirmed && (
                        <button
                          onClick={() => handleCancelBooking(booking.id)}
                          disabled={cancellingId === booking.id}
                          className="px-4 py-2 bg-white/5 hover:bg-red-500/10 text-slate-400 hover:text-red-400 border border-white/10 hover:border-red-500/20 rounded-lg text-xs font-semibold transition cursor-pointer"
                        >
                          {cancellingId === booking.id ? 'Refunding...' : 'Cancel Booking'}
                        </button>
                      )}
                    </div>
                  </div>

                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
};

export default ProfilePage;
