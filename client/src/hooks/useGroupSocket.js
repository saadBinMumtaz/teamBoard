import { useEffect, useRef } from 'react';
import { connectSocket } from '../socket.js';

// Joins the group room and invokes callback whenever eventName arrives
export function useGroupSocket(groupId, eventName, callback) {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    if (!groupId || !eventName) return;

    const socket = connectSocket();

    function join() {
      socket.emit('joinGroup', groupId);
    }

    function handler(data) {
      if (callbackRef.current) {
        callbackRef.current(data);
      }
    }

    if (socket.connected) {
      join();
    }
    socket.on('connect', join);
    socket.on(eventName, handler);

    return () => {
      socket.off('connect', join);
      socket.off(eventName, handler);
      if (socket.connected) {
        socket.emit('leaveGroup', groupId);
      }
    };
  }, [groupId, eventName]);
}

export default useGroupSocket;
