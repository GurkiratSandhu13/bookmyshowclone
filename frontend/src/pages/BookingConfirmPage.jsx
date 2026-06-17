import React, { useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useBooking } from '../context/BookingContext';
import CountdownTimer from '../components/CountdownTimer';

const BookingConfirmPage = () => {
  const { selectedShow, selectedSeats, lockToken, timerSeconds } = useBooking();
  const navigate = useNavigate();

  // Redirect to home if no active booking is locked
  useEffect(() => {
    if (!lockToken || !selectedShow) {
      navigate('/');
    }
  }, [lockToken, selectedShow, navigate]);

  if (!selectedShow) return null;

  const basePrice = selectedShow.basePrice;
  const isPriceValid = basePrice !== undefined && basePrice !== null && !isNaN(Number(basePrice));
  
  if (!isPriceValid) {
    console.error('BookingConfirmPage: basePrice is missing or invalid in selectedShow', selectedShow);
  }

  const totalAmount = isPriceValid ? Number(basePrice) * selectedSeats.length : null;

  return (
    <div className="max-w-2xl mx-auto px-4 py-12">
      {/* Page Title */}
      <h1 className="text-3xl font-black font-outfit text-white mb-8 text-center tracking-wide">
        Confirm Your Booking
      </h1>

      {/* Ticket Details summary */}
      <div className="glass rounded-3xl p-8 relative overflow-hidden border border-white/5 shadow-2xl">
        <div className="absolute top-0 right-0 bg-red-600/10 border-l border-b border-red-500/20 text-red-400 text-xs px-4 py-2 font-mono font-bold uppercase tracking-wider rounded-bl-2xl">
          Seat Reservation Active
        </div>

        {/* Show Details */}
        <div className="mb-6 border-b border-white/5 pb-6">
          <h2 className="text-xl font-bold font-outfit text-white mb-1">Show Details</h2>
          <div className="space-y-1 text-sm text-slate-300">
            <p className="text-slate-400">Movie ID: <span className="font-mono">{selectedShow.movieId}</span></p>
            <p>Theatre: <span className="font-semibold text-white">{selectedShow.theatreName}</span></p>
            <p>Screen: <span className="font-semibold text-white">{selectedShow.screenNumber}</span></p>
            <p>Date: <span className="font-semibold text-white">{selectedShow.showDate ? new Date(selectedShow.showDate).toLocaleDateString() : ''}</span></p>
            <p>Time: <span className="font-semibold text-white">{selectedShow.showTime}</span></p>
          </div>
        </div>

        {/* Selected Seats */}
        <div className="mb-6 border-b border-white/5 pb-6">
          <h2 className="text-xl font-bold font-outfit text-white mb-2">Selected Seats</h2>
          <div className="flex flex-wrap gap-2">
            {selectedSeats.map((seatId) => (
              <span key={seatId} className="bg-red-500/15 border border-red-500/30 text-red-400 font-bold font-mono px-3 py-1 rounded-lg text-sm">
                {seatId}
              </span>
            ))}
          </div>
        </div>

        {/* Lock Expiry Timer */}
        <div className="mb-8 bg-slate-900/60 p-4 rounded-xl border border-white/5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
            <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Seats lock expires in:</span>
          </div>
          <CountdownTimer />
        </div>

        {/* Total Price Widget */}
        <div className="mb-8 border-t border-white/5 pt-6 flex justify-between items-end">
          <div>
            <span className="text-xs text-slate-400 block uppercase font-bold tracking-wider">Total Booking Amount</span>
            <span className="text-xs text-slate-400">
              {isPriceValid ? `INR ${basePrice} x ${selectedSeats.length} ticket(s)` : 'Price details unavailable'}
            </span>
          </div>
          <span className="text-2xl font-black text-white font-outfit">
            {isPriceValid ? `INR ${totalAmount}` : 'Price unavailable'}
          </span>
        </div>

        {/* Navigation triggers */}
        <div className="grid grid-cols-2 gap-4">
          <Link
            to={`/shows/${selectedShow._id}`}
            className="py-3 px-4 bg-white/5 hover:bg-white/10 text-white font-semibold text-sm rounded-xl border border-white/10 transition text-center"
          >
            Change Seats
          </Link>
          <button
            onClick={() => navigate('/booking/payment')}
            className="py-3 px-4 bg-red-600 hover:bg-red-500 text-white font-semibold text-sm rounded-xl shadow-lg shadow-red-600/15 transition cursor-pointer text-center"
          >
            Proceed to Payment
          </button>
        </div>

      </div>
    </div>
  );
};

export default BookingConfirmPage;
