import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { audit } from '../utils/audit.js';
import { sendEmail } from '../utils/email.js';

const router = Router();

// tracks failed login attempts by email: Map<email, { count, blockedUntil }>
const failedLogins = new Map();

function pruneFailedLogins() {
  const now = Date.now();
  for (const [key, val] of failedLogins.entries()) {
    if (val.blockedUntil && val.blockedUntil <= now) {
      failedLogins.delete(key);
    }
  }
  if (failedLogins.size > 5000) {
    failedLogins.clear();
  }
}

// register: students only
router.post('/register', async (req, res) => {
  try {
    const { name, email, regNo, password } = req.body ?? {};

    if (
      typeof name !== 'string' || !name.trim() ||
      typeof email !== 'string' || !email.trim() ||
      typeof regNo !== 'string' || !regNo.trim() ||
      typeof password !== 'string' || !password
    ) {
      return res.status(400).json({ message: 'Please fill all fields' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const exists = await User.findOne({ email: cleanEmail });
    if (exists) {
      return res.status(400).json({ message: 'This email is already registered' });
    }

    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: cleanEmail,
      regNo: regNo.trim(),
      password: hashed,
      role: 'student',
    });

    res.status(201).json({ message: 'Registered', userId: user._id });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'This email is already registered' });
    }
    res.status(500).json({ message: 'Registration failed' });
  }
});

// login: returns a token that is valid for 8 hours
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body ?? {};

    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      return res.status(400).json({ message: 'Please enter email and password' });
    }

    pruneFailedLogins();
    const key = email.trim().toLowerCase();
    let record = failedLogins.get(key);

    if (record && record.blockedUntil && record.blockedUntil <= Date.now()) {
      failedLogins.delete(key);
      record = undefined;
    }

    if (record && record.blockedUntil > Date.now()) {
      return res.status(429).json({ message: 'Too many wrong tries. Try again after 10 minutes' });
    }

    const user = await User.findOne({ email: key });
    const passwordOk = user ? await bcrypt.compare(password, user.password) : false;

    if (!passwordOk) {
      const count = (record ? record.count : 0) + 1;
      failedLogins.set(key, {
        count,
        blockedUntil: count >= 5 ? Date.now() + 10 * 60 * 1000 : 0,
      });
      return res.status(401).json({ message: 'Wrong email or password' });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'This account is deactivated' });
    }

    failedLogins.delete(key);

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '8h' });
    await audit(user._id, 'login', user.email);

    res.json({
      token,
      user: { _id: user._id, name: user.name, email: user.email, regNo: user.regNo, role: user.role },
    });
  } catch (error) {
    res.status(500).json({ message: 'Unable to log in' });
  }
});

router.get('/me', protect, (req, res) => {
  res.json(req.user);
});

// send a 1-hour password reset link by email
router.post('/forgot', async (req, res) => {
  try {
    const { email } = req.body ?? {};
    if (typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ message: 'Please enter your email' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (user && user.isActive) {
      const token = crypto.randomBytes(32).toString('hex');
      user.resetToken = token;
      user.resetExpires = new Date(Date.now() + 60 * 60 * 1000);
      await user.save();

      const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
      const resetLink = `${clientUrl}/reset/${token}`;
      await sendEmail(
        user.email,
        'TeamBoard Password Reset',
        `Use this link to reset your password (valid for 1 hour):\n\n${resetLink}`
      );
    }

    res.json({ message: 'If that email is registered, a password reset link has been sent' });
  } catch (error) {
    res.status(500).json({ message: 'Could not process reset request' });
  }
});

// reset password with a valid token
router.post('/reset', async (req, res) => {
  try {
    const { token, password } = req.body ?? {};
    if (typeof token !== 'string' || !token.trim() || typeof password !== 'string' || !password) {
      return res.status(400).json({ message: 'Token and new password are required' });
    }

    const user = await User.findOne({
      resetToken: token.trim(),
      resetExpires: { $gt: new Date() },
    });

    if (!user || !user.isActive) {
      return res.status(400).json({ message: 'Reset link is invalid or has expired' });
    }

    user.password = await bcrypt.hash(password, 10);
    user.resetToken = undefined;
    user.resetExpires = undefined;
    await user.save();

    failedLogins.delete(user.email);
    await audit(user._id, 'reset password', user.email);
    res.json({ message: 'Password updated. You can now log in' });
  } catch (error) {
    res.status(500).json({ message: 'Could not reset password' });
  }
});

export default router;
