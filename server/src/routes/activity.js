import { Router } from 'express';
import Activity from '../models/Activity.js';
import { protect } from '../middleware/auth.js';
import { canAccessGroup } from '../utils/groupAccess.js';

const router = Router();
router.use(protect);

router.get('/', async (req, res) => {
  try {
    const group = req.query.group;
    if (!group) return res.status(400).json({ message: 'Group is required' });
    if (!(await canAccessGroup(req.user, group))) return res.status(403).json({ message: 'Cannot access this group' });
    const activity = await Activity.find({ group }).populate('user', 'name').sort({ createdAt: -1 }).limit(50);
    return res.json(activity);
  } catch (error) {
    return res.status(error.name === 'CastError' ? 400 : 500).json({ message: 'Could not load activity' });
  }
});

export default router;