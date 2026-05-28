// ─── Environment ─────────────────────────────────────────────────────────────
// dotenv MUST be loaded before any module that reads process.env
import dotenv from 'dotenv';
dotenv.config();

// ─── Core Imports ────────────────────────────────────────────────────────────
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import connectDB from './config/db.js';
import errorHandler from './middleware/errorHandler.js';
import { Server } from 'socket.io';
import ChatMessage from './models/ChatMessage.js';

// ─── Database ─────────────────────────────────────────────────────────────────
connectDB();

// ─── Express App ──────────────────────────────────────────────────────────────
const app = express();

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: {
    directives: {
      "default-src": ["'self'"],
      "script-src": ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
      "style-src": ["'self'", "'unsafe-inline'", "https://cdnjs.cloudflare.com"],
      "font-src": ["'self'", "data:"],
      "img-src": [
        "'self'", 
        "data:", 
        "blob:", 
        "https://*.basemaps.cartocdn.com", 
        "https://cdnjs.cloudflare.com",
        "https://*.openstreetmap.org"
      ],
      "connect-src": ["'self'", "ws:", "wss:", "http://localhost:*"],
    }
  }
}));

const corsOptions = {
  origin: process.env.CLIENT_URL || 'http://localhost:5174',
  credentials: true,
  optionsSuccessStatus: 200,
};
app.use(cors(corsOptions));

// ─── Body Parsers ────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10kb' }));         // limit payload size for security
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// ─── Static Files — Uploaded Images ─────────────────────────────────────────
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

app.use('/uploads', express.static(uploadDir));

// ─── API Routes ──────────────────────────────────────────────────────────────
import authRoutes from './routes/authRoutes.js';
import tripRoutes from './routes/tripRoutes.js';
// import activityRoutes from './routes/activities.js';

app.use('/api/auth', authRoutes);
app.use('/api/trips', tripRoutes);
// app.use('/api/activities', activityRoutes);

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString(),
    uptime: `${Math.floor(process.uptime())}s`,
  });
});

// ─── Serve client assets in production ─────────────────────────────────────────
if (process.env.NODE_ENV === 'production') {
  const clientDistPath = path.join(__dirname, '../client/dist');
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.originalUrl.startsWith('/api') || req.originalUrl.startsWith('/uploads')) {
      return next();
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

// ─── 404 Handler ─────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

// ─── Centralized Error Handler ───────────────────────────────────────────────
app.use(errorHandler);

// ─── Start Server ────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5001;

const server = app.listen(PORT, () => {
  console.log(`🚀 Server running in [${process.env.NODE_ENV || 'development'}] mode on port ${PORT}`);
});

// ─── Socket.io Setup ─────────────────────────────────────────────────────────
const io = new Server(server, {
  cors: {
    origin: [
      process.env.CLIENT_URL || 'http://localhost:5174',
      'http://localhost:5173',
      'http://localhost:5175'
    ],
    credentials: true,
    methods: ['GET', 'POST']
  }
});

io.on('connection', (socket) => {
  console.log(`🔌 Client connected: ${socket.id}`);

  socket.on('join_trip', (tripId) => {
    socket.join(`trip_${tripId}`);
    console.log(`👤 Client ${socket.id} joined room trip_${tripId}`);
  });

  socket.on('leave_trip', (tripId) => {
    socket.leave(`trip_${tripId}`);
    console.log(`👤 Client ${socket.id} left room trip_${tripId}`);
  });

  socket.on('send_message', async ({ tripId, userId, userName, text }) => {
    try {
      if (!tripId || !userId || !userName || !text || !text.trim()) {
        return;
      }
      const message = await ChatMessage.create({
        tripId,
        userId,
        userName,
        text: text.trim()
      });
      // Broadcast back to everyone in the room
      io.to(`trip_${tripId}`).emit('receive_message', message);
    } catch (err) {
      console.error('Error saving or broadcasting socket chat message:', err);
    }
  });

  socket.on('disconnect', () => {
    console.log(`🔌 Client disconnected: ${socket.id}`);
  });
});

// ─── Graceful Shutdown ───────────────────────────────────────────────────────
process.on('unhandledRejection', (err) => {
  console.error(`💥 Unhandled Rejection: ${err.message}`);
  server.close(() => process.exit(1));
});

process.on('SIGTERM', () => {
  console.info('SIGTERM received. Shutting down gracefully...');
  server.close(() => process.exit(0));
});

// Restarting to pick up new upgrade secret token...
