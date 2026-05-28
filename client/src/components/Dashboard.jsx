import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export default function Dashboard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Join Trip States
  const [joinTripId, setJoinTripId] = useState('');
  const [joinError, setJoinError] = useState('');
  
  const user = localStorage.getItem('user') ? JSON.parse(localStorage.getItem('user')) : null;
  const isOperator = user && user.role === 'operator';

  // 1. Fetch Trips Query
  const { data: trips = [], isLoading: loading, error: fetchError } = useQuery({
    queryKey: ['trips'],
    queryFn: async () => {
      const res = await axios.get('http://localhost:5001/api/trips');
      return res.data.data;
    },
    enabled: !!user,
  });

  useEffect(() => {
    if (!user) {
      navigate('/login');
    }
  }, [user, navigate]);

  // 2. Delete Trip Mutation
  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      await axios.delete(`http://localhost:5001/api/trips/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
    },
    onError: (err) => {
      console.error('Error deleting trip:', err);
      alert(err.response?.data?.message || 'Failed to delete trip. Please try again.');
    }
  });

  const handleDelete = (id) => {
    if (window.confirm('Are you sure you want to delete this trip?')) {
      deleteMutation.mutate(id);
    }
  };

  // 3. Join Trip Mutation
  const joinMutation = useMutation({
    mutationFn: async (id) => {
      const res = await axios.post(`http://localhost:5001/api/trips/${id}/join`);
      return res.data;
    },
    onSuccess: () => {
      setJoinTripId('');
      setJoinError('');
      alert('Successfully joined the group trip!');
      queryClient.invalidateQueries({ queryKey: ['trips'] });
    },
    onError: (err) => {
      console.error('Error joining trip:', err);
      setJoinError(err.response?.data?.message || 'Failed to join trip. Please check the Trip ID.');
    }
  });

  const handleJoinTrip = (e) => {
    e.preventDefault();
    if (!joinTripId.trim()) return;
    joinMutation.mutate(joinTripId.trim());
  };

  const handleLogout = async () => {
    try {
      await axios.post('http://localhost:5001/api/auth/logout');
    } catch (err) {
      console.error('Error logging out:', err);
    }
    localStorage.removeItem('user');
    window.location.href = '/';
  };

  const error = fetchError ? 'Failed to load trips. Please check your credentials.' : joinError;

  if (!user) return null;

  return (
    <div style={styles.container}>
      {/* Dashboard Header */}
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Dashboard</h2>
          <p style={styles.subtitle}>
            Welcome back, <strong>{user.name}</strong>! Here are your travel itineraries.
          </p>
        </div>
        <div style={styles.buttonGroup}>
          {isOperator && (
            <Link to="/create-trip" style={styles.primaryButton}>
              + Plan New Trip
            </Link>
          )}
          <button onClick={handleLogout} style={styles.secondaryButton}>
            Log Out
          </button>
        </div>
      </div>

      {/* Join Trip Input Panel */}
      <div style={styles.joinTripCard}>
        <h3 style={styles.joinTripTitle}>👥 Join a Shared Itinerary</h3>
        <form onSubmit={handleJoinTrip} style={styles.joinTripForm}>
          <input
            type="text"
            placeholder="Paste Trip ID here (e.g. 60f73b...)"
            value={joinTripId}
            onChange={(e) => setJoinTripId(e.target.value)}
            required
            disabled={joinMutation.isPending}
            style={styles.joinTripInput}
          />
          <button type="submit" disabled={joinMutation.isPending} style={styles.joinTripButton}>
            {joinMutation.isPending ? 'Joining...' : 'Join Trip'}
          </button>
        </form>
      </div>

      {loading && (
        <div style={styles.grid}>
          {[1, 2, 3].map((n) => (
            <div key={n} style={styles.skeletonCard}>
              <div>
                <div style={styles.skeletonTitle}></div>
                <div style={styles.skeletonDestination}></div>
                <div style={styles.skeletonDates}></div>
                <div style={styles.skeletonBadgeRow}>
                  <div style={styles.skeletonBadge}></div>
                  <div style={styles.skeletonBadge}></div>
                </div>
              </div>
              <div style={styles.skeletonActionRow}>
                <div style={styles.skeletonButton}></div>
                <div style={styles.skeletonButton}></div>
                {isOperator && <div style={styles.skeletonButton}></div>}
              </div>
            </div>
          ))}
        </div>
      )}
      {error && <div style={styles.errorAlert}>{error}</div>}

      {!loading && trips.length === 0 && (
        <div style={styles.emptyState}>
          <p style={styles.emptyStateText}>
            {isOperator
              ? 'No trips planned yet. Click below to plan one!'
              : 'No trips planned yet. Use the Trip ID above to join an existing itinerary.'}
          </p>
          {isOperator && (
            <Link to="/create-trip" style={styles.emptyStateButton}>
              Plan a Trip
            </Link>
          )}
        </div>
      )}

      {/* Trips Grid */}
      {!loading && trips.length > 0 && (
        <div style={styles.grid}>
          {trips.map((trip) => {
            // Calculate totals dynamically
            const activitiesCost = trip.activities ? trip.activities.reduce((sum, act) => sum + (act.cost || 0), 0) : 0;
            const expensesCost = trip.expenses ? trip.expenses.reduce((sum, exp) => sum + (exp.amount || 0), 0) : 0;
            const totalCost = activitiesCost + expensesCost;

            const travelersCount = trip.participants ? trip.participants.length + 1 : 1;

            return (
              <div key={trip._id} style={styles.card}>
                {/* Cover Image / Gradient Banner */}
                {trip.coverImage ? (
                  <img
                    src={`http://localhost:5001${trip.coverImage}`}
                    alt={`${trip.title} cover`}
                    style={styles.cardCoverImage}
                  />
                ) : (
                  <div
                    style={{
                      ...styles.cardCoverGradient,
                      background: `linear-gradient(135deg, hsl(${(trip.destination?.charCodeAt(0) || 200) % 360}, 60%, 35%), hsl(${(trip.destination?.charCodeAt(0) || 200) % 360 + 60}, 70%, 25%))`,
                    }}
                  >
                    <span style={styles.cardCoverInitial}>
                      {trip.destination?.charAt(0).toUpperCase() || '✈'}
                    </span>
                  </div>
                )}
                <div style={styles.cardBody}>
                  <div>
                    <h3 style={styles.tripTitleLabel}>{trip.title}</h3>
                    <p style={styles.tripDestination}>📍 {trip.destination}</p>
                    <p style={styles.tripDates}>
                      📅 {new Date(trip.startDate).toLocaleDateString()} - {new Date(trip.endDate).toLocaleDateString()}
                    </p>
                    <div style={styles.metaBadgeRow}>
                      <span style={styles.metaBadge}>👥 {travelersCount} traveler(s)</span>
                      <span style={styles.metaBadgeAccent}>💰 Cost: ${totalCost.toFixed(2)}</span>
                    </div>
                  </div>
                  <div style={styles.actionRow}>
                    <Link to={`/trips/${trip._id}`} style={styles.detailsButton}>
                      Details
                    </Link>
                    {isOperator && (
                      <>
                        <Link to={`/edit-trip/${trip._id}`} style={styles.editButton}>
                          Edit
                        </Link>
                        <button
                          onClick={() => handleDelete(trip._id)}
                          style={styles.deleteButton}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Premium Layout Styling ──────────────────────────────────────────────────
const styles = {
  container: {
    padding: '40px 20px',
    maxWidth: '1000px',
    margin: '0 auto',
    width: '100%',
    boxSizing: 'border-box',
    textAlign: 'left',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: '20px',
    borderBottom: '1px solid var(--border)',
    marginBottom: '30px',
    flexWrap: 'wrap',
    gap: '20px',
  },
  title: {
    margin: 0,
    fontSize: '28px',
    fontWeight: '600',
    color: 'var(--text-h)',
  },
  subtitle: {
    margin: '4px 0 0 0',
    fontSize: '15px',
    color: 'var(--text)',
  },
  buttonGroup: {
    display: 'flex',
    gap: '12px',
    alignItems: 'center',
  },
  primaryButton: {
    textDecoration: 'none',
    padding: '10px 20px',
    fontSize: '14px',
    fontWeight: '600',
    backgroundColor: 'var(--accent)',
    color: '#fff',
    borderRadius: '6px',
    border: 'none',
    cursor: 'pointer',
  },
  secondaryButton: {
    padding: '10px 20px',
    fontSize: '14px',
    fontWeight: '600',
    backgroundColor: 'transparent',
    color: 'var(--text)',
    border: '1px solid var(--border)',
    borderRadius: '6px',
    cursor: 'pointer',
  },
  joinTripCard: {
    background: 'var(--code-bg)',
    border: '1px solid var(--border)',
    borderRadius: '12px',
    padding: '20px 24px',
    marginBottom: '30px',
    boxSizing: 'border-box',
  },
  joinTripTitle: {
    fontSize: '15px',
    fontWeight: '600',
    color: 'var(--text-h)',
    margin: '0 0 10px 0',
  },
  joinTripForm: {
    display: 'flex',
    gap: '10px',
    flexWrap: 'wrap',
  },
  joinTripInput: {
    flex: 1,
    minWidth: '200px',
    padding: '10px 14px',
    fontSize: '14px',
    border: '1px solid var(--border)',
    borderRadius: '6px',
    background: 'var(--bg)',
    color: 'var(--text-h)',
    outline: 'none',
  },
  joinTripButton: {
    padding: '10px 20px',
    fontSize: '14px',
    fontWeight: '600',
    backgroundColor: 'var(--text-h)',
    color: 'var(--bg)',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
  },
  errorAlert: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    border: '1px solid rgba(239, 68, 68, 0.3)',
    color: '#ef4444',
    padding: '12px 16px',
    borderRadius: '8px',
    fontSize: '14px',
    marginBottom: '20px',
  },
  emptyState: {
    padding: '60px 20px',
    background: 'var(--code-bg)',
    borderRadius: '12px',
    border: '1px dashed var(--border)',
    textAlign: 'center',
    marginTop: '20px',
  },
  emptyStateText: {
    color: 'var(--text)',
    marginBottom: '16px',
    fontSize: '16px',
  },
  emptyStateButton: {
    textDecoration: 'none',
    padding: '10px 20px',
    fontSize: '14px',
    fontWeight: '600',
    backgroundColor: 'var(--accent)',
    color: '#fff',
    borderRadius: '6px',
    display: 'inline-block',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
    gap: '24px',
  },
  card: {
    background: 'var(--bg)',
    border: '1px solid var(--border)',
    borderRadius: '12px',
    boxShadow: 'var(--shadow)',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    minHeight: '200px',
  },
  cardCoverImage: {
    width: '100%',
    height: '140px',
    objectFit: 'cover',
    display: 'block',
    flexShrink: 0,
  },
  cardCoverGradient: {
    width: '100%',
    height: '140px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cardCoverInitial: {
    fontSize: '48px',
    fontWeight: '700',
    color: 'rgba(255,255,255,0.7)',
    userSelect: 'none',
  },
  cardBody: {
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    flex: 1,
  },
  tripTitleLabel: {
    margin: '0 0 8px 0',
    fontSize: '18px',
    color: 'var(--text-h)',
    fontWeight: '600',
  },
  tripDestination: {
    margin: '0 0 6px 0',
    fontSize: '14px',
    color: 'var(--text)',
  },
  tripDates: {
    margin: '0 0 14px 0',
    fontSize: '13px',
    color: 'var(--text)',
  },
  metaBadgeRow: {
    display: 'flex',
    gap: '8px',
    flexWrap: 'wrap',
    marginBottom: '10px',
  },
  metaBadge: {
    fontSize: '11px',
    backgroundColor: 'var(--code-bg)',
    color: 'var(--text)',
    padding: '4px 8px',
    borderRadius: '4px',
    fontWeight: '500',
    border: '1px solid var(--border)',
  },
  metaBadgeAccent: {
    fontSize: '11px',
    backgroundColor: 'var(--accent-bg)',
    color: 'var(--accent)',
    padding: '4px 8px',
    borderRadius: '4px',
    fontWeight: '600',
    border: '1px solid var(--accent-border)',
  },
  actionRow: {
    display: 'flex',
    gap: '8px',
    marginTop: '20px',
    borderTop: '1px solid var(--border)',
    paddingTop: '14px',
    flexWrap: 'wrap',
  },
  detailsButton: {
    textDecoration: 'none',
    padding: '8px 12px',
    fontSize: '12px',
    fontWeight: '600',
    color: '#fff',
    backgroundColor: 'var(--accent)',
    borderRadius: '6px',
    display: 'inline-block',
    textAlign: 'center',
  },
  editButton: {
    textDecoration: 'none',
    padding: '8px 12px',
    fontSize: '12px',
    fontWeight: '600',
    color: 'var(--text-h)',
    backgroundColor: 'transparent',
    border: '1px solid var(--border)',
    borderRadius: '6px',
    display: 'inline-block',
    textAlign: 'center',
  },
  deleteButton: {
    padding: '8px 12px',
    fontSize: '12px',
    fontWeight: '600',
    color: '#ef4444',
    backgroundColor: 'transparent',
    border: '1px solid rgba(239, 68, 68, 0.2)',
    borderRadius: '6px',
    cursor: 'pointer',
  },
  skeletonCard: {
    background: 'var(--bg)',
    border: '1px solid var(--border)',
    borderRadius: '12px',
    padding: '24px',
    boxShadow: 'var(--shadow)',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    minHeight: '200px',
  },
  skeletonTitle: {
    height: '20px',
    width: '70%',
    borderRadius: '4px',
    marginBottom: '12px',
    animation: 'pulse 1.5s infinite ease-in-out',
  },
  skeletonDestination: {
    height: '14px',
    width: '45%',
    borderRadius: '4px',
    marginBottom: '8px',
    animation: 'pulse 1.5s infinite ease-in-out',
  },
  skeletonDates: {
    height: '12px',
    width: '55%',
    borderRadius: '4px',
    marginBottom: '18px',
    animation: 'pulse 1.5s infinite ease-in-out',
  },
  skeletonBadgeRow: {
    display: 'flex',
    gap: '8px',
    marginBottom: '10px',
  },
  skeletonBadge: {
    height: '22px',
    width: '80px',
    borderRadius: '4px',
    animation: 'pulse 1.5s infinite ease-in-out',
  },
  skeletonActionRow: {
    display: 'flex',
    gap: '8px',
    marginTop: '20px',
    borderTop: '1px solid var(--border)',
    paddingTop: '14px',
  },
  skeletonButton: {
    height: '32px',
    width: '64px',
    borderRadius: '6px',
    animation: 'pulse 1.5s infinite ease-in-out',
  },
};

// Append keyframes spinner & pulse animation in component
if (typeof document !== 'undefined') {
  const styleId = 'dashboard-spinner-style';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.innerHTML = `
      @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
      @keyframes pulse {
        0% { background-color: var(--code-bg); opacity: 0.6; }
        50% { background-color: var(--border); opacity: 0.9; }
        100% { background-color: var(--code-bg); opacity: 0.6; }
      }
    `;
    document.head.appendChild(style);
  }
}
