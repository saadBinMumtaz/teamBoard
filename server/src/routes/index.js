
import { Router } from 'express';

import authRoutes from './auth.routes.js';
import sessionRoutes from './sessions.routes.js';
import settingsRoutes from './settings.routes.js';

const router = Router();

// Authentication routes
router.use('/auth', authRoutes);

// Session routes
router.use('/sessions', sessionRoutes);

// Settings routes
router.use('/settings', settingsRoutes);

export default router;
