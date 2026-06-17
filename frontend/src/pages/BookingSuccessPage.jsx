import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import api from '../api/axios';
import { useBooking } from '../context/BookingContext';

const BookingSuccessPage = () => {
  const { clearBooking } = useBooking();
  const [searchParams] = useSearchParams();
  const bookingId = searchParams.get('bookingId');

  const [booking, setBooking] = useState(null);
  const [show, setShow] = useState(null);
  const [movie, setMovie] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Clear the booking context on mount so the user can start fresh and prevent lock page redirect loops.
    clearBooking();
  }, []);

  useEffect(() => {
    if (bookingId) {
      fetchBookingDetails();
    } else {
      setLoading(false);
      setError('No Booking ID provided.');
    }
  }, [bookingId]);

  const fetchBookingDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      // 1. Fetch booking record
      const bookingResp = await api.get(`/bookings/${bookingId}`);
      const bookingData = bookingResp.data;
      setBooking(bookingData);

      // 2. Fetch show details
      const showResp = await api.get(`/shows/${bookingData.show_id}`);
      const showData = showResp.data;
      setShow(showData);

      // 3. Fetch movie details
      const movieResp = await api.get(`/movies/${showData.movieId}`);
      setMovie(movieResp.data);
    } catch (err) {
      console.error('Error fetching booking success details:', err);
      setError('Successfully booked! However, we failed to load the detailed receipt on this page. You can view all your tickets on your Profile page.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-[50vh]">
        <div className="w-8 h-8 rounded-full border-2 border-red-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (error && !booking) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 text-center">
        <div className="bg-red-950/20 border border-red-500/20 text-red-300 text-sm rounded-xl p-4 mb-6">
          {error}
        </div>
        <Link to="/" className="text-red-500 hover:underline text-sm font-semibold">Back to Home</Link>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-12">
      
      {/* Green animated check badge */}
      <div className="text-center mb-8 flex flex-col items-center">
        <div className="w-20 h-20 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mb-4 shadow-[0_0_20px_rgba(16,185,129,0.2)]">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-10 h-10">
            <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
          </svg>
        </div>
        <h1 className="text-3xl font-black font-outfit text-white tracking-wide">
          Booking Confirmed!
        </h1>
        <p className="text-sm text-slate-400 mt-1">Your transaction was completed successfully</p>
      </div>

      {/* Ticket Card */}
      <div className="glass rounded-3xl overflow-hidden border border-white/5 shadow-2xl">
        {/* Ticket Header (Movie Backdrop style) */}
        {movie && (
          <div className="relative h-28 bg-slate-900 flex items-end p-6 border-b border-white/5">
            <div className="absolute inset-0 bg-black/60 z-10" />
            <img src={movie.posterUrl} alt={movie.title} className="absolute inset-0 w-full h-full object-cover opacity-30 filter blur-sm" />
            <h2 className="text-xl font-bold font-outfit text-white relative z-20 truncate">{movie.title}</h2>
          </div>
        )}

        {/* Ticket Body details */}
        <div className="p-6 md:p-8 space-y-6">
          <div className="grid grid-cols-2 gap-4 text-xs md:text-sm">
            <div>
              <span className="text-slate-500 uppercase tracking-wider font-bold block mb-1">Booking ID</span>
              <span className="font-mono font-bold text-white text-xs select-all">{booking.id}</span>
            </div>
            <div>
              <span className="text-slate-500 uppercase tracking-wider font-bold block mb-1">Transaction ID</span>
              <span className="font-mono text-slate-300 text-xs truncate block">{booking.payment_id || 'N/A'}</span>
            </div>
            {show && (
              <>
                <div>
                  <span className="text-slate-500 uppercase tracking-wider font-bold block mb-1">Theatre</span>
                  <span className="font-semibold text-white">{show.theatreName}</span>
                </div>
                <div>
                  <span className="text-slate-500 uppercase tracking-wider font-bold block mb-1">Screen / Format</span>
                  <span className="font-semibold text-white">Screen {show.screenNumber} • {show.format}</span>
                </div>
                <div>
                  <span className="text-slate-500 uppercase tracking-wider font-bold block mb-1">Show Time</span>
                  <span className="font-semibold text-white">{show.showTime}</span>
                </div>
                <div>
                  <span className="text-slate-500 uppercase tracking-wider font-bold block mb-1">Show Date</span>
                  <span className="font-semibold text-white">{new Date(show.showDate).toLocaleDateString()}</span>
                </div>
              </>
            )}
          </div>

          {/* Seats layout */}
          <div className="bg-slate-900/60 p-4 rounded-2xl border border-white/5">
            <span className="text-xs text-slate-500 uppercase tracking-wider font-bold block mb-2">Confirmed Seats</span>
            <div className="flex flex-wrap gap-2">
              {booking.seats.map((seatId) => (
                <span key={seatId} className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold font-mono px-3 py-1 rounded-lg text-sm">
                  {seatId}
                </span>
              ))}
            </div>
          </div>

          {/* Price paid */}
          <div className="border-t border-white/5 pt-6 flex justify-between items-center">
            <div>
              <span className="text-xs text-slate-500 uppercase tracking-wider font-bold block">Amount Paid</span>
              <span className="text-xs text-slate-400">Paid via {booking.payment_method || 'Simulator'}</span>
            </div>
            <span className="text-2xl font-black text-white font-outfit">INR {booking.total_amount}</span>
          </div>

          {/* Email Notification note */}
          <p className="text-[10px] text-center text-slate-500 italic">
            A confirmation email and SMS has been sent containing your ticket code.
          </p>

          {/* Back Buttons */}
          <div className="grid grid-cols-2 gap-4 pt-4">
            <Link
              to="/profile"
              className="py-3 px-4 bg-white/5 hover:bg-white/10 text-white font-semibold text-sm rounded-xl border border-white/10 transition text-center"
            >
              View My Tickets
            </Link>
            <Link
              to="/"
              className="py-3 px-4 bg-red-600 hover:bg-red-500 text-white font-semibold text-sm rounded-xl shadow-lg transition text-center"
            >
              Back to Catalog
            </Link>
          </div>

        </div>
      </div>

    </div>
  );
};

export default BookingSuccessPage;
