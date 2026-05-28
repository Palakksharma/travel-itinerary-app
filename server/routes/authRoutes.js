// ─── Auth Routes ─────────────────────────────────────────────────────────────
import { Router } from 'express';
import { register, login, logout, upgradeToOperator } from '../controllers/authController.js';
import { validate, registerSchema, loginSchema, upgradeSchema } from '../middleware/validators.js';
import protect from '../middleware/auth.js';

const router = Router();

// POST /api/auth/register
router.post('/register', validate(registerSchema), register);

// POST /api/auth/login
router.post('/login', validate(loginSchema), login);

// POST /api/auth/logout
router.post('/logout', logout);

// PUT /api/auth/upgrade
router.put('/upgrade', protect, validate(upgradeSchema), upgradeToOperator);

export default router;
