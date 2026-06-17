import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { BookingProvider } from './context/BookingContext';

// Components
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ProtectedRoute from './components/ProtectedRoute';
import ReleaseTimerModal from './components/ReleaseTimerModal';

// Pages
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import MovieDetailPage from './pages/MovieDetailPage';
import ShowDetailPage from './pages/ShowDetailPage';
import BookingConfirmPage from './pages/BookingConfirmPage';
import PaymentPage from './pages/PaymentPage';
import BookingSuccessPage from './pages/BookingSuccessPage';
import ProfilePage from './pages/ProfilePage';

function App() {
  return (
    <Router>
      <AuthProvider>
        <BookingProvider>
          <div className="flex flex-col min-h-screen bg-[#0b0f19]">
            {/* Header Navbar */}
            <Navbar />

            {/* Global Session Expired Warnings */}
            <ReleaseTimerModal />

            {/* Main Application Area */}
            <main className="flex-1 w-full pb-12">
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<HomePage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/movies/:id" element={<MovieDetailPage />} />
                <Route path="/shows/:id" element={<ShowDetailPage />} />

                {/* Authenticated Routes */}
                <Route
                  path="/booking/confirm"
                  element={
                    <ProtectedRoute>
                      <BookingConfirmPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/booking/payment"
                  element={
                    <ProtectedRoute>
                      <PaymentPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/booking/success"
                  element={
                    <ProtectedRoute>
                      <BookingSuccessPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </main>

            {/* Sticky/Footer Info */}
            <Footer />
          </div>
        </BookingProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
