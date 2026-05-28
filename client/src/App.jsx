import React from 'react';
import { BrowserRouter as Router, Routes, Route, Link, Navigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import Login from './components/Login.jsx';
import Register from './components/Register.jsx';
import CreateTrip from './components/CreateTrip.jsx';
import EditTrip from './components/EditTrip.jsx';
import TripDetails from './components/TripDetails.jsx';
import Dashboard from './components/Dashboard.jsx';
import PrivateRoute from './components/PrivateRoute.jsx';
import SharedTripDetails from './components/SharedTripDetails.jsx';
import './App.css';

function Home() {
  const user = localStorage.getItem('user') ? JSON.parse(localStorage.getItem('user')) : null;

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div style={styles.homeContainer}>
      <header style={styles.heroSection}>
        <h1 style={styles.heroTitle}>Your Next Adventure Awaits</h1>
        <p style={styles.heroSubtitle}>
          Plan, organize, and share your travel itineraries with ease.
        </p>
        <div style={styles.welcomeBox}>
          <p style={styles.welcomeText}>Start planning your trips today.</p>
          <Link to="/login" style={styles.navLinkButton}>
            Sign In to Your Account
          </Link>
        </div>
      </header>
    </div>
  );
}

function Navbar() {
  const location = useLocation();
  const user = localStorage.getItem('user') ? JSON.parse(localStorage.getItem('user')) : null;
  const isOperator = user && user.role === 'operator';

  const handleLogout = async () => {
    try {
      await axios.post('http://localhost:5001/api/auth/logout');
    } catch (err) {
      console.error('Error logging out from server:', err);
    }
    localStorage.removeItem('user');
    window.location.href = '/';
  };

  return (
    <nav style={styles.navbar}>
      <div style={styles.navLogo}>
        <Link to="/" style={styles.logoLink}>
          ✈️ TravelFlow
        </Link>
      </div>
      <div style={styles.navLinks}>
        <Link to="/" style={styles.link}>
          Home
        </Link>
        {user ? (
          <>
            {isOperator && (
              <Link to="/create-trip" style={styles.link}>
                Create Trip
              </Link>
            )}
            <button
              onClick={handleLogout}
              style={styles.logoutTextButton}
            >
              Log Out
            </button>
          </>
        ) : (
          <>
            <Link to="/login" style={styles.link}>
              Login
            </Link>
            <Link to="/register" style={styles.link}>
              Register
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}

function App() {
  return (
    <Router>
      <Navbar />

      <main style={styles.mainContent}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route
            path="/dashboard"
            element={
              <PrivateRoute>
                <Dashboard />
              </PrivateRoute>
            }
          />
          <Route
            path="/create-trip"
            element={
              <PrivateRoute>
                <CreateTrip />
              </PrivateRoute>
            }
          />
          <Route
            path="/edit-trip/:id"
            element={
              <PrivateRoute>
                <EditTrip />
              </PrivateRoute>
            }
          />
          <Route
            path="/trips/:id"
            element={
              <PrivateRoute>
                <TripDetails />
              </PrivateRoute>
            }
          />
          <Route path="/share/trip/:id" element={<SharedTripDetails />} />
        </Routes>
      </main>
    </Router>
  );
}

// ─── Premium Layout Styling ──────────────────────────────────────────────────
const styles = {
  navbar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '20px 40px',
    borderBottom: '1px solid var(--border)',
    background: 'var(--bg)',
    boxSizing: 'border-box',
  },
  navLogo: {
    fontSize: '20px',
    fontWeight: 'bold',
  },
  logoLink: {
    textDecoration: 'none',
    color: 'var(--text-h)',
  },
  navLinks: {
    display: 'flex',
    alignItems: 'center',
    gap: '24px',
  },
  link: {
    textDecoration: 'none',
    color: 'var(--text)',
    fontSize: '15px',
    fontWeight: '500',
    transition: 'color 0.2s ease',
  },
  logoutTextButton: {
    background: 'none',
    border: 'none',
    color: 'var(--text)',
    fontSize: '15px',
    fontWeight: '500',
    cursor: 'pointer',
    padding: 0,
  },
  mainContent: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
  },
  homeContainer: {
    padding: '60px 20px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '60vh',
    textAlign: 'center',
    width: '100%',
    boxSizing: 'border-box',
  },
  heroSection: {
    width: '100%',
    maxWidth: '800px',
    margin: '0 auto',
  },
  heroTitle: {
    fontSize: '44px',
    fontWeight: '700',
    color: 'var(--text-h)',
    lineHeight: '1.2',
    margin: '0 0 16px 0',
  },
  heroSubtitle: {
    fontSize: '18px',
    color: 'var(--text)',
    lineHeight: '1.6',
    margin: '0 0 32px 0',
  },
  welcomeBox: {
    display: 'inline-flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '16px',
    padding: '24px 32px',
    background: 'var(--code-bg)',
    borderRadius: '12px',
    border: '1px solid var(--border)',
  },
  welcomeText: {
    fontSize: '16px',
    color: 'var(--text-h)',
    margin: 0,
  },
  navLinkButton: {
    textDecoration: 'none',
    padding: '12px 24px',
    fontSize: '15px',
    fontWeight: '600',
    backgroundColor: 'var(--accent)',
    color: '#fff',
    borderRadius: '6px',
    display: 'inline-block',
  },
};

export default App;
