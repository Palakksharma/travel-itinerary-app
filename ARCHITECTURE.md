# Travel Itinerary Application Architecture

This document describes the high-level architecture, directory layout, and data models for the production-grade Travel Itinerary application.

---

## 1. System & Scaffolding Overview

The application is structured as a **MERN Monorepo** containing two decoupled components: `/client` (Frontend) and `/server` (Backend). This division guarantees separation of concerns, independent deployment options, and clean interfaces.

```mermaid
graph TD
    Client[Client: React + Vite] -->|API Requests - Axios| API[Server Gateway: Express]
    API -->|Validation & Business Logic| Controllers[Controllers]
    Controllers -->|Data Access - Mongoose| Models[Mongoose Models]
    Models -->|Queries| MongoDB[(MongoDB Database)]
```

### Directory Structure

```text
travel-itinerary-app/
├── client/                     # Frontend App (Vite + React)
│   ├── src/
│   │   ├── components/         # Reusable UI & Layout Components
│   │   ├── context/            # React Context Providers for global state (e.g. auth)
│   │   ├── hooks/              # Custom React Hooks (e.g., useQuery hooks, custom state)
│   │   ├── pages/              # Routed Views (e.g., Dashboard, Login, TripDetails)
│   │   ├── services/           # API clients, axios configurations, endpoints
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
│
├── server/                     # Backend App (Node.js + Express)
│   ├── config/                 # Configurations (DB connection, environments)
│   ├── controllers/            # Request handlers (processes requests, calls services)
│   ├── middleware/             # Express middlewares (Auth, Error handling, Security)
│   ├── models/                 # Mongoose Schema Definitions
│   ├── routes/                 # API endpoint routers
│   ├── utils/                  # Utility functions and helper classes
│   ├── server.js               # Entry point
│   └── package.json
│
├── ARCHITECTURE.md             # Technical design & documentation
└── .gitignore                  # Monorepo git exclusions
```

---

## 2. Mongoose Schema Definitions

Below are the production-grade schema structures for the three core entities: **User**, **Trip**, and **Activity**. These models utilize Mongoose validators, indices for performant querying, and database-level integrity constraints.

### 2.1 User Schema

Represents application users who can create and manage their own trips.

```javascript
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters long'],
      maxlength: [50, 'Name cannot exceed 50 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
        'Please provide a valid email address'
      ]
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required']
    }
  },
  {
    timestamps: true // Automatically manages createdAt and updatedAt fields
  }
);

// Email index for ultra-fast auth queries
userSchema.index({ email: 1 });

export default mongoose.model('User', userSchema);
```

### 2.2 Trip Schema

Represents a scheduled trip created by a User.

```javascript
import mongoose from 'mongoose';

const tripSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Trip title is required'],
      trim: true,
      maxlength: [100, 'Title cannot exceed 100 characters']
    },
    destination: {
      type: String,
      required: [true, 'Destination is required'],
      trim: true
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required']
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
      validate: {
        validator: function (value) {
          return value >= this.startDate;
        },
        message: 'End date must be greater than or equal to start date'
      }
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner ID (reference to User) is required']
    }
  },
  {
    timestamps: true
  }
);

// Indexes for fast lookup of a user's trips and date ranges
tripSchema.index({ ownerId: 1 });
tripSchema.index({ startDate: 1, endDate: 1 });

export default mongoose.model('Trip', tripSchema);
```

### 2.3 Activity Schema

Represents an event or plan within a specific Trip.

```javascript
import mongoose from 'mongoose';

const activitySchema = new mongoose.Schema(
  {
    tripId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      required: [true, 'Trip ID is required'],
      index: true // Index for quick retrieval of all activities within a trip
    },
    description: {
      type: String,
      required: [true, 'Activity description is required'],
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters']
    },
    startTime: {
      type: Date,
      required: [true, 'Start time is required']
    },
    location: {
      type: String,
      trim: true,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

// Composite index to sort activities by start time within a trip
activitySchema.index({ tripId: 1, startTime: 1 });

export default mongoose.model('Activity', activitySchema);
```

---

## 3. Production Security & Quality Safeguards

To build a production-grade infrastructure, the following best-practices are designed into the base scaffold:

1. **Security Headers**: Integrating `helmet` on the backend to prevent cross-site scripting (XSS), clickjacking, and mime-type sniffing.
2. **Environment Confidentiality**: Rigid handling of secret variables using `dotenv` and keeping files like `.env` Git-ignored, with a descriptive `.env.example` in place.
3. **Data Integrity**: Schema validations to prevent garbage data insertion. Custom validation (e.g., date chronological checker) built directly into Mongoose.
4. **State Management & Query Caching**:
   - Client uses **Zustand** for lightweight local state (like Auth user state).
   - Client uses **TanStack Query (React Query)** for caching server states, auto-refetching, and pagination handling.
5. **Modern ES Modules**: Using modern ES Module import/export semantics consistently across both Client and Server to avoid standard CommonJS/ESM impedance mismatches.
