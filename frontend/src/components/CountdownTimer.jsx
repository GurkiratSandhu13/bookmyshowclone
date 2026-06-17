import React from 'react';
import { useBooking } from '../context/BookingContext';

const CountdownTimer = () => {
  const { timerSeconds, lockToken } = useBooking();

  if (!lockToken || timerSeconds === null) return null;

  const formatTime = (totalSeconds) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const isLowTime = timerSeconds < 120; // 2 minutes

  return (
    <div className={`flex items-center gap-2 px-4 py-2 rounded-xl border font-bold font-mono transition duration-300 ${
      isLowTime
        ? 'bg-red-950/45 border-red-500/35 text-red-500 shadow-[0_0_15px_rgba(239,68,68,0.2)] animate-pulse'
        : 'bg-slate-900 border-white/5 text-emerald-400'
    }`}>
      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
      </svg>
      <span>{formatTime(timerSeconds)}</span>
    </div>
  );
};

export default CountdownTimer;
