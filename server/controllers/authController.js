// ─── Auth Controller ─────────────────────────────────────────────────────────
// Handles user registration and login.
// Uses bcrypt for password hashing and jsonwebtoken for signing JWTs.

import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

// ─── Helper: Sign JWT ─────────────────────────────────────────────────────────
const signToken = (userId) =>
  jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

// ─── Helper: Create & Send Token Response ────────────────────────────────────
const sendTokenResponse = (user, statusCode, res) => {
  const token = signToken(user._id);

  // Strip sensitive fields before sending user object
  const userPayload = {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };

  const cookieOptions = {
    expires: new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days expiration
    ),
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
  };

  res.status(statusCode)
    .cookie('token', token, cookieOptions)
    .json({
      success: true,
      user: userPayload,
    });
};

// ─── @route   POST /api/auth/register ────────────────────────────────────────
// @desc    Register a new user
// @access  Public
export const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    // 1. Basic field validation
    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, email, and password.',
      });
    }

    // 2. Password length guard
    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long.',
      });
    }

    // 3. Check for existing user
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.',
      });
    }

    // 4. Hash password (cost factor 12 is a good production default)
    const passwordHash = await bcrypt.hash(password, 12);

    // 5. Create user — stores 'passwordHash' to match the User schema
    // and strictly defaults the role to 'participant' for security.
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: 'participant',
    });

    // 6. Respond with JWT
    sendTokenResponse(user, 201, res);
  } catch (err) {
    next(err); // Delegate to centralized error handler in server.js
  }
};

// ─── @route   POST /api/auth/login ───────────────────────────────────────────
// @desc    Authenticate an existing user and return a JWT
// @access  Public
export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // 1. Basic field validation
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password.',
      });
    }

    // 2. Find user — select passwordHash explicitly (not returned by default)
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    if (!user) {
      // Generic message to prevent user enumeration attacks
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    // 3. Verify password against stored hash
    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    // 4. Respond with JWT
    sendTokenResponse(user, 200, res);
  } catch (err) {
    next(err);
  }
};

// ─── @route   POST /api/auth/logout ──────────────────────────────────────────
// @desc    Clear token cookie (log out)
// @access  Private
export const logout = async (req, res, next) => {
  try {
    res.cookie('token', 'none', {
      expires: new Date(Date.now() + 10 * 1000), // expires in 10 seconds
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    });
    
    res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (err) {
    next(err);
  }
};

// ─── @route   PUT /api/auth/upgrade ──────────────────────────────────────────
// @desc    Upgrade user account to operator
// @access  Private (Requires token)
export const upgradeToOperator = async (req, res, next) => {
  try {
    const { secretToken } = req.body;

    if (!secretToken || secretToken !== process.env.OPERATOR_UPGRADE_SECRET) {
      return res.status(403).json({
        success: false,
        message: 'Invalid or missing secret upgrade token.',
      });
    }

    req.user.role = 'operator';
    await req.user.save();

    const userPayload = {
      _id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      createdAt: req.user.createdAt,
    };

    res.status(200).json({
      success: true,
      message: 'Successfully upgraded account to operator!',
      user: userPayload,
    });
  } catch (err) {
    next(err);
  }
};
