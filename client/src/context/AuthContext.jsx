import { createContext, useContext, useEffect, useRef, useState } from 'react';
import api from '../api/axios.js';
import { disconnectSocket } from '../socket.js';

export const AuthContext = createContext(null);

export function getHomePath(role) {
  if (role === 'student') return '/groups';
  if (role === 'supervisor') return '/dashboard/supervisor';
  if (role === 'coordinator' || role === 'admin') return '/dashboard/department';
  return '/login';
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('token'));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('token')));
  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    function handleExpired() {
      disconnectSocket();
      setToken(null);
      setUser(null);
      setLoading(false);
    }
    window.addEventListener('auth:expired', handleExpired);
    return () => window.removeEventListener('auth:expired', handleExpired);
  }, []);

  useEffect(() => {
    if (!token) {
      disconnectSocket();
      setUser(null);
      setLoading(false);
      return;
    }

    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    api
      .get('/api/auth/me')
      .then((res) => {
        if (!cancelled) setUser(res.data);
      })
      .catch(() => {
        if (!cancelled) {
          localStorage.removeItem('token');
          disconnectSocket();
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  function login(newToken, newUser) {
    disconnectSocket();
    localStorage.setItem('token', newToken);
    skipNextFetchRef.current = true;
    setToken(newToken);
    setUser(newUser);
    setLoading(false);
  }

  function logout() {
    localStorage.removeItem('token');
    disconnectSocket();
    setToken(null);
    setUser(null);
    setLoading(false);
  }

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
