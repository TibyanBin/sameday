import { createContext, useContext, useEffect, useState } from 'react';
import { api, tokenStore } from '../api/client.js';

// Holds the logged-in user for the whole app.
// In any component:
//   const { user, login, logout } = useAuth();
//   user is null when logged out, otherwise
//   { id, firstName, lastName, email, role, verificationStatus? }
//   role is 'customer' | 'technician' | 'admin'

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // true while restoring a saved login

  // On page load, restore the login if a token was saved earlier.
  useEffect(() => {
    if (!tokenStore.get()) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => tokenStore.clear()) // expired or invalid token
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

  // Reload the user after they change their own details (e.g. their name)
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

// Where each role lands after logging in.
export const HOME_BY_ROLE = {
  customer: '/customer',
  technician: '/technician',
  admin: '/admin',
};
