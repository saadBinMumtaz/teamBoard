import { Router } from 'express';
import mongoose from 'mongoose';
import AuditLog from '../models/AuditLog.js';
import { protect } from '../middleware/auth.js';
import { allowRoles } from '../middleware/roles.js';

const router = Router();

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// read-only audit log with optional filters (admin only)
router.get('/', protect, allowRoles('admin'), async (req, res) => {
  try {
    const { user, action, from, to } = req.query;
    const filter = {};

    if (typeof user === 'string' && user.trim()) {
      if (!mongoose.isValidObjectId(user.trim())) {
        return res.status(400).json({ message: 'Invalid user filter' });
      }
      filter.user = user.trim();
    }

    if (typeof action === 'string' && action.trim()) {
      filter.action = { $regex: escapeRegex(action.trim()), $options: 'i' };
    }

    if (from || to) {
      filter.createdAt = {};
      if (typeof from === 'string' && from.trim()) {
        const start = new Date(from);
        if (Number.isNaN(start.getTime())) {
          return res.status(400).json({ message: 'Invalid from date' });
        }
        filter.createdAt.$gte = start;
      }
      if (typeof to === 'string' && to.trim()) {
        const end = new Date(to);
        if (Number.isNaN(end.getTime())) {
          return res.status(400).json({ message: 'Invalid to date' });
        }
        end.setUTCHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
      if (Object.keys(filter.createdAt).length === 0) {
        delete filter.createdAt;
      }
    }

    const logs = await AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .populate('user', 'name email role');
    res.json(logs);
  } catch (error) {
    res.status(500).json({ message: 'Could not load audit log' });
  }
});

export default router;
