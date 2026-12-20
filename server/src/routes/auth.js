import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { audit } from '../utils/audit.js';
import { sendEmail } from '../utils/email.js';

const router = Router();

// counts wrong passwords for each email: { email: { count, blockedUntil } }
const failedLogins = {};

// register: students only
router.post('/register', async (req, res) => {
  try {
    const { name, email, regNo, password } = req.body;

    if (!name || !email || !regNo || !password) {
      return res.status(400).json({ message: 'Please fill all fields' });
    }

    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) {
      return res.status(400).json({ message: 'This email is already registered' });
    }

    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, regNo, password: hashed, role: 'student' });

    res.status(201).json({ message: 'Registered', userId: user._id });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// login: returns a token that is valid for 8 hours
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Please enter email and password' });
    }

    const key = email.toLowerCase();
    let record = failedLogins[key];

    // the 10 minute block is over, start again
    if (record && record.blockedUntil && record.blockedUntil <= Date.now()) {
      delete failedLogins[key];
      record = undefined;
    }

    if (record && record.blockedUntil > Date.now()) {
      return res.status(429).json({ message: 'Too many wrong tries. Try again after 10 minutes' });
    }

    const user = await User.findOne({ email: key });
    const passwordOk = user ? await bcrypt.compare(password, user.password) : false;

    if (!passwordOk) {
      const count = (record ? record.count : 0) + 1;
      failedLogins[key] = {
        count,
        blockedUntil: count >= 5 ? Date.now() + 10 * 60 * 1000 : 0,
      };
      return res.status(401).json({ message: 'Wrong email or password' });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'This account is deactivated' });
    }

    delete failedLogins[key];

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '8h' });
    await audit(user._id, 'login', user.email);

    res.json({
      token,
      user: { _id: user._id, name: user.name, email: user.email, regNo: user.regNo, role: user.role },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get('/me', protect, (req, res) => {
  res.json(req.user);
});

// send a 1-hour password reset link by email
router.post('/forgot', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: 'Please enter your email' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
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
    res.status(500).json({ message: error.message });
  }
});

// reset password with a valid token
router.post('/reset', async (req, res) => {
  try {
    const { token, password } = req.body;
    if (!token || !password) {
      return res.status(400).json({ message: 'Token and new password are required' });
    }

    const user = await User.findOne({
      resetToken: token,
      resetExpires: { $gt: new Date() },
    });

    if (!user) {
      return res.status(400).json({ message: 'Reset link is invalid or has expired' });
    }

    user.password = await bcrypt.hash(password, 10);
    user.resetToken = undefined;
    user.resetExpires = undefined;
    await user.save();

    await audit(user._id, 'reset password', user.email);
    res.json({ message: 'Password updated. You can now log in' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;