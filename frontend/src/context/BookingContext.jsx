import React, { createContext, useState, useEffect, useContext } from 'react';
import api from '../api/axios';

const BookingContext = createContext(null);

export const BookingProvider = ({ children }) => {
  const [selectedShow, setSelectedShow] = useState(null);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [lockToken, setLockToken] = useState(null);
  const [timerSeconds, setTimerSeconds] = useState(null);
  const [showTimeoutModal, setShowTimeoutModal] = useState(false);

  // Restore booking state from localStorage on load
  useEffect(() => {
    const savedShow = localStorage.getItem('bms_booking_show');
    const savedSeats = localStorage.getItem('bms_booking_seats');
    const savedToken = localStorage.getItem('bms_booking_lock_token');
    const expiresAt = localStorage.getItem('bms_booking_expires_at');

    if (savedShow) {
      const parsedShow = JSON.parse(savedShow);
      console.log('BookingContext - Restored show from localStorage:', parsedShow);
      setSelectedShow(parsedShow);
    }
    if (savedSeats) setSelectedSeats(JSON.parse(savedSeats));
    if (savedToken) setLockToken(savedToken);

    if (expiresAt) {
      const remaining = Math.max(0, Math.floor((parseInt(expiresAt) - Date.now()) / 1000));
      if (remaining > 0) {
        setTimerSeconds(remaining);
      } else {
        // Already expired
        clearBooking();
      }
    }
  }, []);

  // Timer interval effect
  useEffect(() => {
    let interval = null;

    if (lockToken && timerSeconds !== null) {
      interval = setInterval(() => {
        const expiresAt = localStorage.getItem('bms_booking_expires_at');
        if (expiresAt) {
          const remaining = Math.max(0, Math.floor((parseInt(expiresAt) - Date.now()) / 1000));
          setTimerSeconds(remaining);

          if (remaining === 0) {
            clearInterval(interval);
            handleExpiration();
          }
        } else {
          setTimerSeconds(null);
          clearInterval(interval);
        }
      }, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [lockToken, timerSeconds]);

  const handleExpiration = () => {
    setShowTimeoutModal(true);
    clearBooking();
  };

  const clearBooking = () => {
    setSelectedShow(null);
    setSelectedSeats([]);
    setLockToken(null);
    setTimerSeconds(null);
    localStorage.removeItem('bms_booking_show');
    localStorage.removeItem('bms_booking_seats');
    localStorage.removeItem('bms_booking_lock_token');
    localStorage.removeItem('bms_booking_expires_at');
  };

  const lockSeats = async (show, seatsList) => {
    try {
      const response = await api.post('/bookings/lock-seats', {
        showId: show._id,
        seats: seatsList,
      });

      const { lockToken: token, expiresIn } = response.data;
      const expiresAt = Date.now() + expiresIn * 1000;

      // Update state
      console.log('BookingContext - setSelectedShow called with object:', show);
      setSelectedShow(show);
      setSelectedSeats(seatsList);
      setLockToken(token);
      setTimerSeconds(expiresIn);

      // Persist in localStorage
      localStorage.setItem('bms_booking_show', JSON.stringify(show));
      localStorage.setItem('bms_booking_seats', JSON.stringify(seatsList));
      localStorage.setItem('bms_booking_lock_token', token);
      localStorage.setItem('bms_booking_expires_at', expiresAt.toString());

      return { success: true };
    } catch (err) {
      const errMsg = err.response?.data?.error || err.message || 'Failed to lock seats';
      return { success: false, error: errMsg };
    }
  };

  return (
    <BookingContext.Provider
      value={{
        selectedShow,
        selectedSeats,
        lockToken,
        timerSeconds,
        showTimeoutModal,
        setShowTimeoutModal,
        lockSeats,
        clearBooking,
      }}
    >
      {children}
    </BookingContext.Provider>
  );
};

export const useBooking = () => useContext(BookingContext);
