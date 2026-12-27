import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { allowRoles } from '../middleware/roles.js';
import { audit } from '../utils/audit.js';

const router = Router();
const staffRoles = ['supervisor', 'coordinator', 'admin'];
const allRoles = ['student', 'supervisor', 'coordinator', 'admin'];

// list users with optional role filter (admin and coordinator)
router.get('/', protect, allowRoles('admin', 'coordinator'), async (req, res) => {
  try {
    const filter = {};
    if (req.query.role && allRoles.includes(req.query.role)) {
      filter.role = req.query.role;
    }

    const users = await User.find(filter)
      .select('-password -resetToken -resetExpires')
      .sort({ createdAt: -1 });
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// create supervisor, coordinator or admin account (admin only)
router.post('/', protect, allowRoles('admin'), async (req, res) => {
  try {
    const { name, email, password, role, area } = req.body;

    if (!name || !email || !password || !role) {
      return res.status(400).json({ message: 'Name, email, password and role are required' });
    }
    if (!staffRoles.includes(role)) {
      return res.status(400).json({ message: 'Role must be supervisor, coordinator or admin' });
    }

    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) {
      return res.status(400).json({ message: 'This email is already registered' });
    }

    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password: hashed,
      role,
      area: area ? area.trim() : '',
    });

    await audit(req.user._id, 'create user', `${user.email} (${user.role})`);

    const safeUser = user.toObject();
    delete safeUser.password;
    res.status(201).json(safeUser);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// change role, area or active status (admin only)
router.put('/:id', protect, allowRoles('admin'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const body = req.body ?? {};
    if (
      String(user._id) === String(req.user._id) &&
      (body.isActive === false || (body.role !== undefined && body.role !== 'admin'))
    ) {
      return res
        .status(400)
        .json({ message: 'You cannot deactivate or demote your own admin account' });
    }

    if (body.role !== undefined) {
      if (!allRoles.includes(body.role)) {
        return res.status(400).json({ message: 'Invalid role' });
      }
      user.role = body.role;
    }

    if (body.area !== undefined) {
      user.area = body.area;
    }

    if (body.isActive !== undefined) {
      user.isActive = Boolean(body.isActive);
    }

    await user.save();
    await audit(
      req.user._id,
      'update user',
      `${user.email} (role: ${user.role}, active: ${user.isActive})`
    );

    const safeUser = user.toObject();
    delete safeUser.password;
    delete safeUser.resetToken;
    delete safeUser.resetExpires;
    res.json(safeUser);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
