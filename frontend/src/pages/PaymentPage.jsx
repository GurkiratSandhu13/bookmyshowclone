import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/axios';
import { useBooking } from '../context/BookingContext';
import CountdownTimer from '../components/CountdownTimer';

const PaymentPage = () => {
  const { selectedShow, selectedSeats, lockToken, timerSeconds, clearBooking } = useBooking();
  const navigate = useNavigate();

  const [paymentMethod, setPaymentMethod] = useState('card');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState(null);

  // Redirect to home if no active booking is locked
  useEffect(() => {
    if (!lockToken || !selectedShow) {
      navigate('/');
    }
  }, [lockToken, selectedShow, navigate]);

  if (!selectedShow) return null;

  const totalAmount = selectedShow.basePrice * selectedSeats.length;

  const handlePaymentSubmit = async (e) => {
    e.preventDefault();
    setProcessing(true);
    setError(null);

    const requestPayload = { lockToken, paymentMethod };
    console.log('POST /bookings - Request Payload:', requestPayload);

    try {
      const response = await api.post('/bookings', requestPayload);
      console.log('POST /bookings - Response Data:', response.data);

      const { bookingId, status } = response.data;
      if (status === 'confirmed') {
        // Redirect to success - we let BookingSuccessPage clear the BookingContext on mount to avoid race conditions.
        navigate(`/booking/success?bookingId=${bookingId}`);
      } else {
        const detail = `Payment status returned: ${status}`;
        console.error(detail);
        setError(`Payment failed: ${detail}. Please select your seats and try again.`);
      }
    } catch (err) {
      console.error('POST /bookings - Error Response:', err.response?.data || err);
      const errMsg = err.response?.data?.error || 'Payment failed. Please try again.';
      setError(errMsg);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-black font-outfit text-white mb-8 text-center tracking-wide">
        Secure Checkout
      </h1>

      <div className="glass rounded-3xl p-8 border border-white/5 shadow-2xl space-y-6">
        
        {/* Reservation expiry countdown */}
        <div className="bg-red-950/20 border border-red-500/20 p-4 rounded-2xl flex items-center justify-between">
          <span className="text-xs text-red-300 font-bold uppercase tracking-wider">Complete payment within:</span>
          <CountdownTimer />
        </div>

        {/* Amount Summary */}
        <div className="bg-slate-900/60 p-4 rounded-2xl border border-white/5 flex justify-between items-center">
          <div>
            <span className="text-xs text-slate-400 block uppercase font-bold tracking-wider">Amount Payable</span>
            <span className="text-xs text-slate-400 font-medium">Tickets: {selectedSeats.join(', ')}</span>
          </div>
          <span className="text-xl font-black text-white font-outfit">INR {totalAmount}</span>
        </div>

        {error && (
          <div className="bg-red-950/25 border border-red-500/20 text-red-300 text-xs rounded-xl p-4">
            {error}
          </div>
        )}

        {/* Payment Methods form */}
        <form onSubmit={handlePaymentSubmit} className="space-y-6">
          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wide mb-3">
              Select Payment Method
            </label>
            <div className="space-y-3">
              {/* Credit/Debit Card option */}
              <label className={`flex items-center justify-between p-4 rounded-xl border transition cursor-pointer ${
                paymentMethod === 'card'
                  ? 'bg-red-950/20 border-red-500 text-white'
                  : 'bg-[#080b12] border-white/10 text-slate-300 hover:border-white/20'
              }`}>
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="card"
                    checked={paymentMethod === 'card'}
                    onChange={() => setPaymentMethod('card')}
                    className="accent-red-500"
                  />
                  <div>
                    <span className="text-sm font-semibold block">Credit / Debit Card</span>
                    <span className="text-[10px] text-slate-400">Visa, Mastercard, RuPay, Maestro</span>
                  </div>
                </div>
                {/* Simulated Payment Success Rate Label */}
                <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 font-bold uppercase">90% Success Rate</span>
              </label>

              {/* UPI option */}
              <label className={`flex items-center justify-between p-4 rounded-xl border transition cursor-pointer ${
                paymentMethod === 'upi'
                  ? 'bg-red-950/20 border-red-500 text-white'
                  : 'bg-[#080b12] border-white/10 text-slate-300 hover:border-white/20'
              }`}>
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="upi"
                    checked={paymentMethod === 'upi'}
                    onChange={() => setPaymentMethod('upi')}
                    className="accent-red-500"
                  />
                  <div>
                    <span className="text-sm font-semibold block">UPI</span>
                    <span className="text-[10px] text-slate-400">Google Pay, PhonePe, Paytm, BHIM</span>
                  </div>
                </div>
                <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 font-bold uppercase">90% Success Rate</span>
              </label>

              {/* NetBanking option */}
              <label className={`flex items-center justify-between p-4 rounded-xl border transition cursor-pointer ${
                paymentMethod === 'netbanking'
                  ? 'bg-red-950/20 border-red-500 text-white'
                  : 'bg-[#080b12] border-white/10 text-slate-300 hover:border-white/20'
              }`}>
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="netbanking"
                    checked={paymentMethod === 'netbanking'}
                    onChange={() => setPaymentMethod('netbanking')}
                    className="accent-red-500"
                  />
                  <div>
                    <span className="text-sm font-semibold block">Net Banking</span>
                    <span className="text-[10px] text-slate-400">All major Indian banks supported</span>
                  </div>
                </div>
                <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 font-bold uppercase">90% Success Rate</span>
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={processing}
            className="w-full py-3.5 bg-red-600 hover:bg-red-500 disabled:bg-red-800 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl shadow-lg shadow-red-600/15 transition cursor-pointer flex items-center justify-center gap-2"
          >
            {processing ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Simulating Transaction...</span>
              </>
            ) : (
              <span>Simulate Pay Now</span>
            )}
          </button>
        </form>

        <div className="text-center">
          <Link to="/" className="text-xs text-slate-400 hover:text-white transition">
            Cancel Booking
          </Link>
        </div>

      </div>
    </div>
  );
};

export default PaymentPage;
