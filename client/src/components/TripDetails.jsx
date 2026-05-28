import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { io } from 'socket.io-client';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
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

export default function TripDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('overview');
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(false);

  // Activity Form States
  const [activityTitle, setActivityTitle] = useState('');
  const [activityTime, setActivityTime] = useState('');
  const [activityCost, setActivityCost] = useState('');
  const [activityLocation, setActivityLocation] = useState('');

  // Expense Form State
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('Other');
  const [receiptFile, setReceiptFile] = useState(null);
  const fileInputRef = useRef(null);

  // Collaboration States
  const [expandedComments, setExpandedComments] = useState({});
  const [commentInputs, setCommentInputs] = useState({});

  // Diary Form States
  const [diaryText, setDiaryText] = useState('');
  const [diaryMediaFile, setDiaryMediaFile] = useState(null);
  const [diaryActivityId, setDiaryActivityId] = useState('');
  const diaryFileInputRef = useRef(null);

  // Postcard States
  const [selectedPostcardEntry, setSelectedPostcardEntry] = useState(null);
  const postcardContainerRef = useRef(null);



  // Packing List States
  const [packingItemText, setPackingItemText] = useState('');
  const [packingAssignee, setPackingAssignee] = useState('');

  // Currency Converter States
  const [selectedCurrency, setSelectedCurrency] = useState('USD');
  const [calcAmount, setCalcAmount] = useState('');
  const [calcFrom, setCalcFrom] = useState('USD');
  const [calcTo, setCalcTo] = useState('EUR');

  // Chat States
  const [chatMessages, setChatMessages] = useState([]);
  const [newMessageText, setNewMessageText] = useState('');
  const chatSocketRef = useRef(null);
  const chatEndRef = useRef(null);

  const toggleCommentsSection = (actId) => {
    setExpandedComments((prev) => ({ ...prev, [actId]: !prev[actId] }));
  };

  const handleCommentInputChange = (actId, value) => {
    setCommentInputs((prev) => ({ ...prev, [actId]: value }));
  };

  const user = localStorage.getItem('user') ? JSON.parse(localStorage.getItem('user')) : null;
  const currentUser = user ? { ...user, id: user.id || user._id } : null;

  // 1. Fetch Trip details query
  const { data: trip, isLoading: loading, error: fetchError } = useQuery({
    queryKey: ['trip', id],
    queryFn: async () => {
      const res = await axios.get(`http://localhost:5001/api/trips/${id}`);
      return res.data.data;
    },
    enabled: !!user && !!id,
  });

  if (trip && trip.userId && !trip.ownerId) {
    trip.ownerId = typeof trip.userId === 'object' ? trip.userId._id : trip.userId;
  }
  const isOwner = currentUser?.id === trip?.ownerId;
  const isCollaborator = isOwner || (trip?.participants && trip.participants.some(p => (p._id || p).toString() === currentUser?.id));

  // Fetch Chat History
  useEffect(() => {
    if (!id || !user) return;
    const fetchChatHistory = async () => {
      try {
        const res = await axios.get(`http://localhost:5001/api/trips/${id}/chat`);
        if (res.data.success) {
          setChatMessages(res.data.data);
        }
      } catch (err) {
        console.error('Error fetching chat history:', err);
      }
    };
    fetchChatHistory();
  }, [id, user]);

  // Socket.io Connection
  useEffect(() => {
    if (!id || !currentUser) return;

    const socket = io('http://localhost:5001');
    chatSocketRef.current = socket;

    socket.emit('join_trip', id);

    socket.on('receive_message', (message) => {
      setChatMessages((prev) => [...prev, message]);
    });

    return () => {
      socket.emit('leave_trip', id);
      socket.disconnect();
    };
  }, [id, currentUser?.id]);

  useEffect(() => {
    if (activeTab === 'chat' && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, activeTab]);

  const handleSendMessage = (e) => {
    if (e) e.preventDefault();
    if (!newMessageText.trim() || !chatSocketRef.current) return;

    chatSocketRef.current.emit('send_message', {
      tripId: id,
      userId: currentUser.id,
      userName: currentUser.name,
      text: newMessageText
    });

    setNewMessageText('');
  };

  const handleNotifyPayment = (name, shareAmount) => {
    if (!chatSocketRef.current) return;
    const alertMessage = `💸 [Payment Verification] I have marked my share of ${formatCurrency(shareAmount)} as paid. Please verify!`;
    
    chatSocketRef.current.emit('send_message', {
      tripId: id,
      userId: currentUser.id,
      userName: currentUser.name,
      text: alertMessage
    });

    setActiveTab('chat');
  };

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

  console.log('Current User ID:', currentUser?.id);
  console.log('Trip Owner ID:', trip?.ownerId);

  const mapRef = useRef(null);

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

  const handleExportPDF = async () => {
    setIsExportingPDF(true);
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      let currentY = 15;

      // 1. Try to load and draw cover image if present
      if (trip.coverImage) {
        try {
          const imageUrl = `http://localhost:5001${trip.coverImage}`;
          const base64Img = await new Promise((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = 'Anonymous';
            img.onload = () => {
              const canvas = document.createElement('canvas');
              canvas.width = img.width;
              canvas.height = img.height;
              const ctx = canvas.getContext('2d');
              ctx.drawImage(img, 0, 0);
              resolve(canvas.toDataURL('image/jpeg'));
            };
            img.onerror = (e) => reject(new Error('Image load failed'));
            img.src = imageUrl;
          });
          doc.addImage(base64Img, 'JPEG', 14, currentY, 182, 45);
          currentY += 55;
        } catch (imgErr) {
          console.warn('Could not load cover image for PDF, falling back to banner:', imgErr);
          doc.setFillColor(31, 41, 55);
          doc.rect(14, currentY, 182, 30, 'F');
          currentY += 40;
        }
      } else {
        doc.setFillColor(79, 70, 229);
        doc.rect(14, currentY, 182, 30, 'F');
        currentY += 40;
      }

      // 2. Title and Trip Metadata
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.setTextColor(31, 41, 55);
      doc.text(trip.title, 14, currentY);
      currentY += 8;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.setTextColor(107, 114, 128);
      doc.text(`Destination: ${trip.destination}`, 14, currentY);
      currentY += 6;
      doc.text(
        `Dates: ${new Date(trip.startDate).toLocaleDateString()} - ${new Date(trip.endDate).toLocaleDateString()}`,
        14,
        currentY
      );
      currentY += 12;

      // 3. Travel Group Members
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(31, 41, 55);
      doc.text('Travel Group Members', 14, currentY);
      currentY += 7;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(55, 65, 81);
      doc.text(`• [Organizer] ${trip.userId?.name || 'Owner'} (${trip.userId?.email || 'N/A'})`, 16, currentY);
      
      const uniqueParticipants = trip.participants.filter(
        (p) => p._id && p._id.toString() !== trip.ownerId?.toString()
      );

      uniqueParticipants.forEach((p) => {
        currentY += 6;
        doc.text(`• [Collaborator] ${p.name} (${p.email})`, 16, currentY);
      });
      currentY += 12;

      // 4. Sorted Itinerary Table
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(31, 41, 55);
      doc.text('Activities Itinerary', 14, currentY);

      const tableHeaders = [['Time', 'Activity Title', 'Cost']];
      const tableRows = trip.activities.map((act) => [
        act.time,
        act.title,
        `$${(act.cost || 0).toFixed(2)}`,
      ]);

      autoTable(doc, {
        startY: currentY + 4,
        head: tableHeaders,
        body: tableRows,
        theme: 'striped',
        headStyles: { fillColor: [79, 70, 229], halign: 'left' },
        margin: { left: 14, right: 14 },
        styles: { fontSize: 10, cellPadding: 4 },
        columnStyles: {
          0: { cellWidth: 40 },
          1: { cellWidth: 'auto' },
          2: { cellWidth: 35, halign: 'right' },
        },
      });

      // 5. Budget and Cost Summary Box
      const finalY = doc.lastAutoTable.finalY || currentY + 30;
      
      const pageHeight = doc.internal.pageSize.height;
      let summaryY = finalY + 12;
      if (summaryY + 40 > pageHeight) {
        doc.addPage();
        summaryY = 20;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(31, 41, 55);
      doc.text('Budget Summary', 14, summaryY);
      summaryY += 8;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(55, 65, 81);
      
      const activitiesTotal = trip.activities.reduce((sum, act) => sum + (act.cost || 0), 0);
      const expensesTotal = trip.expenses.reduce((sum, exp) => sum + (exp.amount || 0), 0);
      const totalBudget = activitiesTotal + expensesTotal;
      const finalTotal = trip.totalCost !== undefined ? trip.totalCost : totalBudget;

      doc.text(`Total Activities Cost:`, 14, summaryY);
      doc.text(`$${activitiesTotal.toFixed(2)}`, 196, summaryY, { align: 'right' });
      summaryY += 6;

      doc.text(`Total Additional Expenses:`, 14, summaryY);
      doc.text(`$${expensesTotal.toFixed(2)}`, 196, summaryY, { align: 'right' });
      summaryY += 6;

      doc.setDrawColor(229, 231, 235);
      doc.line(14, summaryY, 196, summaryY);
      summaryY += 6;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(79, 70, 229);
      doc.text(`Estimated Total Trip Cost:`, 14, summaryY);
      doc.text(`$${finalTotal.toFixed(2)}`, 196, summaryY, { align: 'right' });

      // 6. Page Numbers and Page Footer
      const totalPages = doc.internal.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8);
        doc.setTextColor(156, 163, 175);
        doc.text(`Page ${i} of ${totalPages}`, 196, 287, { align: 'right' });
        doc.text(`Generated by Travel Itinerary Planner SaaS`, 14, 287);
      }

      const fileName = `${trip.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_itinerary.pdf`;
      doc.save(fileName);
    } catch (err) {
      console.error('Error generating PDF:', err);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setIsExportingPDF(false);
    }
  };

  const handleCopyShareLink = () => {
    const shareUrl = `${window.location.origin}/share/trip/${trip._id}`;
    navigator.clipboard.writeText(shareUrl)
      .then(() => {
        setCopyFeedback(true);
        setTimeout(() => setCopyFeedback(false), 2000);
      })
      .catch((err) => {
        console.error('Failed to copy share link:', err);
        alert('Failed to copy share link. Please copy it manually: ' + shareUrl);
      });
  };

  useEffect(() => {
    if (!user) {
      navigate('/login');
    }
  }, [user, navigate]);

  // 2. Add Activity Mutation
  const addActivityMutation = useMutation({
    mutationFn: async ({ title, time, cost, location, latitude, longitude }) => {
      const res = await axios.post(`http://localhost:5001/api/trips/${id}/activity`, {
        title,
        time,
        cost,
        location,
        latitude,
        longitude
      });
      return res.data;
    },
    onSuccess: () => {
      setActivityTitle('');
      setActivityTime('');
      setActivityCost('');
      setActivityLocation('');
      queryClient.invalidateQueries({ queryKey: ['trip', id] });
    },
    onError: (err) => {
      console.error('Error adding activity:', err);
      alert(err.response?.data?.message || 'Failed to add activity. Please try again.');
    }
  });

  const handleAddActivity = async (e) => {
    e.preventDefault();
    if (!activityTitle.trim() || !activityTime.trim()) return;
    const costNum = parseFloat(activityCost) || 0;

    let lat = null;
    let lon = null;
    const locTrim = activityLocation.trim();

    if (locTrim) {
      try {
        const geoRes = await axios.get(`http://localhost:5001/api/trips/geocode`, {
          params: { q: locTrim }
        });
        if (geoRes.data && geoRes.data.success && geoRes.data.data.length > 0) {
          lat = parseFloat(geoRes.data.data[0].lat);
          lon = parseFloat(geoRes.data.data[0].lon);
        }
      } catch (err) {
        console.warn('Geocoding failed for location:', locTrim, err);
      }
    }

    addActivityMutation.mutate({
      title: activityTitle.trim(),
      time: activityTime.trim(),
      cost: costNum,
      location: locTrim,
      latitude: lat,
      longitude: lon
    });
  };

  // 3. Add Expense Mutation (supports FormData for receipt uploads)
  const addExpenseMutation = useMutation({
    mutationFn: async (formData) => {
      const res = await axios.post(`http://localhost:5001/api/trips/${id}/expense`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      return res.data;
    },
    onSuccess: () => {
      setExpenseDesc('');
      setExpenseAmount('');
      setExpenseCategory('Other');
      setReceiptFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      queryClient.invalidateQueries({ queryKey: ['trip', id] });
    },
    onError: (err) => {
      console.error('Error adding expense:', err);
      alert(err.response?.data?.message || 'Failed to add expense. Please try again.');
    }
  });

  const handleAddExpense = (e) => {
    e.preventDefault();
    if (!expenseDesc.trim() || !expenseAmount) return;
    const amountNum = parseFloat(expenseAmount) || 0;

    const formData = new FormData();
    formData.append('description', expenseDesc.trim());
    formData.append('amount', amountNum);
    formData.append('category', expenseCategory);
    if (receiptFile) {
      formData.append('receipt', receiptFile);
    }

    addExpenseMutation.mutate(formData);
  };

  // Delete Activity Mutation
  const deleteActivityMutation = useMutation({
    mutationFn: async (activityId) => {
      const res = await axios.delete(`http://localhost:5001/api/trips/${id}/activity/${activityId}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trip', id] });
    },
    onError: (err) => {
      console.error('Error deleting activity:', err);
      alert(err.response?.data?.message || 'Failed to delete activity. Please try again.');
    }
  });

  const handleDeleteActivity = (activityId) => {
    if (window.confirm('Are you sure you want to delete this activity?')) {
      deleteActivityMutation.mutate(activityId);
    }
  };

  // Delete Expense Mutation
  const deleteExpenseMutation = useMutation({
    mutationFn: async (expenseId) => {
      const res = await axios.delete(`http://localhost:5001/api/trips/${id}/expense/${expenseId}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trip', id] });
    },
    onError: (err) => {
      console.error('Error deleting expense:', err);
      alert(err.response?.data?.message || 'Failed to delete expense. Please try again.');
    }
  });

  const handleDeleteExpense = (expenseId) => {
    if (window.confirm('Are you sure you want to delete this expense?')) {
      deleteExpenseMutation.mutate(expenseId);
    }
  };

  // Toggle Upvote Mutation
  const toggleUpvoteMutation = useMutation({
    mutationFn: async (activityId) => {
      const res = await axios.put(`http://localhost:5001/api/trips/${id}/activity/${activityId}/upvote`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trip', id] });
    },
    onError: (err) => {
      console.error('Error toggling upvote:', err);
      alert(err.response?.data?.message || 'Failed to toggle upvote.');
    }
  });

  // Add Comment Mutation
  const addCommentMutation = useMutation({
    mutationFn: async ({ activityId, text }) => {
      const res = await axios.post(`http://localhost:5001/api/trips/${id}/activity/${activityId}/comment`, { text });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trip', id] });
    },
    onError: (err) => {
      console.error('Error posting comment:', err);
      alert(err.response?.data?.message || 'Failed to post comment.');
    }
  });

  // Delete Comment Mutation
  const deleteCommentMutation = useMutation({
    mutationFn: async ({ activityId, commentId }) => {
      const res = await axios.delete(`http://localhost:5001/api/trips/${id}/activity/${activityId}/comment/${commentId}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trip', id] });
    },
    onError: (err) => {
      console.error('Error deleting comment:', err);
      alert(err.response?.data?.message || 'Failed to delete comment.');
    }
  });

  // Packing List Mutations
  const addPackingMutation = useMutation({
    mutationFn: async ({ item, assignedTo }) => {
      const payload = { item };
      if (assignedTo) payload.assignedTo = assignedTo;
      const res = await axios.post(`http://localhost:5001/api/trips/${id}/packing`, payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trip', id] });
      setPackingItemText('');
      setPackingAssignee('');
    },
    onError: (err) => {
      console.error('Error adding packing item:', err);
      alert(err.response?.data?.message || 'Failed to add packing item.');
    }
  });

  const togglePackingMutation = useMutation({
    mutationFn: async ({ itemId, checked }) => {
      const res = await axios.put(`http://localhost:5001/api/trips/${id}/packing/${itemId}/check`, { checked });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trip', id] });
    },
    onError: (err) => {
      console.error('Error toggling packing status:', err);
      alert(err.response?.data?.message || 'Failed to toggle item.');
    }
  });

  const deletePackingMutation = useMutation({
    mutationFn: async (itemId) => {
      const res = await axios.delete(`http://localhost:5001/api/trips/${id}/packing/${itemId}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trip', id] });
    },
    onError: (err) => {
      console.error('Error deleting packing item:', err);
      alert(err.response?.data?.message || 'Failed to delete item.');
    }
  });

  const settleMemberMutation = useMutation({
    mutationFn: async ({ memberId, settled }) => {
      const res = await axios.put(`http://localhost:5001/api/trips/${id}/settle-member`, { memberId, settled });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trip', id] });
    },
    onError: (err) => {
      console.error('Error settling member payment:', err);
      alert(err.response?.data?.message || 'Failed to update payment settlement.');
    }
  });

  // Add Diary Entry Mutation
  const addDiaryEntryMutation = useMutation({
    mutationFn: async (formData) => {
      const res = await axios.post(`http://localhost:5001/api/trips/${id}/diary`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      return res.data;
    },
    onSuccess: () => {
      setDiaryText('');
      setDiaryMediaFile(null);
      setDiaryActivityId('');
      if (diaryFileInputRef.current) diaryFileInputRef.current.value = '';
      queryClient.invalidateQueries({ queryKey: ['trip', id] });
    },
    onError: (err) => {
      console.error('Error adding memory:', err);
      alert(err.response?.data?.message || 'Failed to post memory. Please try again.');
    }
  });

  const handleAddDiaryEntry = (e) => {
    e.preventDefault();
    if (!diaryText.trim()) return;

    const formData = new FormData();
    formData.append('text', diaryText.trim());
    if (diaryActivityId) {
      formData.append('activityId', diaryActivityId);
    }
    if (diaryMediaFile) {
      formData.append('media', diaryMediaFile);
    }

    addDiaryEntryMutation.mutate(formData);
  };

  // Delete Diary Entry Mutation
  const deleteDiaryEntryMutation = useMutation({
    mutationFn: async (entryId) => {
      const res = await axios.delete(`http://localhost:5001/api/trips/${id}/diary/${entryId}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trip', id] });
    },
    onError: (err) => {
      console.error('Error deleting diary memory:', err);
      alert(err.response?.data?.message || 'Failed to delete memory. Please try again.');
    }
  });

  const handleDeleteDiaryEntry = (entryId) => {
    if (window.confirm('Are you sure you want to delete this memory from the diary?')) {
      deleteDiaryEntryMutation.mutate(entryId);
    }
  };

  // Postcard PNG Download Handler
  const handleDownloadPostcard = async () => {
    if (!postcardContainerRef.current) return;
    try {
      const canvas = await html2canvas(postcardContainerRef.current, {
        useCORS: true,
        scale: 2, // higher resolution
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

  // 4. Delete Trip Mutation
  const deleteTripMutation = useMutation({
    mutationFn: async () => {
      await axios.delete(`http://localhost:5001/api/trips/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      navigate('/dashboard');
    },
    onError: (err) => {
      console.error('Error deleting trip:', err);
      alert(err.response?.data?.message || 'Failed to delete trip. Please try again.');
    }
  });

  const handleDeleteTrip = () => {
    if (window.confirm('Are you sure you want to delete this trip?')) {
      deleteTripMutation.mutate();
    }
  };

  const activityLoading = addActivityMutation.isPending;
  const expenseLoading = addExpenseMutation.isPending;

  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <div style={styles.spinner}></div>
        <p style={styles.loadingText}>Fetching trip details...</p>
      </div>
    );
  }

  const error = fetchError ? 'Failed to load trip details or unauthorized.' : '';

  if (error || !trip) {
    return (
      <div style={styles.container}>
        <div style={styles.errorCard}>
          <p style={styles.errorText}>{error || 'Trip details not found.'}</p>
          <Link to="/dashboard" style={styles.backButton}>Back to Dashboard</Link>
        </div>
      </div>
    );
  }

  // Budget calculations
  const activitiesTotal = trip.activities.reduce((sum, act) => sum + (act.cost || 0), 0);
  const expensesTotal = trip.expenses.reduce((sum, exp) => sum + (exp.amount || 0), 0);
  const totalBudget = activitiesTotal + expensesTotal;

  // Centralized Category Totals calculations
  const expenseCategories = ['Transport', 'Accommodation', 'Food', 'Activities', 'Permits', 'Other'];
  const categoryTotals = expenseCategories.reduce((acc, cat) => {
    acc[cat] = 0;
    return acc;
  }, {});

  (trip.expenses || []).forEach(exp => {
    if (exp.isSettlement) return;
    const cat = exp.category || 'Other';
    if (categoryTotals[cat] !== undefined) {
      categoryTotals[cat] += exp.amount || 0;
    } else {
      categoryTotals['Other'] += exp.amount || 0;
    }
  });

  const totalExpensesLogged = Object.values(categoryTotals).reduce((sum, val) => sum + val, 0);

  // Group split details (excl. owner/operator)
  const participantsExcludingOwner = (trip.participants || []).filter(p => (p._id || p).toString() !== trip.ownerId);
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
          <Link to="/dashboard" style={styles.backLink}>← Back to Dashboard</Link>
          <h3 style={isOwner ? styles.modeOrganizer : styles.modeReadOnly}>
            {isOwner ? 'Mode: Organizer' : 'Mode: Read-Only'}
          </h3>
          <h1 style={styles.tripTitle}>{trip.title}</h1>
          <p style={styles.tripSubtitle}>
            📍 {trip.destination} | 📅 {new Date(trip.startDate).toLocaleDateString()} - {new Date(trip.endDate).toLocaleDateString()}
          </p>
        </div>
        <div style={styles.headerRight}>
          <div style={styles.tripIdBox}>
            <span style={styles.tripIdLabel}>Trip ID (Share with friends):</span>
            <code style={styles.tripIdCode}>{trip._id}</code>
          </div>
          <div style={styles.actionControls}>
            <button
              onClick={handleExportPDF}
              disabled={isExportingPDF}
              style={styles.pdfButton}
            >
              📄 {isExportingPDF ? 'Generating PDF...' : 'Export Itinerary (PDF)'}
            </button>
            <button
              onClick={handleCopyShareLink}
              style={styles.shareButton}
            >
              🔗 {copyFeedback ? 'Link Copied!' : 'Copy Share Link'}
            </button>
            {isOwner && (
              <div style={styles.ownerActions}>
                <Link to={`/edit-trip/${trip._id}`} style={styles.editButton}>
                  ⚙️ Edit Trip
                </Link>
                <button
                  onClick={handleDeleteTrip}
                  disabled={deleteTripMutation.isPending}
                  style={styles.deleteButton}
                >
                  🗑️ {deleteTripMutation.isPending ? 'Deleting...' : 'Delete Trip'}
                </button>
              </div>
            )}
          </div>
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
        <button
          onClick={() => setActiveTab('chat')}
          style={activeTab === 'chat' ? styles.activeTabButton : styles.tabButton}
        >
          💬 Group Chat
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
                  <span style={styles.overviewValue}>👥 {trip.participants.length + 1} traveler(s)</span>
                </div>
              </div>
            </div>

            <div style={styles.sectionCard}>
              <h3 style={styles.sectionTitle}>📊 Financial & Schedule Summary</h3>
              <div style={styles.budgetOverview}>
                <div style={styles.budgetItem}>
                  <span style={styles.budgetLabel}>Activities Booked:</span>
                  <span style={styles.budgetVal}>
                    {trip.activities.length} activity(ies) (${activitiesTotal.toFixed(2)})
                  </span>
                </div>
                <div style={styles.budgetItem}>
                  <span style={styles.budgetLabel}>Logged Expenses:</span>
                  <span style={styles.budgetVal}>
                    {trip.expenses.length} item(s) (${expensesTotal.toFixed(2)})
                  </span>
                </div>
                <div style={{ ...styles.budgetItem, borderTop: '2px solid var(--border)', paddingTop: '12px', marginTop: '12px' }}>
                  <span style={{ ...styles.budgetLabel, fontWeight: '700', color: 'var(--text-h)' }}>Estimated Total Cost:</span>
                  <span style={{ ...styles.budgetVal, fontSize: '20px', color: 'var(--accent)', fontWeight: '700' }}>
                    ${(trip.totalCost !== undefined ? trip.totalCost : totalBudget).toFixed(2)}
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

            {/* Activities list */}
            <div style={styles.sectionCard}>
              <h3 style={styles.sectionTitle}>📅 Activities Schedule</h3>
              {trip.activities.length === 0 ? (
                <p style={styles.emptyText}>No activities added yet.</p>
              ) : (
                <div style={styles.activitiesList}>
                  {trip.activities.map((act) => {
                    const isUpvotedByMe = act.upvotes?.includes(currentUser?.id);
                    const commentsOpen = !!expandedComments[act._id];
                    const commentText = commentInputs[act._id] || '';

                    return (
                      <div key={act._id} style={{ display: 'flex', flexDirection: 'column', borderBottom: '1px solid var(--border)', paddingBottom: '16px', marginBottom: '16px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <h4 style={styles.itemTitle}>{act.title}</h4>
                            <span style={styles.itemMeta}>
                              ⏰ {act.time}{act.location ? ` | 📍 ${act.location}` : ''}
                            </span>
                          </div>
                          <div style={styles.itemRight}>
                            <span style={styles.itemCost}>${(act.cost || 0).toFixed(2)}</span>
                            {isOwner && (
                              <button
                                onClick={() => handleDeleteActivity(act._id)}
                                style={styles.deleteActivityBtn}
                                title="Delete Activity"
                              >
                                🗑️
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Collaboration Actions Row */}
                        <div style={{ display: 'flex', gap: '16px', marginTop: '10px', alignItems: 'center' }}>
                          <button
                            onClick={() => toggleUpvoteMutation.mutate(act._id)}
                            style={{
                              background: isUpvotedByMe ? 'var(--accent-bg)' : 'none',
                              border: `1px solid ${isUpvotedByMe ? 'var(--accent)' : 'var(--border)'}`,
                              color: isUpvotedByMe ? 'var(--accent)' : 'var(--text)',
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
                            👍 {act.upvotes?.length || 0}
                          </button>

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
                              <p style={{ fontSize: '12px', color: 'var(--text)', margin: '0 0 10px 0', fontStyle: 'italic' }}>
                                No comments yet. Start the conversation!
                              </p>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '12px' }}>
                                {act.comments.map((comm) => {
                                  const canDeleteComm = isOwner || comm.userId?.toString() === currentUser?.id;
                                  return (
                                    <div key={comm._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px dashed var(--border)', paddingBottom: '8px' }}>
                                      <div style={{ flex: 1 }}>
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
                                      {canDeleteComm && (
                                        <button
                                          onClick={() => deleteCommentMutation.mutate({ activityId: act._id, commentId: comm._id })}
                                          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '11px', color: '#ef4444', padding: '2px' }}
                                          title="Delete Comment"
                                        >
                                          🗑️
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Add Comment Input Form */}
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (!commentText.trim()) return;
                                addCommentMutation.mutate({ activityId: act._id, text: commentText });
                                handleCommentInputChange(act._id, '');
                              }}
                              style={{ display: 'flex', gap: '8px', marginTop: '8px' }}
                            >
                              <input
                                type="text"
                                placeholder="Type a comment..."
                                value={commentText}
                                onChange={(e) => handleCommentInputChange(act._id, e.target.value)}
                                style={{
                                  flex: 1,
                                  height: '32px',
                                  padding: '0 12px',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border)',
                                  backgroundColor: 'var(--bg)',
                                  color: 'var(--text-h)',
                                  fontSize: '13px',
                                  boxSizing: 'border-box'
                                }}
                                required
                              />
                              <button
                                type="submit"
                                disabled={addCommentMutation.isPending}
                                style={{
                                  height: '32px',
                                  padding: '0 12px',
                                  borderRadius: '6px',
                                  border: 'none',
                                  backgroundColor: 'var(--accent)',
                                  color: '#fff',
                                  fontSize: '12px',
                                  fontWeight: '600',
                                  cursor: 'pointer'
                                }}
                              >
                                Post
                              </button>
                            </form>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Add Activity Form */}
              {isOwner && (
                <form onSubmit={handleAddActivity} style={styles.inlineForm}>
                  <h4 style={styles.formSectionTitle}>Add Activity</h4>
                  <div style={styles.formInputsRow}>
                    <input
                      type="text"
                      placeholder="Activity Title"
                      value={activityTitle}
                      onChange={(e) => setActivityTitle(e.target.value)}
                      required
                      style={styles.formInput}
                    />
                    <input
                      type="text"
                      placeholder="Time (e.g. 10:00 AM)"
                      value={activityTime}
                      onChange={(e) => setActivityTime(e.target.value)}
                      required
                      style={styles.formInput}
                    />
                    <input
                      type="number"
                      placeholder="Cost ($)"
                      value={activityCost}
                      onChange={(e) => setActivityCost(e.target.value)}
                      style={{ ...styles.formInput, maxWidth: '80px' }}
                    />
                    <input
                      type="text"
                      placeholder="Location (e.g. Taj Mahal)"
                      value={activityLocation}
                      onChange={(e) => setActivityLocation(e.target.value)}
                      style={styles.formInput}
                    />
                    <button type="submit" disabled={activityLoading} style={styles.formBtn}>
                      {activityLoading ? 'Adding...' : '+ Add'}
                    </button>
                  </div>
                </form>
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

                              {isOwner && (
                                <button
                                  onClick={() => {
                                    settleMemberMutation.mutate({ memberId, settled: !isSettled });
                                  }}
                                  style={{
                                    padding: '4px 8px',
                                    fontSize: '11px',
                                    fontWeight: '700',
                                    backgroundColor: isSettled ? '#ef4444' : '#10b981',
                                    color: '#fff',
                                    border: 'none',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                    transition: 'background-color 0.2s'
                                  }}
                                >
                                  {isSettled ? 'Mark Unpaid' : 'Mark Paid 🤝'}
                                </button>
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

            {/* Compute Category Totals for charts */}
            {(() => {
              const expenseCategories = ['Transport', 'Accommodation', 'Food', 'Activities', 'Permits', 'Other'];
              const categoryTotals = expenseCategories.reduce((acc, cat) => {
                acc[cat] = 0;
                return acc;
              }, {});

              (trip.expenses || []).forEach(exp => {
                const cat = exp.category || 'Other';
                if (categoryTotals[cat] !== undefined) {
                  categoryTotals[cat] += exp.amount || 0;
                } else {
                  categoryTotals['Other'] += exp.amount || 0;
                }
              });

              const totalExpensesLogged = Object.values(categoryTotals).reduce((sum, val) => sum + val, 0);

              return (
                <>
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
                </>
              );
            })()}

            {/* Expenses list */}
            <div style={styles.sectionCard}>
              <h3 style={styles.sectionTitle}>💵 Expenses Log</h3>
              {(!trip.expenses || trip.expenses.length === 0) ? (
                <p style={styles.emptyText}>No expenses logged yet.</p>
              ) : (
                <div style={styles.activitiesList}>
                  {trip.expenses.map((exp) => {
                    const isSettlement = exp.isSettlement === true;
                    const canDelete = isOwner || exp.paidBy?._id === currentUser?.id || exp.paidBy === currentUser?.id;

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
                            {!isSettlement && exp.receiptUrl && (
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
                        <div style={styles.itemRight}>
                          <span style={styles.itemCost}>{formatCurrency(exp.amount || 0)}</span>
                          {canDelete && (
                            <button
                              onClick={() => handleDeleteExpense(exp._id)}
                              style={styles.deleteActivityBtn}
                              title="Delete Expense"
                            >
                              🗑️
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Add Expense Form */}
              {isOwner && (
                <form onSubmit={handleAddExpense} style={styles.inlineForm}>
                  <h4 style={styles.formSectionTitle}>Log Expense</h4>
                  
                  {/* Inputs Row */}
                  <div style={{ ...styles.formInputsRow, marginBottom: '16px' }}>
                    <input
                      type="text"
                      placeholder="Expense Description"
                      value={expenseDesc}
                      onChange={(e) => setExpenseDesc(e.target.value)}
                      required
                      style={styles.formInput}
                    />
                    <input
                      type="number"
                      placeholder="Amount ($)"
                      value={expenseAmount}
                      onChange={(e) => setExpenseAmount(e.target.value)}
                      required
                      style={{ ...styles.formInput, maxWidth: '100px' }}
                    />
                    <select
                      value={expenseCategory}
                      onChange={(e) => setExpenseCategory(e.target.value)}
                      style={{ ...styles.formInput, minWidth: '130px', height: '40px' }}
                    >
                      <option value="Other">Category: Other</option>
                      <option value="Transport">Transport</option>
                      <option value="Accommodation">Accommodation</option>
                      <option value="Food">Food</option>
                      <option value="Activities">Activities</option>
                      <option value="Permits">Permits</option>
                    </select>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: '180px' }}>
                      <span style={{ fontSize: '12px', color: 'var(--text)', whiteSpace: 'nowrap' }}>Receipt:</span>
                      <input
                        type="file"
                        accept="image/*"
                        ref={fileInputRef}
                        onChange={(e) => setReceiptFile(e.target.files[0])}
                        style={{ fontSize: '12px', color: 'var(--text)' }}
                      />
                    </div>
                  </div>

                  <button 
                    type="submit" 
                    disabled={addExpenseMutation.isPending} 
                    style={{
                      padding: '10px 24px',
                      backgroundColor: 'var(--accent)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '6px',
                      fontWeight: '600',
                      fontSize: '14px',
                      cursor: 'pointer'
                    }}
                  >
                    {addExpenseMutation.isPending ? 'Logging...' : '+ Log Expense'}
                  </button>
                </form>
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
                  {trip.participants.length + 1} traveler(s) on this itinerary
                </p>
                
                <div style={styles.participantsList}>
                  {/* Creator details */}
                  <div style={styles.participantItem}>
                    <div style={styles.avatar}>👑</div>
                    <div>
                      <h4 style={styles.participantName}>
                        {trip.userId?.name || 'Owner (Creator)'}
                      </h4>
                      <p style={styles.participantEmail}>
                        {trip.userId?.email || `User ID: ${trip.userId}`}
                      </p>
                    </div>
                  </div>

                  {/* Other collaborators details */}
                  {trip.participants
                    .filter((p) => p._id && p._id.toString() !== trip.ownerId?.toString())
                    .map((p) => (
                      <div key={p._id} style={styles.participantItem}>
                        <div style={styles.avatar}>✈️</div>
                        <div>
                          <h4 style={styles.participantName}>{p.name}</h4>
                          <p style={styles.participantEmail}>{p.email}</p>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Right card: Group Packing Checklist */}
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

                {/* Checklist Form (Organizer Only) */}
                {isOwner && (
                  <form onSubmit={(e) => {
                    e.preventDefault();
                    if (!packingItemText.trim()) return;
                    addPackingMutation.mutate({ item: packingItemText, assignedTo: packingAssignee || undefined });
                  }} style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px', paddingBottom: '20px', borderBottom: '1px solid var(--border)' }}>
                    <h4 style={{ margin: '0 0 4px 0', fontSize: '13px', textTransform: 'uppercase', color: 'var(--text)', fontWeight: '600' }}>Add Checklist Item</h4>
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        placeholder="Item (e.g. Toiletries, Tent)"
                        value={packingItemText}
                        onChange={(e) => setPackingItemText(e.target.value)}
                        style={{ ...styles.formInput, flex: 2, minWidth: '150px' }}
                      />
                      <select
                        value={packingAssignee}
                        onChange={(e) => setPackingAssignee(e.target.value)}
                        style={{
                          padding: '10px 12px',
                          fontSize: '14px',
                          border: '1px solid var(--border)',
                          borderRadius: '6px',
                          background: 'var(--code-bg)',
                          color: 'var(--text-h)',
                          outline: 'none',
                          flex: 1,
                          minWidth: '120px',
                          cursor: 'pointer'
                        }}
                      >
                        <option value="">Unassigned</option>
                        {/* Populate with creator */}
                        <option value={trip.userId?._id || trip.userId}>👑 {trip.userId?.name || 'Owner'} (Owner)</option>
                        {/* Populate with other participants */}
                        {trip.participants.map(p => (
                          <option key={p._id} value={p._id}>✈️ {p.name}</option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={addPackingMutation.isPending}
                      style={{ ...styles.formBtn, alignSelf: 'flex-start' }}
                    >
                      {addPackingMutation.isPending ? 'Adding...' : '+ Add Item'}
                    </button>
                  </form>
                )}

                {/* Checklist items list */}
                {(!trip.packingList || trip.packingList.length === 0) ? (
                  <p style={{ color: 'var(--text)', fontSize: '14px', fontStyle: 'italic', margin: '10px 0 0 0' }}>No items in the packing list yet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {trip.packingList.map((item) => {
                      const itemAssignedToId = item.assignedTo?._id || item.assignedTo;
                      const isAssignedToMe = itemAssignedToId && itemAssignedToId.toString() === currentUser?.id;
                      const isUnassigned = !itemAssignedToId;
                      const canToggle = isOwner || isAssignedToMe || isUnassigned;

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
                              disabled={!canToggle || togglePackingMutation.isPending}
                              onChange={() => {
                                togglePackingMutation.mutate({ itemId: item._id, checked: !item.checked });
                              }}
                              style={{
                                width: '18px',
                                height: '18px',
                                cursor: canToggle ? 'pointer' : 'not-allowed',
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
                                backgroundColor: isAssignedToMe ? 'var(--accent-bg)' : 'rgba(107, 114, 128, 0.1)',
                                color: isAssignedToMe ? 'var(--accent)' : 'var(--text-h)',
                                fontWeight: '700',
                                border: isAssignedToMe ? '1px solid rgba(99, 102, 241, 0.2)' : '1px solid var(--border)'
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

                            {/* Delete Button (Organizer only) */}
                            {isOwner && (
                              <button
                                onClick={() => {
                                  if (window.confirm(`Delete "${item.item}"?`)) {
                                    deletePackingMutation.mutate(item._id);
                                  }
                                }}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: '#ef4444',
                                  cursor: 'pointer',
                                  fontSize: '16px',
                                  padding: '4px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  borderRadius: '4px',
                                  transition: 'background-color 0.2s'
                                }}
                                title="Delete Item"
                              >
                                🗑️
                              </button>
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
            {/* Add Diary Entry Form */}
            <div style={styles.sectionCard}>
              <h3 style={styles.sectionTitle}>📸 Share a Memory</h3>
              <form onSubmit={handleAddDiaryEntry} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <textarea
                  placeholder="Capture this moment in words... (e.g. 'Enjoying a magical dinner under the Jaisalmer stars')"
                  value={diaryText}
                  onChange={(e) => setDiaryText(e.target.value)}
                  required
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    fontSize: '14px',
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                    background: 'var(--code-bg)',
                    color: 'var(--text-h)',
                    outline: 'none',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit',
                    resize: 'vertical'
                  }}
                />

                <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '240px' }}>
                    <span style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-h)', whiteSpace: 'nowrap' }}>Photo Memory:</span>
                    <input
                      type="file"
                      accept="image/*"
                      ref={diaryFileInputRef}
                      onChange={(e) => setDiaryMediaFile(e.target.files[0])}
                      style={{ fontSize: '13px', color: 'var(--text)' }}
                    />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '240px' }}>
                    <span style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-h)', whiteSpace: 'nowrap' }}>Link to Activity:</span>
                    <select
                      value={diaryActivityId}
                      onChange={(e) => setDiaryActivityId(e.target.value)}
                      style={{
                        padding: '8px 12px',
                        fontSize: '13px',
                        border: '1px solid var(--border)',
                        borderRadius: '6px',
                        background: 'var(--code-bg)',
                        color: 'var(--text-h)',
                        outline: 'none',
                        flex: 1
                      }}
                    >
                      <option value="">-- No Linked Activity --</option>
                      {trip.activities && trip.activities.map((act) => (
                        <option key={act._id} value={act._id}>
                          {act.title} ({act.time})
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={addDiaryEntryMutation.isPending}
                    style={{
                      padding: '10px 24px',
                      backgroundColor: 'var(--accent)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '6px',
                      fontWeight: '600',
                      fontSize: '14px',
                      cursor: 'pointer'
                    }}
                  >
                    {addDiaryEntryMutation.isPending ? 'Uploading...' : 'Post Memory ✈️'}
                  </button>
                </div>
              </form>
            </div>

            {/* Diary entries list */}
            <div style={styles.sectionCard}>
              <h3 style={styles.sectionTitle}>📖 Experiential Memories Timeline</h3>
              {(!trip.diaryEntries || trip.diaryEntries.length === 0) ? (
                <p style={styles.emptyText}>No memories logged yet. Add photos and text to begin your diary!</p>
              ) : (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
                  gap: '24px',
                  marginTop: '12px'
                }}>
                  {trip.diaryEntries.map((entry) => {
                    const linkedAct = trip.activities?.find(a => a._id === entry.activityId);
                    const canDelete = isOwner || entry.userId === currentUser?.id;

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
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <div>
                              <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-h)' }}>
                                {entry.userName}
                              </span>
                              <span style={{ fontSize: '11px', color: 'var(--text)', marginLeft: '8px' }}>
                                {new Date(entry.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                            {canDelete && (
                              <button
                                onClick={() => handleDeleteDiaryEntry(entry._id)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  cursor: 'pointer',
                                  fontSize: '14px',
                                  padding: 0
                                }}
                                title="Delete Memory"
                              >
                                🗑️
                              </button>
                            )}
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

      {activeTab === 'chat' && (
        <div style={styles.tabContent}>
          <div style={styles.sectionCard}>
            <h3 style={styles.sectionTitle}>💬 Group Chat Discussions</h3>
            <p style={{ fontSize: '13px', color: 'var(--text)', marginBottom: '20px' }}>
              Coordinate itineraries, logistics, and settlement verifications in real-time with other travelers.
            </p>

            {/* Chat Message Box */}
            <div style={{
              border: '1px solid var(--border)',
              borderRadius: '12px',
              background: 'var(--code-bg)',
              display: 'flex',
              flexDirection: 'column',
              height: '500px',
              overflow: 'hidden'
            }}>
              {/* Messages Timeline */}
              <div style={{
                flex: 1,
                padding: '20px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}>
                {chatMessages.length === 0 ? (
                  <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    height: '100%',
                    color: 'var(--text)',
                    fontSize: '14px',
                    fontStyle: 'italic'
                  }}>
                    💬 No messages in this group chat yet. Say hello to get started!
                  </div>
                ) : (
                  chatMessages.map((msg, idx) => {
                    const isMe = msg.userId === currentUser?.id;
                    const isSystemNotification = msg.text.includes('[Payment') || msg.text.includes('💸 [Payment');

                    if (isSystemNotification) {
                      return (
                        <div
                          key={msg._id || idx}
                          style={{
                            alignSelf: 'center',
                            backgroundColor: 'rgba(16, 185, 129, 0.08)',
                            border: '1px solid rgba(16, 185, 129, 0.2)',
                            color: '#10b981',
                            borderRadius: '20px',
                            padding: '8px 16px',
                            fontSize: '12px',
                            fontWeight: '600',
                            maxWidth: '85%',
                            textAlign: 'center',
                            margin: '8px 0',
                            boxShadow: '0 2px 8px rgba(16, 185, 129, 0.05)'
                          }}
                        >
                          📢 <strong style={{ color: '#059669' }}>{msg.userName}</strong>: {msg.text.replace(/💸\s*\[Payment Verification\]\s*/, '')}
                        </div>
                      );
                    }

                    return (
                      <div
                        key={msg._id || idx}
                        style={{
                          alignSelf: isMe ? 'flex-end' : 'flex-start',
                          maxWidth: '70%',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: isMe ? 'flex-end' : 'flex-start'
                        }}
                      >
                        {/* Sender name */}
                        {!isMe && (
                          <span style={{
                            fontSize: '11px',
                            fontWeight: '700',
                            color: 'var(--text-h)',
                            marginBottom: '3px',
                            marginLeft: '4px'
                          }}>
                            {msg.userName}
                          </span>
                        )}
                        {/* Message Bubble */}
                        <div style={{
                          padding: '10px 16px',
                          borderRadius: isMe ? '16px 16px 2px 16px' : '16px 16px 16px 2px',
                          background: isMe 
                            ? 'linear-gradient(135deg, #6366f1, #4f46e5)' 
                            : 'var(--border)',
                          color: isMe ? '#ffffff' : 'var(--text-h)',
                          fontSize: '14px',
                          lineHeight: '1.4',
                          boxShadow: '0 2px 5px rgba(0, 0, 0, 0.05)',
                          wordBreak: 'break-word'
                        }}>
                          {msg.text}
                        </div>
                        {/* Message Time */}
                        <span style={{
                          fontSize: '9px',
                          color: 'var(--text)',
                          marginTop: '3px',
                          marginRight: isMe ? '4px' : '0',
                          marginLeft: isMe ? '0' : '4px'
                        }}>
                          {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Form Input Box */}
              <form onSubmit={handleSendMessage} style={{
                display: 'flex',
                borderTop: '1px solid var(--border)',
                background: 'var(--background)',
                padding: '12px'
              }}>
                <input
                  type="text"
                  placeholder="Type a message..."
                  value={newMessageText}
                  onChange={(e) => setNewMessageText(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '10px 16px',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    backgroundColor: 'var(--code-bg)',
                    color: 'var(--text-h)',
                    fontSize: '14px',
                    outline: 'none'
                  }}
                />
                <button
                  type="submit"
                  style={{
                    marginLeft: '10px',
                    padding: '10px 20px',
                    backgroundColor: 'var(--accent)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '600',
                    fontSize: '14px',
                    cursor: 'pointer',
                    transition: 'background-color 0.2s'
                  }}
                >
                  Send ➔
                </button>
              </form>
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
  backLink: {
    textDecoration: 'none',
    fontSize: '14px',
    color: 'var(--accent)',
    fontWeight: '600',
    display: 'block',
    marginBottom: '8px',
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
  tripIdBox: {
    padding: '16px',
    background: 'var(--code-bg)',
    border: '1px solid var(--border)',
    borderRadius: '10px',
  },
  tripIdLabel: {
    display: 'block',
    fontSize: '12px',
    color: 'var(--text)',
    fontWeight: '600',
    marginBottom: '4px',
  },
  tripIdCode: {
    fontSize: '14px',
    fontWeight: 'bold',
    color: 'var(--text-h)',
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
    marginBottom: '28px',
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
  inlineForm: {
    borderTop: '1px solid var(--border)',
    paddingTop: '20px',
    marginTop: '10px',
  },
  formSectionTitle: {
    margin: '0 0 12px 0',
    fontSize: '14px',
    fontWeight: '600',
    color: 'var(--text-h)',
    textTransform: 'uppercase',
  },
  formInputsRow: {
    display: 'flex',
    gap: '10px',
    flexWrap: 'wrap',
  },
  formInput: {
    flex: 1,
    minWidth: '120px',
    padding: '10px 14px',
    fontSize: '14px',
    border: '1px solid var(--border)',
    borderRadius: '6px',
    background: 'var(--code-bg)',
    color: 'var(--text-h)',
    outline: 'none',
  },
  formBtn: {
    padding: '10px 16px',
    backgroundColor: 'var(--accent)',
    color: '#fff',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
    fontWeight: '600',
    fontSize: '14px',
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
  modeOrganizer: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#10b981',
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    border: '1px solid rgba(16, 185, 129, 0.2)',
    padding: '6px 12px',
    borderRadius: '6px',
    display: 'inline-block',
    margin: '8px 0 16px 0',
  },
  modeReadOnly: {
    fontSize: '14px',
    fontWeight: '700',
    color: 'var(--text)',
    backgroundColor: 'var(--code-bg)',
    border: '1px solid var(--border)',
    padding: '6px 12px',
    borderRadius: '6px',
    display: 'inline-block',
    margin: '8px 0 16px 0',
  },
  headerRight: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    alignItems: 'flex-end',
  },
  ownerActions: {
    display: 'flex',
    gap: '10px',
  },
  editButton: {
    textDecoration: 'none',
    padding: '10px 16px',
    fontSize: '13px',
    fontWeight: '600',
    color: 'var(--text-h)',
    backgroundColor: 'var(--code-bg)',
    border: '1px solid var(--border)',
    borderRadius: '6px',
    display: 'inline-block',
    textAlign: 'center',
    cursor: 'pointer',
  },
  deleteButton: {
    padding: '10px 16px',
    fontSize: '13px',
    fontWeight: '600',
    color: '#ef4444',
    backgroundColor: 'transparent',
    border: '1px solid rgba(239, 68, 68, 0.2)',
    borderRadius: '6px',
    cursor: 'pointer',
  },
  actionControls: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
    alignItems: 'stretch',
    width: '100%',
    marginTop: '12px',
  },
  pdfButton: {
    padding: '10px 16px',
    fontSize: '13px',
    fontWeight: '600',
    color: '#fff',
    backgroundColor: 'var(--accent)',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    transition: 'background-color 0.2s',
  },
  shareButton: {
    padding: '10px 16px',
    fontSize: '13px',
    fontWeight: '600',
    color: 'var(--text-h)',
    backgroundColor: 'var(--code-bg)',
    border: '1px solid var(--border)',
    borderRadius: '6px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    transition: 'background-color 0.2s, color 0.2s',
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
  itemRight: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  deleteActivityBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    fontSize: '14px',
    padding: '4px',
    borderRadius: '4px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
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
