import { Router } from 'express';
import AuditLog from '../models/AuditLog.js';
import { protect } from '../middleware/auth.js';
import { allowRoles } from '../middleware/roles.js';

const router = Router();

// read-only audit log with optional filters (admin only)
router.get('/', protect, allowRoles('admin'), async (req, res) => {
  try {
    const { user, action, from, to } = req.query;
    const filter = {};

    if (user) {
      filter.user = user;
    }

    if (action) {
      filter.action = { $regex: action.trim(), $options: 'i' };
    }

    if (from || to) {
      filter.createdAt = {};
      if (from) {
        filter.createdAt.$gte = new Date(from);
      }
      if (to) {
        const end = new Date(to);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }

    const logs = await AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .populate('user', 'name email role');
    res.json(logs);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
