import { createContext, useContext, useEffect, useState } from 'react';
import { api, tokenStore } from '../api/client.js';

// Keeps track of who is logged in. Use it with useAuth().
// user is null when logged out

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // still checking the saved token

  // log back in from the saved token
  useEffect(() => {
    if (!tokenStore.get()) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => tokenStore.clear()) // token expired
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const data = await api.post('/auth/login', { email, password });
    tokenStore.set(data.token);
    setUser(data.user);
    return data.user;
  }

  async function register(details) {
    const data = await api.post('/auth/register', details);
    tokenStore.set(data.token);
    setUser(data.user);
    return data.user;
  }

  // call after they edit their profile so the name updates
  async function refreshUser() {
    const data = await api.get('/auth/me');
    setUser(data.user);
  }

  function logout() {
    tokenStore.clear();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

// home page for each role
export const HOME_BY_ROLE = {
  customer: '/customer',
  technician: '/technician',
  admin: '/admin',
};
