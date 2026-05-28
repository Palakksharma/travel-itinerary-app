import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import html2canvas from 'html2canvas';

const categoryColors = {
  Transport: { color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.1)' },
  Accommodation: { color: '#10b981', bg: 'rgba(16, 185, 129, 0.1)' },
  Food: { color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.1)' },
  Activities: { color: '#6366f1', bg: 'rgba(99, 102, 241, 0.1)' },
  Permits: { color: '#ec4899', bg: 'rgba(236, 72, 153, 0.1)' },
  Other: { color: '#6b7280', bg: 'rgba(107, 114, 128, 0.1)' },
};

const CURRENCY_RATES = {
  USD: 1.0,
  EUR: 0.92,
  INR: 83.25,
  JPY: 156.40,
  GBP: 0.79
};

const CURRENCY_SYMBOLS = {
  USD: '$',
  EUR: '€',
  INR: '₹',
  JPY: '¥',
  GBP: '£'
};

const getWeatherForecast = (destination, startDateStr) => {
  if (!startDateStr) return null;
  const date = new Date(startDateStr);
  const month = date.getMonth();
  
  let tempRange = { min: 15, max: 25 };
  let conditions = ['Sunny', 'Passing Clouds', 'Mild Breeze', 'Partly Cloudy'];
  let advice = "Pack light layers, a windbreaker jacket, comfortable walking shoes, and a scarf.";
  let icon = '🌤️';

  if (month === 11 || month === 0 || month === 1) {
    tempRange = { min: 0, max: 8 };
    conditions = ['Chilly Wind', 'Light Snow', 'Overcast', 'Dense Fog'];
    advice = "Pack thermal layers, a heavy winter coat, insulated gloves, a warm beanie, and lip balm.";
    icon = '❄️';
  } else if (month >= 5 && month <= 7) {
    tempRange = { min: 24, max: 36 };
    conditions = ['Hot & Sunny', 'Heatwave', 'Clear Skies', 'Humid / Rainshower'];
    advice = "Pack light cotton clothing, polarized sunglasses, sunscreen (SPF 50+), and a travel umbrella.";
    icon = '☀️';
  } else if (month >= 8 && month <= 10) {
    tempRange = { min: 10, max: 18 };
    conditions = ['Cool Breeze', 'Autumn Foliage / Drizzle', 'Overcast', 'Windy'];
    advice = "Pack sweaters, a waterproof jacket, long trousers, and closed walking shoes.";
    icon = '🍂';
  } else {
    tempRange = { min: 12, max: 22 };
    conditions = ['Pleasant Sunshine', 'Spring Blooms', 'Mild Showers', 'Clear Skies'];
    advice = "Pack a light sweater, denim jacket, sunglasses, and an umbrella for occasional spring showers.";
    icon = '🌸';
  }

  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const forecast = [];
  let currentDayIndex = date.getDay();

  for (let i = 0; i < 5; i++) {
    const dayName = days[(currentDayIndex + i) % 7];
    const condition = conditions[Math.floor((Math.sin(month + i) + 1) * 2) % conditions.length];
    const tempVar = Math.round(Math.sin(i * 1.5) * 3);
    const dayMin = tempRange.min + tempVar;
    const dayMax = tempRange.max + tempVar;

    let dayIcon = icon;
    if (condition.includes('Rain') || condition.includes('drizzle') || condition.includes('Showers')) dayIcon = '🌧️';
    else if (condition.includes('Wind') || condition.includes('Breeze')) dayIcon = '💨';
    else if (condition.includes('Sunny') || condition.includes('Sunshine')) dayIcon = '☀️';
    else if (condition.includes('Clouds') || condition.includes('Cloudy')) dayIcon = '☁️';
    else if (condition.includes('Fog') || condition.includes('Overcast')) dayIcon = '🌫️';
    else if (condition.includes('Snow')) dayIcon = '🌨️';

    forecast.push({
      day: dayName,
      condition,
      min: dayMin,
      max: dayMax,
      icon: dayIcon
    });
  }

  return { forecast, advice };
};

export default function SharedTripDetails() {
  const { id } = useParams();
  const [activeTab, setActiveTab] = useState('overview');
  const mapRef = useRef(null);
  const [expandedComments, setExpandedComments] = useState({});

  // Postcard States
  const [selectedPostcardEntry, setSelectedPostcardEntry] = useState(null);
  const postcardContainerRef = useRef(null);

  // Currency Converter States
  const [selectedCurrency, setSelectedCurrency] = useState('USD');
  const [calcAmount, setCalcAmount] = useState('');
  const [calcFrom, setCalcFrom] = useState('USD');
  const [calcTo, setCalcTo] = useState('EUR');

  // Postcard PNG Download Handler
  const handleDownloadPostcard = async () => {
    if (!postcardContainerRef.current) return;
    try {
      const canvas = await html2canvas(postcardContainerRef.current, {
        useCORS: true,
        scale: 2,
        backgroundColor: null,
        logging: false
      });
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `${trip?.destination?.replace(/\s+/g, '_') || 'travel'}_postcard.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Failed to export postcard image:', err);
      alert('Failed to generate postcard image. Please try again.');
    }
  };

  const toggleCommentsSection = (actId) => {
    setExpandedComments((prev) => ({ ...prev, [actId]: !prev[actId] }));
  };

  // Fetch public sanitized trip details query (No Auth Required)
  const { data: trip, isLoading: loading, error: fetchError } = useQuery({
    queryKey: ['sharedTrip', id],
    queryFn: async () => {
      const res = await axios.get(`http://localhost:5001/api/trips/share/${id}`);
      return res.data.data;
    },
    enabled: !!id,
  });

  const convertAmount = (amount) => {
    const rate = CURRENCY_RATES[selectedCurrency] || 1.0;
    return amount * rate;
  };

  const formatCurrency = (amount) => {
    const converted = convertAmount(amount);
    const symbol = CURRENCY_SYMBOLS[selectedCurrency] || '$';
    const decimals = selectedCurrency === 'JPY' ? 0 : 2;
    return `${symbol}${converted.toFixed(decimals)}`;
  };

  useEffect(() => {
    if (activeTab !== 'itinerary' || !trip) return;

    const container = document.getElementById('itinerary-map');
    if (!container) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    let centerLat = 20.5937; // Default India center
    let centerLon = 78.9629;
    let zoomLevel = 4;

    const mapActivities = trip.activities ? trip.activities.filter(
      (act) => act.latitude !== null && act.longitude !== null
    ) : [];

    if (mapActivities.length > 0) {
      centerLat = mapActivities[0].latitude;
      centerLon = mapActivities[0].longitude;
      zoomLevel = 13;
    }

    const map = L.map('itinerary-map').setView([centerLat, centerLon], zoomLevel);
    mapRef.current = map;

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
      subdomains: 'abcd',
      maxZoom: 20
    }).addTo(map);

    delete L.Icon.Default.prototype._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
      iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
      shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
    });

    const markerList = [];

    mapActivities.forEach((act) => {
      const marker = L.marker([act.latitude, act.longitude])
        .addTo(map)
        .bindPopup(`
          <div style="font-family: sans-serif; text-align: left; min-width: 150px;">
            <strong style="font-size: 13px; color: #1f2937;">${act.title}</strong><br/>
            <span style="color: #6b7280; font-size: 11px;">⏰ ${act.time}</span><br/>
            ${act.location ? `<span style="font-size: 11px; color: #4b5563;">📍 ${act.location}</span><br/>` : ''}
            <span style="color: #6366f1; font-weight: 600; font-size: 11px;">Cost: $${(act.cost || 0).toFixed(2)}</span>
          </div>
        `);
      markerList.push(marker);
    });

    if (mapActivities.length > 1) {
      const latlngs = mapActivities.map((act) => [act.latitude, act.longitude]);
      L.polyline(latlngs, {
        color: '#6366f1',
        weight: 3,
        opacity: 0.7,
        dashArray: '5, 10'
      }).addTo(map);

      const group = new L.featureGroup(markerList);
      map.fitBounds(group.getBounds().pad(0.15));
    } else if (mapActivities.length === 0 && trip.destination) {
      const geocodeDestination = async () => {
        try {
          const res = await axios.get('http://localhost:5001/api/trips/geocode', {
            params: { q: trip.destination }
          });
          if (res.data && res.data.success && res.data.data.length > 0) {
            const destLat = parseFloat(res.data.data[0].lat);
            const destLon = parseFloat(res.data.data[0].lon);
            if (mapRef.current) {
              mapRef.current.setView([destLat, destLon], 11);
              L.marker([destLat, destLon])
                .addTo(mapRef.current)
                .bindPopup(`<strong>📍 ${trip.destination}</strong><br/>Trip Destination`)
                .openPopup();
            }
          }
        } catch (err) {
          console.warn('Failed to geocode trip destination for map centering:', err);
        }
      };
      geocodeDestination();
    }

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [activeTab, trip]);

  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <div style={styles.spinner}></div>
        <p style={styles.loadingText}>Fetching shared itinerary...</p>
      </div>
    );
  }

  const error = fetchError ? 'Shared trip not found or link has expired.' : '';

  if (error || !trip) {
    return (
      <div style={styles.container}>
        <div style={styles.errorCard}>
          <p style={styles.errorText}>{error || 'Itinerary details not found.'}</p>
          <Link to="/" style={styles.backButton}>Back to Home</Link>
        </div>
      </div>
    );
  }

  // Budget calculations
  const activitiesTotal = trip.activities ? trip.activities.reduce((sum, act) => sum + (act.cost || 0), 0) : 0;
  const expensesTotal = trip.expenses ? trip.expenses.reduce((sum, exp) => sum + (exp.amount || 0), 0) : 0;
  const totalBudget = activitiesTotal + expensesTotal;
  const finalTotal = trip.totalCost !== undefined ? trip.totalCost : totalBudget;

  const expenseCategories = ['Transport', 'Accommodation', 'Food', 'Activities', 'Permits', 'Other'];
  const categoryTotals = expenseCategories.reduce((acc, cat) => {
    acc[cat] = 0;
    return acc;
  }, {});

  if (trip.expenses) {
    trip.expenses.forEach((exp) => {
      if (exp.isSettlement) return;
      if (expenseCategories.includes(exp.category)) {
        categoryTotals[exp.category] += exp.amount || 0;
      } else {
        categoryTotals['Other'] += exp.amount || 0;
      }
    });
  }
  const totalExpensesLogged = Object.values(categoryTotals).reduce((sum, val) => sum + val, 0);

  const ownerId = typeof trip.userId === 'object' ? (trip.userId?._id || trip.userId) : trip.userId;
  const participantsExcludingOwner = (trip.participants || []).filter(p => (p?._id || p).toString() !== ownerId);
  const individualShare = participantsExcludingOwner.length > 0 ? (totalExpensesLogged / participantsExcludingOwner.length) : 0;

  return (
    <div style={styles.container}>
      {/* Hero Banner */}
      {trip.coverImage ? (
        <div style={{ ...styles.heroBannerWrapper, position: 'relative', overflow: 'hidden' }}>
          {/* Blurred Background Layer to prevent cut borders and fill fully */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `url(http://localhost:5001${trip.coverImage})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              filter: 'blur(18px) brightness(0.65)',
              transform: 'scale(1.15)',
              zIndex: 1,
            }}
          />
          {/* Complete uncropped foreground image */}
          <img
            src={`http://localhost:5001${trip.coverImage}`}
            alt={`${trip.title} cover`}
            style={{
              ...styles.heroBannerImage,
              position: 'relative',
              objectFit: 'contain',
              zIndex: 2,
            }}
          />
          {/* Blend overlay */}
          <div style={{ ...styles.heroBannerOverlay, zIndex: 3 }} />
        </div>
      ) : (
        <div
          style={{
            ...styles.heroBannerGradient,
            background: `linear-gradient(135deg, hsl(${(trip.destination?.charCodeAt(0) || 200) % 360}, 55%, 30%), hsl(${(trip.destination?.charCodeAt(0) || 200) % 360 + 70}, 65%, 20%))`,
          }}
        >
          <span style={styles.heroBannerInitial}>
            {trip.destination?.charAt(0).toUpperCase() || '✈️'}
          </span>
        </div>
      )}

      {/* Header section */}
      <div style={styles.header}>
        <div>
          <h3 style={styles.modeTraveler}>
            📖 Live Itinerary View
          </h3>
          <h1 style={styles.tripTitle}>{trip.title}</h1>
          <p style={styles.tripSubtitle}>
            📍 {trip.destination} | 📅 {new Date(trip.startDate).toLocaleDateString()} - {new Date(trip.endDate).toLocaleDateString()}
          </p>
        </div>
      </div>

      {/* Tabs navigation */}
      <div style={styles.tabsContainer}>
        <button
          onClick={() => setActiveTab('overview')}
          style={activeTab === 'overview' ? styles.activeTabButton : styles.tabButton}
        >
          ℹ️ Overview
        </button>
        <button
          onClick={() => setActiveTab('itinerary')}
          style={activeTab === 'itinerary' ? styles.activeTabButton : styles.tabButton}
        >
          📅 Itinerary
        </button>
        <button
          onClick={() => setActiveTab('budget')}
          style={activeTab === 'budget' ? styles.activeTabButton : styles.tabButton}
        >
          💰 Budget
        </button>
         <button
          onClick={() => setActiveTab('members')}
          style={activeTab === 'members' ? styles.activeTabButton : styles.tabButton}
        >
          👥 Members
        </button>
        <button
          onClick={() => setActiveTab('diary')}
          style={activeTab === 'diary' ? styles.activeTabButton : styles.tabButton}
        >
          📸 Media Diary
        </button>
      </div>

      <div style={styles.mainLayout}>
        {activeTab === 'overview' && (
          <div style={styles.tabContent}>
            <div style={styles.sectionCard}>
              <h3 style={styles.sectionTitle}>ℹ️ Trip Overview</h3>
              <div style={styles.overviewGrid}>
                <div style={styles.overviewItem}>
                  <span style={styles.overviewLabel}>Destination:</span>
                  <span style={styles.overviewValue}>📍 {trip.destination}</span>
                </div>
                <div style={styles.overviewItem}>
                  <span style={styles.overviewLabel}>Start Date:</span>
                  <span style={styles.overviewValue}>📅 {new Date(trip.startDate).toLocaleDateString()}</span>
                </div>
                <div style={styles.overviewItem}>
                  <span style={styles.overviewLabel}>End Date:</span>
                  <span style={styles.overviewValue}>📅 {new Date(trip.endDate).toLocaleDateString()}</span>
                </div>
                <div style={styles.overviewItem}>
                  <span style={styles.overviewLabel}>Group Size:</span>
                  <span style={styles.overviewValue}>👥 {(trip.participants?.length || 0) + 1} traveler(s)</span>
                </div>
              </div>
            </div>

            <div style={styles.sectionCard}>
              <h3 style={styles.sectionTitle}>📊 Financial & Schedule Summary</h3>
              <div style={styles.budgetOverview}>
                <div style={styles.budgetItem}>
                  <span style={styles.budgetLabel}>Activities Booked:</span>
                  <span style={styles.budgetVal}>
                    {trip.activities?.length || 0} activity(ies) (${activitiesTotal.toFixed(2)})
                  </span>
                </div>
                <div style={{ ...styles.budgetItem, borderTop: '2px solid var(--border)', paddingTop: '12px', marginTop: '12px' }}>
                  <span style={{ ...styles.budgetLabel, fontWeight: '700', color: 'var(--text-h)' }}>Estimated Total Cost:</span>
                  <span style={{ ...styles.budgetVal, fontSize: '20px', color: 'var(--accent)', fontWeight: '700' }}>
                    ${finalTotal.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'itinerary' && (
          <div style={styles.tabContent}>
            {/* Split layout: Map + Weather Assistant side-by-side! */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: '20px',
              marginBottom: '20px'
            }}>
              {/* Itinerary Map */}
              <div style={{ ...styles.sectionCard, margin: 0 }}>
                <h3 style={styles.sectionTitle}>🗺️ Itinerary Map Route</h3>
                <div id="itinerary-map" style={styles.mapContainer}></div>
              </div>

              {/* Weather & Travel Assistant */}
              {getWeatherForecast(trip.destination, trip.startDate) && (
                <div style={{ ...styles.sectionCard, margin: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <h3 style={styles.sectionTitle}>🌤️ Destination Weather & Packing Assistant</h3>
                    <p style={{ fontSize: '13px', color: 'var(--text)', marginBottom: '14px' }}>
                      Weather forecast for <strong>{trip.destination}</strong> in {new Date(trip.startDate).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}:
                    </p>
                    
                    {/* 5-day Forecast list */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                      {getWeatherForecast(trip.destination, trip.startDate).forecast.map((fc, idx) => (
                        <div key={idx} style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 12px',
                          backgroundColor: 'var(--code-bg)',
                          border: '1px solid var(--border)',
                          borderRadius: '8px',
                          fontSize: '13px'
                        }}>
                          <span style={{ fontWeight: '600', color: 'var(--text-h)', width: '90px' }}>{fc.day}</span>
                          <span style={{ fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span>{fc.icon}</span>
                            <span style={{ color: 'var(--text)' }}>{fc.condition}</span>
                          </span>
                          <span style={{ fontWeight: '700', color: 'var(--accent)' }}>
                            {fc.min}°C / {fc.max}°C
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Packing Tip Box */}
                  <div style={{
                    padding: '12px 14px',
                    backgroundColor: 'rgba(99, 102, 241, 0.08)',
                    border: '1px solid rgba(99, 102, 241, 0.2)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: 'var(--text-h)',
                    lineHeight: '1.5'
                  }}>
                    💡 <strong>Packing Advice:</strong> {getWeatherForecast(trip.destination, trip.startDate).advice}
                  </div>
                </div>
              )}
            </div>

            <div style={styles.sectionCard}>
              <h3 style={styles.sectionTitle}>📅 Activities Schedule</h3>
              {(!trip.activities || trip.activities.length === 0) ? (
                <p style={styles.emptyText}>No activities scheduled for this itinerary yet.</p>
              ) : (
                <div style={styles.activitiesList}>
                  {trip.activities.map((act) => {
                    const commentsOpen = !!expandedComments[act._id];
                    return (
                      <div key={act._id} style={{ display: 'flex', flexDirection: 'column', borderBottom: '1px solid var(--border)', paddingBottom: '16px', marginBottom: '16px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <h4 style={styles.itemTitle}>{act.title}</h4>
                            <span style={styles.itemMeta}>
                              ⏰ {act.time}{act.location ? ` | 📍 ${act.location}` : ''}
                            </span>
                          </div>
                          <span style={styles.itemCost}>${(act.cost || 0).toFixed(2)}</span>
                        </div>

                        {/* Collaboration Actions Row (Read-Only) */}
                        <div style={{ display: 'flex', gap: '16px', marginTop: '10px', alignItems: 'center' }}>
                          <span style={{
                            border: '1px solid var(--border)',
                            color: 'var(--text)',
                            padding: '4px 10px',
                            borderRadius: '20px',
                            fontSize: '12px',
                            fontWeight: '600',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px'
                          }}>
                            👍 {act.upvotes?.length || 0}
                          </span>

                          <button
                            onClick={() => toggleCommentsSection(act._id)}
                            style={{
                              background: 'none',
                              border: '1px solid var(--border)',
                              color: 'var(--text)',
                              padding: '4px 10px',
                              borderRadius: '20px',
                              fontSize: '12px',
                              fontWeight: '600',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              transition: 'all 0.2s'
                            }}
                          >
                            💬 {act.comments?.length || 0} Comments
                          </button>
                        </div>

                        {/* Collapsible Comments Section */}
                        {commentsOpen && (
                          <div style={{
                            marginTop: '12px',
                            backgroundColor: 'var(--code-bg)',
                            borderRadius: '8px',
                            padding: '12px',
                            border: '1px solid var(--border)',
                            boxSizing: 'border-box'
                          }}>
                            {/* Comments List */}
                            {(!act.comments || act.comments.length === 0) ? (
                              <p style={{ fontSize: '12px', color: 'var(--text)', margin: 0, fontStyle: 'italic' }}>
                                No comments yet.
                              </p>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                {act.comments.map((comm) => (
                                  <div key={comm._id} style={{ display: 'flex', flexDirection: 'column', borderBottom: '1px dashed var(--border)', paddingBottom: '8px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                                      <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-h)' }}>
                                        {comm.name}
                                      </span>
                                      <span style={{ fontSize: '10px', color: 'var(--text)' }}>
                                        {new Date(comm.createdAt).toLocaleString()}
                                      </span>
                                    </div>
                                    <p style={{ fontSize: '13px', color: 'var(--text-h)', margin: 0 }}>
                                      {comm.text}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'budget' && (
          <div style={styles.tabContent}>
            {/* Centralized Group Billing Dashboard Card */}
            <div style={styles.sectionCard}>
              <h3 style={styles.sectionTitle}>🤝 Centralized Group Billing & Settlements</h3>
              
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: '20px',
                marginBottom: '10px'
              }}>
                {/* Billing Summary Box */}
                <div style={{
                  background: 'var(--code-bg)',
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'center',
                  textAlign: 'center'
                }}>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Centralized Total Expenses
                  </span>
                  <span style={{
                    fontSize: '28px',
                    fontWeight: '800',
                    marginTop: '8px',
                    color: 'var(--accent)'
                  }}>
                    {formatCurrency(totalExpensesLogged)}
                  </span>
                  <span style={{ fontSize: '13px', color: 'var(--text)', marginTop: '6px', fontWeight: '600' }}>
                    Shared equally among {participantsExcludingOwner.length} traveler(s)
                  </span>
                  <span style={{
                    fontSize: '14px',
                    marginTop: '10px',
                    padding: '6px 12px',
                    backgroundColor: 'var(--border)',
                    borderRadius: '6px',
                    fontWeight: '700',
                    color: 'var(--text-h)'
                  }}>
                    Individual Share: {formatCurrency(individualShare)}
                  </span>
                </div>

                {/* Travelers Billing Status Ledger */}
                <div style={{
                  background: 'var(--code-bg)',
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Billing Ledger
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto', maxHeight: '180px' }}>
                    {/* Owner / Organizer row */}
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '13px',
                      paddingBottom: '8px',
                      borderBottom: '1px solid var(--border)'
                    }}>
                      <span style={{ color: 'var(--text-h)', fontWeight: '700' }}>
                        👑 {trip.userId?.name || 'Owner'} (Lead Operator)
                      </span>
                      <span style={{
                        fontSize: '11px',
                        padding: '4px 8px',
                        borderRadius: '12px',
                        backgroundColor: 'var(--accent-bg)',
                        color: 'var(--accent)',
                        fontWeight: '700'
                      }}>
                        Lead Payer (Owed: {formatCurrency(totalExpensesLogged)})
                      </span>
                    </div>

                    {/* Participants rows */}
                    {(participantsExcludingOwner.length === 0) ? (
                      <div style={{ fontSize: '12px', color: 'var(--text)', fontStyle: 'italic', marginTop: '6px' }}>
                        No other participants joined this group yet.
                      </div>
                    ) : (
                      participantsExcludingOwner.map((member) => {
                        const memberId = (member._id || member).toString();
                        const isSettled = trip.settledParticipants?.some(p => (p._id || p).toString() === memberId);

                        return (
                          <div 
                            key={memberId} 
                            style={{ 
                              display: 'flex', 
                              justifyContent: 'space-between', 
                              alignItems: 'center',
                              fontSize: '13px',
                              paddingBottom: '8px',
                              borderBottom: '1px dashed var(--border)'
                            }}
                          >
                            <span style={{ color: 'var(--text-h)', fontWeight: '600' }}>
                              ✈️ {member.name}
                            </span>
                            
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              {isSettled ? (
                                <span style={{
                                  fontSize: '11px',
                                  padding: '4px 8px',
                                  borderRadius: '12px',
                                  backgroundColor: 'rgba(16, 185, 129, 0.08)',
                                  color: '#10b981',
                                  fontWeight: '700',
                                  border: '1px solid rgba(16, 185, 129, 0.2)'
                                }}>
                                  💚 Settled & Paid
                                </span>
                              ) : (
                                <span style={{
                                  fontSize: '11px',
                                  padding: '4px 8px',
                                  borderRadius: '12px',
                                  backgroundColor: 'rgba(239, 68, 68, 0.08)',
                                  color: '#ef4444',
                                  fontWeight: '700',
                                  border: '1px solid rgba(239, 68, 68, 0.2)'
                                }}>
                                  🔴 Due: {formatCurrency(individualShare)}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Budget Overview and Standalone Converter Grid */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: '20px',
              marginBottom: '20px'
            }}>
              {/* Budget Card */}
              <div style={{ ...styles.sectionCard, margin: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h3 style={{ ...styles.sectionTitle, margin: 0 }}>💰 Budget Overview</h3>
                  <select
                    value={selectedCurrency}
                    onChange={(e) => setSelectedCurrency(e.target.value)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '8px',
                      border: '1px solid var(--border)',
                      backgroundColor: 'var(--code-bg)',
                      color: 'var(--text-h)',
                      fontSize: '13px',
                      fontWeight: '600',
                      outline: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="INR">INR (₹)</option>
                    <option value="JPY">JPY (¥)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>

                <div style={styles.budgetOverview}>
                  <div style={styles.budgetItem}>
                    <span style={styles.budgetLabel}>Planned Itinerary Activities:</span>
                    <span style={styles.budgetVal}>{formatCurrency(activitiesTotal)}</span>
                  </div>
                  <div style={styles.budgetItem}>
                    <span style={styles.budgetLabel}>Shared Group Expenses:</span>
                    <span style={styles.budgetVal}>{formatCurrency(expensesTotal)}</span>
                  </div>
                  <div style={{ ...styles.budgetItem, borderTop: '2px solid var(--border)', paddingTop: '12px', marginTop: '12px' }}>
                    <span style={{ ...styles.budgetLabel, fontWeight: '700', color: 'var(--text-h)' }}>Total Estimated Budget:</span>
                    <span style={{ ...styles.budgetVal, fontSize: '20px', color: 'var(--accent)', fontWeight: '700' }}>
                      {formatCurrency(trip.totalCost !== undefined ? trip.totalCost : totalBudget)}
                    </span>
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--text)', display: 'block', marginTop: '10px', fontStyle: 'italic', lineHeight: '1.4' }}>
                    *Planned itinerary activities are paid individually on-site by each traveler. Only Shared Group Expenses (logged below) are paid upfront and billed/split equally by the Lead Operator.
                  </span>
                </div>
              </div>

              {/* Currency Calculator */}
              <div style={{ ...styles.sectionCard, margin: 0 }}>
                <h3 style={styles.sectionTitle}>💱 Currency Calculator</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="number"
                      placeholder="Amount"
                      value={calcAmount}
                      onChange={(e) => setCalcAmount(e.target.value)}
                      style={{
                        flex: 1,
                        padding: '10px 12px',
                        borderRadius: '8px',
                        border: '1px solid var(--border)',
                        backgroundColor: 'var(--code-bg)',
                        color: 'var(--text-h)',
                        fontSize: '14px',
                        outline: 'none'
                      }}
                    />
                    <select
                      value={calcFrom}
                      onChange={(e) => setCalcFrom(e.target.value)}
                      style={{
                        padding: '10px 8px',
                        borderRadius: '8px',
                        border: '1px solid var(--border)',
                        backgroundColor: 'var(--code-bg)',
                        color: 'var(--text-h)',
                        fontSize: '13px',
                        fontWeight: '600',
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      {Object.keys(CURRENCY_RATES).map(cur => (
                        <option key={cur} value={cur}>{cur}</option>
                      ))}
                    </select>
                    <span style={{ display: 'flex', alignItems: 'center', color: 'var(--text)' }}>➔</span>
                    <select
                      value={calcTo}
                      onChange={(e) => setCalcTo(e.target.value)}
                      style={{
                        padding: '10px 8px',
                        borderRadius: '8px',
                        border: '1px solid var(--border)',
                        backgroundColor: 'var(--code-bg)',
                        color: 'var(--text-h)',
                        fontSize: '13px',
                        fontWeight: '600',
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      {Object.keys(CURRENCY_RATES).map(cur => (
                        <option key={cur} value={cur}>{cur}</option>
                      ))}
                    </select>
                  </div>
                  
                  <div style={{
                    padding: '12px 14px',
                    backgroundColor: 'var(--code-bg)',
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}>
                    <span style={{ fontSize: '13px', color: 'var(--text)' }}>Result:</span>
                    <span style={{ fontSize: '18px', fontWeight: '800', color: 'var(--accent)' }}>
                      {calcAmount 
                        ? `${CURRENCY_SYMBOLS[calcTo] || ''}${(parseFloat(calcAmount) / CURRENCY_RATES[calcFrom] * CURRENCY_RATES[calcTo]).toFixed(calcTo === 'JPY' ? 0 : 2)}`
                        : `${CURRENCY_SYMBOLS[calcTo] || ''}0.00`
                      }
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Expense Analytics Dashboard */}
            {totalExpensesLogged > 0 && (
              <div style={styles.sectionCard}>
                <h3 style={styles.sectionTitle}>📊 Expense Analytics Dashboard</h3>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '40px',
                  flexWrap: 'wrap',
                  marginTop: '10px'
                }}>
                  {/* SVG Doughnut Chart */}
                  <div style={{ position: 'relative', width: '220px', height: '220px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="220" height="220" viewBox="0 0 120 120" style={{ transform: 'rotate(-90deg)' }}>
                      <circle cx="60" cy="60" r="50" fill="transparent" stroke="var(--border)" strokeWidth="12" />
                      {(() => {
                        let accumulatedPercent = 0;
                        return expenseCategories.map((cat, idx) => {
                          const amount = categoryTotals[cat] || 0;
                          const percentage = totalExpensesLogged > 0 ? (amount / totalExpensesLogged) : 0;
                          const strokeDash = percentage * 314.16;
                          const strokeOffset = 314.16 - (accumulatedPercent * 314.16);
                          accumulatedPercent += percentage;

                          if (amount === 0) return null;

                          return (
                            <circle
                              key={idx}
                              cx="60"
                              cy="60"
                              r="50"
                              fill="transparent"
                              stroke={categoryColors[cat]?.color || '#6b7280'}
                              strokeWidth="12"
                              strokeDasharray={`${strokeDash} 314.16`}
                              strokeDashoffset={strokeOffset}
                              style={{ transition: 'all 0.5s ease' }}
                            />
                          );
                        });
                      })()}
                    </svg>
                    {/* Central hole text */}
                    <div style={{
                      position: 'absolute',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      textAlign: 'center'
                    }}>
                      <span style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Logged Total
                      </span>
                      <span style={{ fontSize: '15px', fontWeight: '800', color: 'var(--accent)', marginTop: '2px' }}>
                        {formatCurrency(totalExpensesLogged)}
                      </span>
                    </div>
                  </div>

                  {/* Category bars list */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, minWidth: '280px' }}>
                    {expenseCategories.map(cat => {
                      const amount = categoryTotals[cat] || 0;
                      const percentage = totalExpensesLogged > 0 ? (amount / totalExpensesLogged * 100) : 0;
                      if (amount === 0) return null;
                      
                      return (
                        <div key={cat} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-h)', fontWeight: '600' }}>
                              <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: categoryColors[cat]?.color || '#6b7280', display: 'inline-block' }}></span>
                              {cat}
                            </span>
                            <span style={{ color: 'var(--text-h)', fontWeight: '700' }}>
                              {formatCurrency(amount)} <span style={{ color: 'var(--text)', fontWeight: '500', fontSize: '11px' }}>({percentage.toFixed(1)}%)</span>
                            </span>
                          </div>
                          <div style={{ width: '100%', height: '6px', backgroundColor: 'var(--code-bg)', borderRadius: '3px', overflow: 'hidden', border: '1px solid var(--border)' }}>
                            <div style={{ width: `${percentage}%`, height: '100%', backgroundColor: categoryColors[cat]?.color || '#6b7280', transition: 'width 0.6s ease' }}></div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <div style={styles.sectionCard}>
              <h3 style={styles.sectionTitle}>💵 Expenses Log</h3>
              {(!trip.expenses || trip.expenses.length === 0) ? (
                <p style={styles.emptyText}>No expenses logged yet.</p>
              ) : (
                <div style={styles.activitiesList}>
                  {trip.expenses.map((exp) => {
                    const isSettlement = exp.isSettlement === true;
                    return (
                      <div key={exp._id} style={styles.itemRow}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap' }}>
                            <h4 style={styles.itemTitle}>{exp.description}</h4>
                            <span style={{
                              fontSize: '11px',
                              fontWeight: '600',
                              color: isSettlement 
                                ? '#10b981' 
                                : (categoryColors[exp.category || 'Other']?.color || '#6b7280'),
                              backgroundColor: isSettlement 
                                ? 'rgba(16, 185, 129, 0.1)' 
                                : (categoryColors[exp.category || 'Other']?.bg || 'rgba(107, 114, 128, 0.1)'),
                              padding: '2px 8px',
                              borderRadius: '12px',
                              marginLeft: '8px',
                              display: 'inline-block'
                            }}>
                              {isSettlement ? '🤝 Settlement' : (exp.category || 'Other')}
                            </span>
                            {exp.receiptUrl && (
                              <a
                                href={`http://localhost:5001${exp.receiptUrl}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  fontSize: '12px',
                                  color: 'var(--accent)',
                                  textDecoration: 'none',
                                  marginLeft: '12px',
                                  fontWeight: '600'
                                }}
                              >
                                📎 View Receipt
                              </a>
                            )}
                          </div>
                          <span style={styles.itemMeta}>
                            Paid by: {exp.paidBy?.name || 'Unknown'}{isSettlement ? '' : ` — Split among ${exp.splitAmong?.length || 0} member(s)`}
                          </span>
                        </div>
                        <span style={styles.itemCost}>${(exp.amount || 0).toFixed(2)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'members' && (
          <div style={styles.tabContent}>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: '20px',
              alignItems: 'start'
            }}>
              {/* Left card: Travel Group */}
              <div style={{ ...styles.sectionCard, margin: 0 }}>
                <h3 style={styles.sectionTitle}>👥 Travel Group</h3>
                <p style={styles.travelerCount}>
                  {(trip.participants?.length || 0) + 1} traveler(s) on this itinerary
                </p>
                
                <div style={styles.participantsList}>
                  {/* Creator details */}
                  <div style={styles.participantItem}>
                    <div style={styles.avatar}>👑</div>
                    <div>
                      <h4 style={styles.participantName}>
                        {trip.userId?.name || 'Organizer'}
                      </h4>
                      <p style={styles.participantEmail}>
                        Organizer (Creator)
                      </p>
                    </div>
                  </div>

                  {/* Other collaborators details */}
                  {trip.participants && trip.participants
                    .filter((p) => p._id && p._id.toString() !== (trip.userId?._id || trip.userId)?.toString())
                    .map((p) => (
                      <div key={p._id} style={styles.participantItem}>
                        <div style={styles.avatar}>✈️</div>
                        <div>
                          <h4 style={styles.participantName}>{p.name}</h4>
                          <p style={styles.participantEmail}>Collaborator</p>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Right card: Group Packing Checklist (Read-Only) */}
              <div style={{ ...styles.sectionCard, margin: 0 }}>
                <h3 style={styles.sectionTitle}>🧳 Collaborative Group Packing Checklist</h3>
                
                {/* Progress Indicators */}
                <div style={{ marginBottom: '20px' }}>
                  <div style={{ display: 'flex', justifySelf: 'stretch', justifyContent: 'space-between', fontSize: '13px', fontWeight: '600', color: 'var(--text-h)', marginBottom: '6px' }}>
                    <span>Checklist Progress</span>
                    <span>{trip.packingList?.filter(p => p.checked).length || 0} / {trip.packingList?.length || 0} items ({
                      trip.packingList?.length > 0
                        ? Math.round((trip.packingList.filter(p => p.checked).length / trip.packingList.length) * 100)
                        : 0
                    }%)</span>
                  </div>
                  <div style={{ width: '100%', height: '8px', backgroundColor: 'var(--code-bg)', borderRadius: '4px', overflow: 'hidden', border: '1px solid var(--border)' }}>
                    <div style={{
                      width: `${trip.packingList?.length > 0 ? (trip.packingList.filter(p => p.checked).length / trip.packingList.length) * 100 : 0}%`,
                      height: '100%',
                      backgroundColor: 'var(--accent)',
                      transition: 'width 0.4s ease'
                    }}></div>
                  </div>
                </div>

                {/* Checklist items list */}
                {(!trip.packingList || trip.packingList.length === 0) ? (
                  <p style={{ color: 'var(--text)', fontSize: '14px', fontStyle: 'italic', margin: '10px 0 0 0' }}>No items in the packing list yet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {trip.packingList.map((item) => {
                      return (
                        <div key={item._id} style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '10px 14px',
                          backgroundColor: 'var(--code-bg)',
                          border: '1px solid var(--border)',
                          borderRadius: '8px',
                          gap: '12px'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                            <input
                              type="checkbox"
                              checked={item.checked}
                              disabled={true}
                              style={{
                                width: '18px',
                                height: '18px',
                                cursor: 'not-allowed',
                                accentColor: 'var(--accent)'
                              }}
                            />
                            <span style={{
                              fontSize: '14px',
                              color: item.checked ? 'var(--text)' : 'var(--text-h)',
                              textDecoration: item.checked ? 'line-through' : 'none',
                              fontWeight: item.checked ? '500' : '600',
                              transition: 'all 0.2s'
                            }}>
                              {item.item}
                            </span>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            {/* Assignee Badge */}
                            {item.assignedTo ? (
                              <span style={{
                                fontSize: '11px',
                                padding: '4px 8px',
                                borderRadius: '12px',
                                backgroundColor: 'rgba(107, 114, 128, 0.1)',
                                color: 'var(--text-h)',
                                fontWeight: '700',
                                border: '1px solid var(--border)'
                              }}>
                                👤 {item.assignedTo.name || 'Collaborator'}
                              </span>
                            ) : (
                              <span style={{
                                fontSize: '11px',
                                padding: '4px 8px',
                                borderRadius: '12px',
                                backgroundColor: 'rgba(16, 185, 129, 0.08)',
                                color: '#10b981',
                                fontWeight: '700',
                                border: '1px solid rgba(16, 185, 129, 0.2)'
                              }}>
                                🌍 Open
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'diary' && (
          <div style={styles.tabContent}>
            {/* Diary entries list */}
            <div style={styles.sectionCard}>
              <h3 style={styles.sectionTitle}>📖 Experiential Memories Timeline</h3>
              {(!trip.diaryEntries || trip.diaryEntries.length === 0) ? (
                <p style={styles.emptyText}>No memories logged in the travel diary yet.</p>
              ) : (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
                  gap: '24px',
                  marginTop: '12px'
                }}>
                  {trip.diaryEntries.map((entry) => {
                    const linkedAct = trip.activities?.find(a => a._id === entry.activityId);

                    return (
                      <div
                        key={entry._id}
                        style={{
                          background: 'var(--code-bg)',
                          border: '1px solid var(--border)',
                          borderRadius: '12px',
                          overflow: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                          boxShadow: 'var(--shadow)',
                          position: 'relative'
                        }}
                      >
                        {entry.mediaUrl && (
                          <div style={{ width: '100%', height: '200px', overflow: 'hidden', position: 'relative' }}>
                            <img
                              src={`http://localhost:5001${entry.mediaUrl}`}
                              alt="Memory"
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          </div>
                        )}

                        <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', flex: 1, gap: '10px' }}>
                          <div>
                            <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-h)' }}>
                              {entry.userName}
                            </span>
                            <span style={{ fontSize: '11px', color: 'var(--text)', marginLeft: '8px' }}>
                              {new Date(entry.createdAt).toLocaleDateString()}
                            </span>
                          </div>

                          {linkedAct && (
                            <div style={{ alignSelf: 'flex-start' }}>
                              <span style={{
                                fontSize: '11px',
                                fontWeight: '600',
                                color: 'var(--accent)',
                                backgroundColor: 'var(--accent-bg)',
                                padding: '2px 8px',
                                borderRadius: '12px',
                                display: 'inline-block'
                              }}>
                                📌 Linked: {linkedAct.title}
                              </span>
                            </div>
                          )}

                          <p style={{
                            fontSize: '14px',
                            color: 'var(--text-h)',
                            margin: 0,
                            lineHeight: '1.5',
                            flex: 1
                          }}>
                            {entry.text}
                          </p>

                          <button
                            onClick={() => setSelectedPostcardEntry(entry)}
                            style={{
                              marginTop: '8px',
                              alignSelf: 'stretch',
                              padding: '8px 12px',
                              backgroundColor: 'transparent',
                              border: '1px solid var(--accent)',
                              color: 'var(--accent)',
                              borderRadius: '6px',
                              fontSize: '12px',
                              fontWeight: '600',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              transition: 'all 0.2s'
                            }}
                          >
                            ✨ Generate Digital Postcard
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Postcard Modal Overlay */}
      {selectedPostcardEntry && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '20px',
          boxSizing: 'border-box'
        }}>
          <div style={{
            background: 'var(--bg)',
            borderRadius: '16px',
            maxWidth: '750px',
            width: '100%',
            padding: '24px',
            boxShadow: 'var(--shadow)',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            gap: '20px'
          }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '700', color: 'var(--text-h)' }}>
                💌 Custom Digital Postcard
              </h3>
              <button
                onClick={() => setSelectedPostcardEntry(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '20px',
                  cursor: 'pointer',
                  color: 'var(--text)'
                }}
              >
                ✕
              </button>
            </div>

            {/* Postcard Container to be captured */}
            <div
              ref={postcardContainerRef}
              style={{
                width: '100%',
                background: '#faf6eb', // warm aged paper tone
                border: '12px solid #fff',
                boxShadow: '0 8px 24px rgba(0, 0, 0, 0.15)',
                borderRadius: '4px',
                padding: '28px',
                boxSizing: 'border-box',
                fontFamily: 'Georgia, serif',
                color: '#2d251e',
                display: 'grid',
                gridTemplateColumns: '1.2fr 1fr',
                gap: '24px',
                position: 'relative',
                overflow: 'hidden',
                backgroundImage: 'radial-gradient(circle at 100% 150%, #eae3d2 24%, #faf6eb 25%, #faf6eb 28%, #eae3d2 29%, #eae3d2 36%, transparent 36%, transparent 40%, #eae3d2 40%, #eae3d2 42%, transparent 42%)',
                backgroundSize: '100px 100px'
              }}
            >
              {/* Left Column: Note & Signature */}
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                borderRight: '2px dashed #dcd3be',
                paddingRight: '24px',
                minHeight: '260px'
              }}>
                <div>
                  <h4 style={{
                    margin: '0 0 16px 0',
                    fontSize: '24px',
                    fontFamily: '"Georgia", serif',
                    fontStyle: 'italic',
                    color: '#633917'
                  }}>
                    Greetings from {trip?.destination || 'Abroad'}!
                  </h4>
                  <p style={{
                    margin: 0,
                    fontSize: '15px',
                    lineHeight: '1.6',
                    fontFamily: '"Georgia", serif',
                    fontStyle: 'italic',
                    color: '#3d3025',
                    wordBreak: 'break-word'
                  }}>
                    "{selectedPostcardEntry.text}"
                  </p>
                </div>

                <div style={{ marginTop: '16px' }}>
                  <p style={{
                    margin: 0,
                    fontSize: '14px',
                    fontStyle: 'italic',
                    color: '#633917',
                    fontWeight: '600'
                  }}>
                    — Shared by {selectedPostcardEntry.userName}
                  </p>
                  <p style={{ margin: '4px 0 0 0', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '1px', color: '#8c7d6b' }}>
                    Experiential Travel Scope Diaries
                  </p>
                </div>
              </div>

              {/* Right Column: Polaroid Image & Stamp */}
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                alignItems: 'center',
                minHeight: '260px',
                position: 'relative'
              }}>
                {/* Stamp */}
                <div style={{
                  position: 'absolute',
                  top: '-12px',
                  right: '-12px',
                  width: '64px',
                  height: '76px',
                  border: '3px dashed #b54738',
                  padding: '4px',
                  borderRadius: '2px',
                  background: '#fff',
                  transform: 'rotate(8deg)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  userSelect: 'none',
                  opacity: 0.85
                }}>
                  <div style={{ fontSize: '18px', color: '#b54738' }}>✈️</div>
                  <div style={{
                    fontSize: '8px',
                    fontWeight: 'bold',
                    color: '#b54738',
                    textAlign: 'center',
                    marginTop: '2px',
                    textTransform: 'uppercase'
                  }}>
                    {trip?.destination?.substring(0, 10) || 'POST'}
                  </div>
                  <div style={{ fontSize: '7px', color: '#888', marginTop: '2px' }}>
                    {new Date(selectedPostcardEntry.createdAt).toLocaleDateString()}
                  </div>
                </div>

                {/* Polaroid Bordered Photo */}
                <div style={{
                  marginTop: '60px',
                  background: '#fff',
                  padding: '8px 8px 24px 8px',
                  boxShadow: '0 4px 10px rgba(0,0,0,0.1)',
                  transform: 'rotate(-4deg)',
                  width: '180px',
                  border: '1px solid #ddd'
                }}>
                  {selectedPostcardEntry.mediaUrl ? (
                    <img
                      src={`http://localhost:5001${selectedPostcardEntry.mediaUrl}`}
                      alt="Polaroid"
                      style={{
                        width: '100%',
                        height: '120px',
                        objectFit: 'cover',
                        filter: 'sepia(0.2) contrast(1.1)'
                      }}
                    />
                  ) : (
                    <div style={{
                      width: '100%',
                      height: '120px',
                      background: '#f0ede6',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '12px',
                      color: '#a09689',
                      textAlign: 'center',
                      padding: '8px',
                      boxSizing: 'border-box'
                    }}>
                      ☀️ Dreaming of {trip?.destination || 'Adventure'}
                    </div>
                  )}
                  <div style={{
                    textAlign: 'center',
                    fontSize: '12px',
                    color: '#555',
                    marginTop: '8px',
                    fontWeight: 'bold'
                  }}>
                    {trip?.destination}
                  </div>
                </div>

                <div style={{
                  fontSize: '11px',
                  color: '#8c7d6b',
                  textAlign: 'center',
                  marginTop: '16px',
                  letterSpacing: '0.5px'
                }}>
                  📅 {new Date(trip?.startDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                </div>
              </div>
            </div>

            {/* Modal Controls */}
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '8px' }}>
              <button
                onClick={() => setSelectedPostcardEntry(null)}
                style={{
                  padding: '10px 18px',
                  backgroundColor: 'var(--code-bg)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-h)',
                  borderRadius: '6px',
                  fontSize: '14px',
                  fontWeight: '600',
                  cursor: 'pointer'
                }}
              >
                Close
              </button>
              <button
                onClick={handleDownloadPostcard}
                style={{
                  padding: '10px 18px',
                  backgroundColor: 'var(--accent)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: '6px',
                  fontSize: '14px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                📥 Download Postcard (PNG)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Premium Layout Styling ──────────────────────────────────────────────────
const styles = {
  container: {
    padding: '40px 20px',
    maxWidth: '1200px',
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
  tripTitle: {
    fontSize: '32px',
    fontWeight: '700',
    color: 'var(--text-h)',
    margin: 0,
  },
  tripSubtitle: {
    fontSize: '16px',
    color: 'var(--text)',
    margin: '4px 0 0 0',
  },
  mainLayout: {
    display: 'flex',
    gap: '30px',
    flexWrap: 'wrap',
    width: '100%',
  },
  tabsContainer: {
    display: 'flex',
    gap: '12px',
    marginBottom: '24px',
    borderBottom: '1px solid var(--border)',
    paddingBottom: '10px',
    flexWrap: 'wrap',
  },
  tabButton: {
    background: 'none',
    border: 'none',
    color: 'var(--text)',
    fontSize: '15px',
    fontWeight: '600',
    padding: '10px 16px',
    cursor: 'pointer',
    borderRadius: '6px',
    transition: 'background-color 0.2s, color 0.2s',
  },
  activeTabButton: {
    background: 'var(--accent-bg)',
    border: 'none',
    color: 'var(--accent)',
    fontSize: '15px',
    fontWeight: '700',
    padding: '10px 16px',
    cursor: 'pointer',
    borderRadius: '6px',
  },
  tabContent: {
    display: 'flex',
    flexDirection: 'column',
    gap: '30px',
    width: '100%',
  },
  overviewGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '20px',
    width: '100%',
  },
  overviewItem: {
    background: 'var(--code-bg)',
    padding: '18px',
    borderRadius: '10px',
    border: '1px solid var(--border)',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  overviewLabel: {
    fontSize: '12px',
    fontWeight: '600',
    color: 'var(--text)',
    textTransform: 'uppercase',
  },
  overviewValue: {
    fontSize: '16px',
    fontWeight: '700',
    color: 'var(--text-h)',
  },
  sectionCard: {
    background: 'var(--bg)',
    border: '1px solid var(--border)',
    borderRadius: '16px',
    padding: '28px',
    boxShadow: 'var(--shadow)',
    boxSizing: 'border-box',
  },
  sectionTitle: {
    fontSize: '20px',
    fontWeight: '600',
    color: 'var(--text-h)',
    margin: '0 0 20px 0',
  },
  budgetOverview: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  budgetItem: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '15px',
    color: 'var(--text)',
  },
  budgetLabel: {
    fontWeight: '500',
  },
  budgetVal: {
    fontWeight: '600',
    color: 'var(--text-h)',
  },
  activitiesList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  },
  itemRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: '14px',
    borderBottom: '1px solid var(--border)',
  },
  itemTitle: {
    margin: 0,
    fontSize: '16px',
    color: 'var(--text-h)',
    fontWeight: '600',
  },
  itemMeta: {
    fontSize: '13px',
    color: 'var(--text)',
    marginTop: '2px',
    display: 'block',
  },
  itemCost: {
    fontWeight: '600',
    color: 'var(--text-h)',
    fontSize: '15px',
  },
  emptyText: {
    color: 'var(--text)',
    fontSize: '15px',
    margin: '0 0 20px 0',
  },
  travelerCount: {
    fontSize: '14px',
    color: 'var(--text)',
    margin: '0 0 20px 0',
    fontWeight: '500',
  },
  participantsList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  },
  participantItem: {
    display: 'flex',
    gap: '12px',
    alignItems: 'center',
  },
  avatar: {
    width: '38px',
    height: '38px',
    borderRadius: '50%',
    backgroundColor: 'var(--code-bg)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: '1px solid var(--border)',
    fontSize: '18px',
  },
  participantName: {
    margin: 0,
    fontSize: '15px',
    color: 'var(--text-h)',
    fontWeight: '600',
  },
  participantEmail: {
    margin: 0,
    fontSize: '12px',
    color: 'var(--text)',
  },
  loadingContainer: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '100px 20px',
    gap: '16px',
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
  errorCard: {
    background: 'var(--bg)',
    border: '1px solid var(--border)',
    borderRadius: '12px',
    padding: '30px',
    textAlign: 'center',
    maxWidth: '400px',
    margin: '0 auto',
    boxShadow: 'var(--shadow)',
  },
  errorText: {
    color: '#ef4444',
    marginBottom: '20px',
    fontSize: '16px',
  },
  backButton: {
    textDecoration: 'none',
    backgroundColor: 'var(--accent)',
    color: '#fff',
    padding: '10px 20px',
    borderRadius: '6px',
    fontWeight: '600',
    fontSize: '14px',
    display: 'inline-block',
  },
  heroBannerWrapper: {
    position: 'relative',
    width: '100%',
    height: '280px',
    borderRadius: '16px',
    overflow: 'hidden',
    marginBottom: '32px',
    backgroundColor: '#000',
  },
  heroBannerImage: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    display: 'block',
  },
  heroBannerOverlay: {
    position: 'absolute',
    inset: 0,
    background: 'linear-gradient(to bottom, transparent 40%, rgba(0,0,0,0.45))',
  },
  heroBannerGradient: {
    width: '100%',
    height: '280px',
    borderRadius: '16px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '32px',
  },
  heroBannerInitial: {
    fontSize: '80px',
    fontWeight: '700',
    color: 'rgba(255,255,255,0.6)',
    userSelect: 'none',
  },
  modeTraveler: {
    fontSize: '14px',
    fontWeight: '700',
    color: 'var(--accent)',
    backgroundColor: 'var(--accent-bg)',
    border: '1px solid var(--accent-border)',
    padding: '6px 12px',
    borderRadius: '6px',
    display: 'inline-block',
    margin: '8px 0 16px 0',
  },
  mapContainer: {
    height: '350px',
    width: '100%',
    borderRadius: '12px',
    border: '1px solid var(--border)',
    overflow: 'hidden',
    position: 'relative',
    zIndex: 1,
  },
};

// Add custom spinner animations
if (typeof document !== 'undefined') {
  const styleId = 'details-spinner-style';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.innerHTML = `
      @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
    `;
    document.head.appendChild(style);
  }
}
