import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useBooking } from '../context/BookingContext';

const ReleaseTimerModal = () => {
  const { showTimeoutModal, setShowTimeoutModal } = useBooking();
  const navigate = useNavigate();

  if (!showTimeoutModal) return null;

  const handleClose = () => {
    setShowTimeoutModal(false);
    navigate('/');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-[#04060b]/80 backdrop-blur-sm" />

      {/* Modal Card */}
      <div className="glass-premium relative max-w-md w-full rounded-2xl p-6 text-center shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        {/* Warning Icon */}
        <div className="mx-auto w-16 h-16 mb-4 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-500">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
          </svg>
        </div>

        {/* Modal Title */}
        <h3 className="text-xl font-bold font-outfit text-white mb-2">Reservation Expired</h3>
        
        {/* Modal Body */}
        <p className="text-sm text-slate-300 mb-6">
          Your seats have been released. Please select again.
        </p>

        {/* Confirm Action Button */}
        <button
          onClick={handleClose}
          className="w-full py-3 px-4 font-semibold text-sm bg-red-600 hover:bg-red-500 text-white rounded-xl shadow-lg shadow-red-600/15 transition cursor-pointer"
        >
          Select Seats Again
        </button>
      </div>
    </div>
  );
};

export default ReleaseTimerModal;
