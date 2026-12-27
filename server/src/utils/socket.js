import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { canAccessGroup } from './groupAccess.js';

let io = null;

// Attach Socket.io to the HTTP server with JWT auth and group rooms
export function setupSocket(server) {
  io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_URL || '*',
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const raw =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');

      if (!raw) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(raw, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      if (!user || !user.isActive) {
        return next(new Error('Invalid or inactive user'));
      }

      socket.user = user;
      return next();
    } catch {
      return next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.user._id}`);

    socket.on('joinGroup', async (groupId) => {
      try {
        if (!groupId) return;
        const allowed = await canAccessGroup(socket.user, groupId);
        if (allowed) {
          socket.join(`group:${groupId}`);
        }
      } catch {
        // ignore invalid group ids
      }
    });
  });

  return io;
}

export function emitToGroup(groupId, event, data) {
  if (!io || !groupId) return;
  io.to(`group:${groupId}`).emit(event, data);
}

export function emitToUser(userId, event, data) {
  if (!io || !userId) return;
  io.to(`user:${userId}`).emit(event, data);
}
