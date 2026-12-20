import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { API_BASE_URL } from '../api/client';
import { getStoredToken, getStoredUser, setStoredToken, setStoredUser } from '../utils/authStorage';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(getStoredUser);
  const [token, setToken] = useState(getStoredToken);
  const [socket, setSocket] = useState(null);

  const markEmailVerified = useCallback(() => {
    setUser((currentUser) => currentUser ? { ...currentUser, emailVerified: true } : currentUser);
  }, []);

  useEffect(() => {
    setStoredUser(user);
  }, [user]);

  useEffect(() => {
    setStoredToken(token);
  }, [token]);

  // create socket connection when user logs in
  useEffect(() => {
    if (user && token) {
      try {
        const s = io(API_BASE_URL, { auth: { token } });
        setSocket(s);
        return () => {
          s.disconnect();
          setSocket(null);
        };
      } catch (err) {
        console.error('Socket connection error', err);
      }
    }
    return () => {};
  }, [user, token]);

  const login = ({ token: newToken, user: newUser }) => {
    if (newToken) setToken(newToken);
    if (newUser) setUser(newUser);
  };

  const updateUser = (updatedUser) => {
    setUser(updatedUser);
  };

  const logout = () => {
    setToken(null);
    setUser(null);
  };

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token),
      isHost: Boolean(user && token && user.role === 'host'),
      isDriver: Boolean(user && token && user.role === 'driver'),
      isAdmin: Boolean(user && token && user.role === 'admin'),
      socket,
      login,
      updateUser,
      markEmailVerified,
      logout,
    }),
    [user, token, socket, markEmailVerified]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
