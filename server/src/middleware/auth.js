import jwt from 'jsonwebtoken';
import User from '../models/User.js';

// Checks the token and puts the user in req.user
export async function protect(req, res, next) {
  try {
    const header = req.headers.authorization;

    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Please log in' });
    }

    const token = header.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id).select('-password -resetToken -resetExpires');
    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'Please log in again' });
    }

    req.user = user;
    next();
  } catch (error) {
    res.status(401).json({ message: 'Please log in again' });
  }
}