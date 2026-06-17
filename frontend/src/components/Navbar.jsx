import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useBooking } from '../context/BookingContext';
import CountdownTimer from './CountdownTimer';

const Navbar = () => {
  const { user, logout } = useAuth();
  const { lockToken } = useBooking();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <nav className="glass sticky top-0 z-40 border-b border-white/5 py-4 px-6 md:px-12 flex items-center justify-between">
      {/* Brand Logo */}
      <div className="flex items-center gap-3">
        <Link to="/" className="text-2xl font-black font-outfit tracking-wider text-white flex items-center gap-1">
          BOOK<span className="text-red-500 bg-red-500/10 px-2 py-0.5 rounded border border-red-500/20">MY</span>SHOW
        </Link>
      </div>

      {/* Center Section: Active Ticket Timer */}
      {lockToken && (
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold tracking-wide text-slate-400 uppercase hidden sm:inline">Lock Expires In:</span>
          <CountdownTimer />
        </div>
      )}

      {/* Right Section: Auth & Profile */}
      <div className="flex items-center gap-6">
        <Link to="/" className="text-sm font-medium text-slate-300 hover:text-white transition">Home</Link>
        {user ? (
          <>
            <Link to="/profile" className="text-sm font-medium text-slate-300 hover:text-white transition flex items-center gap-1.5">
              <span className="w-5 h-5 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center text-xs font-bold text-red-400 capitalize">
                {user.name.charAt(0)}
              </span>
              <span>{user.name}</span>
            </Link>
            <button
              onClick={handleLogout}
              className="text-sm font-medium bg-white/5 hover:bg-white/10 text-white border border-white/10 px-4 py-2 rounded-lg transition"
            >
              Logout
            </button>
          </>
        ) : (
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="text-sm font-medium text-slate-300 hover:text-white transition px-3 py-2"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="text-sm font-medium bg-red-600 hover:bg-red-500 text-white px-4.5 py-2 rounded-lg transition shadow-lg shadow-red-600/15"
            >
              Register
            </Link>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
