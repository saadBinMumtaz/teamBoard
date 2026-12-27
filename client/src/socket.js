import { io } from 'socket.io-client';

const socket = io(import.meta.env.VITE_API_URL || 'http://localhost:5000', {
  autoConnect: false,
  auth: (cb) => {
    cb({ token: localStorage.getItem('token') || '' });
  },
});

export function connectSocket() {
  const token = localStorage.getItem('token');
  if (!token) return socket;
  if (!socket.connected) {
    socket.connect();
  }
  return socket;
}

export function disconnectSocket() {
  if (socket.connected) {
    socket.disconnect();
  }
}

export default socket;
