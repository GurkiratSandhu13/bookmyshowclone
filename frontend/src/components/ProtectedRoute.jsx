import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ProtectedRoute = ({ children, adminOnly = false }) => {
  const { user, token, isAdmin } = useAuth();

  if (!token || !user) {
    // Redirect unauthenticated user to login
    return <Navigate to="/login" replace />;
  }

  if (adminOnly && !isAdmin) {
    // Redirect user lacking admin permissions to homepage
    return <Navigate to="/" replace />;
  }

  return children;
};

export default ProtectedRoute;
