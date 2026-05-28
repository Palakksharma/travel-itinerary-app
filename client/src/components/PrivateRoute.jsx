import React from 'react';
import { Navigate } from 'react-router-dom';

/**
 * PrivateRoute wrapper component.
 * Checks for authentication token in localStorage.
 * If present, renders the children components.
 * If not present, redirects the user to the /login page.
 */
export default function PrivateRoute({ children }) {
  const user = localStorage.getItem('user') ? JSON.parse(localStorage.getItem('user')) : null;

  return user ? children : <Navigate to="/login" replace />;
}
