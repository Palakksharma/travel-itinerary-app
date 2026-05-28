import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';

const API_BASE = 'http://localhost:5001';

export default function EditTrip() {
  const queryClient = useQueryClient();
  const { id } = useParams();
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [existingCover, setExistingCover] = useState(null); // URL from DB
  const [coverFile, setCoverFile] = useState(null);         // new file chosen
  const [coverPreview, setCoverPreview] = useState(null);   // blob URL for preview
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isFetching, setIsFetching] = useState(true);
  const fileInputRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const user = localStorage.getItem('user') ? JSON.parse(localStorage.getItem('user')) : null;
    if (!user) { navigate('/login'); return; }

    const fetchTripDetails = async () => {
      try {
        const res = await axios.get(`${API_BASE}/api/trips/${id}`);
        const trip = res.data.data;
        setTitle(trip.title);
        setDestination(trip.destination);
        setStartDate(new Date(trip.startDate).toISOString().split('T')[0]);
        setEndDate(new Date(trip.endDate).toISOString().split('T')[0]);
        if (trip.coverImage) setExistingCover(trip.coverImage);
      } catch (err) {
        console.error('Error fetching trip details:', err);
        setError('Failed to load trip details. Redirecting...');
        setTimeout(() => navigate('/dashboard'), 2000);
      } finally {
        setIsFetching(false);
      }
    };
    fetchTripDetails();
  }, [id, navigate]);

  // ── File selection helpers ──────────────────────────────────────────────────
  const handleFileSelect = (file) => {
    if (!file) return;
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setError('Only JPEG, PNG, or WebP images are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be smaller than 5 MB.');
      return;
    }
    setError('');
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  };

  const handleFileInputChange = (e) => handleFileSelect(e.target.files[0]);

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    handleFileSelect(e.dataTransfer.files[0]);
  };

  const handleRemoveNewCover = () => {
    setCoverFile(null);
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // The "active" image shown is: new preview > existing DB image > none
  const displayImage = coverPreview || (existingCover ? `${API_BASE}${existingCover}` : null);

  // ── Form submit ─────────────────────────────────────────────────────────────
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!title.trim() || !destination.trim() || !startDate || !endDate) {
      setError('All fields are required and cannot be empty.');
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      setError('End date cannot be earlier than start date.');
      return;
    }

    setIsLoading(true);

    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('destination', destination.trim());
      formData.append('startDate', startDate);
      formData.append('endDate', endDate);
      if (coverFile) formData.append('coverImage', coverFile);

      await axios.put(`${API_BASE}/api/trips/${id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      // Invalidate query caches to force fresh dashboard and trip details views
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['trip', id] });

      setSuccess('Trip updated successfully! Redirecting...');
      setTimeout(() => {
        setIsLoading(false);
        navigate('/dashboard');
      }, 1500);
    } catch (err) {
      setIsLoading(false);
      setError(err.response?.data?.message || 'Failed to update trip. Please try again.');
    }
  };

  if (isFetching) {
    return (
      <div style={styles.container}>
        <div style={styles.loadingBox}>
          <div style={styles.spinner}></div>
          <p style={styles.loadingText}>Fetching trip details...</p>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.cardHeader}>
          <h2 style={styles.title}>Edit Trip</h2>
          <Link to="/dashboard" style={styles.backLink}>Back to Dashboard</Link>
        </div>
        <p style={styles.subtitle}>Update details for your travel itinerary</p>

        {error && <div style={styles.errorAlert}>{error}</div>}
        {success && <div style={styles.successAlert}>{success}</div>}

        <form onSubmit={handleSubmit} style={styles.form}>
          {/* Cover Photo */}
          <div style={styles.formGroup}>
            <label style={styles.label}>
              Cover Photo
              <span style={styles.optional}>
                {existingCover && !coverFile ? ' (current — upload to replace)' : ' (optional)'}
              </span>
            </label>
            <div
              style={{
                ...styles.dropZone,
                ...(dragOver ? styles.dropZoneActive : {}),
                ...(displayImage ? styles.dropZoneWithImage : {}),
              }}
              onClick={() => !displayImage && fileInputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
            >
              {displayImage ? (
                <div style={styles.previewContainer}>
                  {/* Blurred Background Layer to prevent cut borders and fill fully */}
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      backgroundImage: `url(${displayImage})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      filter: 'blur(12px) brightness(0.65)',
                      transform: 'scale(1.15)',
                      zIndex: 1,
                    }}
                  />
                  <img
                    src={displayImage}
                    alt="Cover preview"
                    style={{ ...styles.previewImage, position: 'relative', zIndex: 2 }}
                  />
                  <div style={{ ...styles.previewOverlay, zIndex: 3 }}>
                    {coverFile && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleRemoveNewCover(); }}
                        style={styles.overlayBtn}
                      >
                        ✕ Undo
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}
                      style={{ ...styles.overlayBtn, background: 'rgba(99,102,241,0.85)' }}
                    >
                      🔄 Replace
                    </button>
                  </div>
                </div>
              ) : (
                <div style={styles.dropZoneInner}>
                  <span style={styles.uploadIcon}>🖼️</span>
                  <p style={styles.dropZoneText}><strong>Click to upload</strong> or drag & drop</p>
                  <p style={styles.dropZoneHint}>JPG, PNG, WebP · Max 5 MB</p>
                </div>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp"
              onChange={handleFileInputChange}
              style={{ display: 'none' }}
            />
          </div>

          <div style={styles.formGroup}>
            <label htmlFor="title" style={styles.label}>Trip Title</label>
            <input
              id="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Summer Vacation in Rome"
              required
              disabled={isLoading}
              style={styles.input}
            />
          </div>

          <div style={styles.formGroup}>
            <label htmlFor="destination" style={styles.label}>Destination</label>
            <input
              id="destination"
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g. Rome, Italy"
              required
              disabled={isLoading}
              style={styles.input}
            />
          </div>

          <div style={styles.dateRow}>
            <div style={styles.formGroup}>
              <label htmlFor="startDate" style={styles.label}>Start Date</label>
              <input
                id="startDate"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                disabled={isLoading}
                style={styles.input}
              />
            </div>
            <div style={styles.formGroup}>
              <label htmlFor="endDate" style={styles.label}>End Date</label>
              <input
                id="endDate"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
                disabled={isLoading}
                style={styles.input}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            style={{ ...styles.button, ...(isLoading ? styles.buttonDisabled : {}) }}
          >
            {isLoading ? 'Saving Changes...' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── Inline Premium Styling ───────────────────────────────────────────────────
const styles = {
  container: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '80vh',
    padding: '20px',
    boxSizing: 'border-box',
  },
  card: {
    background: 'var(--bg)',
    border: '1px solid var(--border)',
    borderRadius: '16px',
    boxShadow: 'var(--shadow)',
    padding: '40px 32px',
    width: '100%',
    maxWidth: '500px',
    textAlign: 'left',
    boxSizing: 'border-box',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: '8px',
  },
  title: {
    margin: 0,
    fontSize: '28px',
    fontWeight: '600',
    color: 'var(--text-h)',
  },
  backLink: {
    textDecoration: 'none',
    fontSize: '13px',
    color: 'var(--accent)',
    fontWeight: '600',
  },
  subtitle: {
    margin: '0 0 28px 0',
    fontSize: '15px',
    color: 'var(--text)',
    lineHeight: '1.4',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    flex: 1,
  },
  label: {
    fontSize: '13px',
    fontWeight: '600',
    color: 'var(--text-h)',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  optional: {
    fontWeight: '400',
    textTransform: 'none',
    color: 'var(--text)',
    fontSize: '12px',
    letterSpacing: '0',
  },
  dropZone: {
    border: '2px dashed var(--border)',
    borderRadius: '12px',
    padding: '24px',
    cursor: 'pointer',
    transition: 'border-color 0.2s, background 0.2s',
    background: 'var(--code-bg)',
    textAlign: 'center',
  },
  dropZoneActive: {
    borderColor: 'var(--accent)',
    background: 'var(--accent-bg)',
  },
  dropZoneWithImage: {
    padding: '0',
    cursor: 'default',
    overflow: 'hidden',
  },
  dropZoneInner: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '6px',
  },
  uploadIcon: {
    fontSize: '28px',
  },
  dropZoneText: {
    fontSize: '14px',
    color: 'var(--text-h)',
    margin: 0,
  },
  dropZoneHint: {
    fontSize: '12px',
    color: 'var(--text)',
    margin: 0,
  },
  previewContainer: {
    position: 'relative',
    height: '180px',
    borderRadius: '10px',
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  previewImage: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    display: 'block',
  },
  previewOverlay: {
    position: 'absolute',
    top: '10px',
    right: '10px',
    display: 'flex',
    gap: '8px',
  },
  overlayBtn: {
    background: 'rgba(0,0,0,0.55)',
    color: '#fff',
    border: 'none',
    borderRadius: '6px',
    padding: '5px 10px',
    fontSize: '12px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  dateRow: {
    display: 'flex',
    gap: '16px',
  },
  input: {
    width: '100%',
    padding: '12px 16px',
    fontSize: '15px',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    background: 'var(--code-bg)',
    color: 'var(--text-h)',
    outline: 'none',
    boxSizing: 'border-box',
  },
  button: {
    width: '100%',
    padding: '14px 16px',
    fontSize: '16px',
    fontWeight: '600',
    backgroundColor: 'var(--accent)',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    boxSizing: 'border-box',
    marginTop: '10px',
  },
  buttonDisabled: {
    opacity: 0.7,
    cursor: 'not-allowed',
  },
  errorAlert: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    border: '1px solid rgba(239, 68, 68, 0.3)',
    color: '#ef4444',
    padding: '12px 16px',
    borderRadius: '8px',
    fontSize: '14px',
    marginBottom: '20px',
    lineHeight: '1.4',
  },
  successAlert: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    border: '1px solid rgba(16, 185, 129, 0.3)',
    color: '#10b981',
    padding: '12px 16px',
    borderRadius: '8px',
    fontSize: '14px',
    marginBottom: '20px',
    lineHeight: '1.4',
  },
  loadingBox: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '12px',
  },
  loadingText: {
    fontSize: '16px',
    color: 'var(--text)',
    margin: 0,
  },
  spinner: {
    width: '40px',
    height: '40px',
    border: '4px solid var(--border)',
    borderTop: '4px solid var(--accent)',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite',
  },
};

if (typeof document !== 'undefined') {
  const styleId = 'edit-trip-spinner-style';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.innerHTML = `@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`;
    document.head.appendChild(style);
  }
}
