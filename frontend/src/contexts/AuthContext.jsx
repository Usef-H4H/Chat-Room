import React, { createContext, useState, useContext, useEffect, useRef } from 'react';
import axios from 'axios';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const userLoadedRef = useRef(false);

  useEffect(() => {
    // Prevent multiple loads
    if (userLoadedRef.current) {
      setLoading(false);
      return;
    }

    console.log('AuthProvider mounting...');
    const token = localStorage.getItem('token');
    console.log('Token from localStorage:', token ? 'Exists' : 'Not found');
    
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      loadUser();
    } else {
      console.log('No token found, skipping user load');
      setLoading(false);
    }

    userLoadedRef.current = true;

    // Reset on unmount
    return () => {
      userLoadedRef.current = false;
    };
  }, []);

  const loadUser = async () => {
    try {
      console.log('Loading user from API...');
      const response = await axios.get('http://localhost:5000/api/auth/me');
      console.log('User loaded:', response.data.user);
      setUser(response.data.user);
      setError(null);
    } catch (error) {
      console.error('Failed to load user:', error.response?.data || error.message);
      setError(error.response?.data?.error || 'Failed to load user');
      localStorage.removeItem('token');
      delete axios.defaults.headers.common['Authorization'];
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    try {
      setLoading(true);
      console.log('Logging in with:', email);
      const response = await axios.post('http://localhost:5000/api/auth/login', { 
        email, 
        password 
      });
      console.log('Login response:', response.data);
      
      localStorage.setItem('token', response.data.token);
      axios.defaults.headers.common['Authorization'] = `Bearer ${response.data.token}`;
      setUser(response.data.user);
      setError(null);
      userLoadedRef.current = true;
      return { success: true };
    } catch (error) {
      console.error('Login error:', error.response?.data || error.message);
      setError(error.response?.data?.error || 'Login failed');
      return { success: false, error: error.response?.data?.error || 'Login failed' };
    } finally {
      setLoading(false);
    }
  };

  const register = async (username, email, password) => {
    try {
      setLoading(true);
      console.log('Registering user:', username, email);
      const response = await axios.post('http://localhost:5000/api/auth/register', { 
        username, 
        email, 
        password 
      });
      console.log('Register response:', response.data);
      
      localStorage.setItem('token', response.data.token);
      axios.defaults.headers.common['Authorization'] = `Bearer ${response.data.token}`;
      setUser(response.data.user);
      setError(null);
      userLoadedRef.current = true;
      return { success: true };
    } catch (error) {
      console.error('Register error:', error.response?.data || error.message);
      setError(error.response?.data?.error || 'Registration failed');
      return { success: false, error: error.response?.data?.error || 'Registration failed' };
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    console.log('Logging out...');
    localStorage.removeItem('token');
    delete axios.defaults.headers.common['Authorization'];
    setUser(null);
    setError(null);
    userLoadedRef.current = false;
  };

  const value = {
    user,
    loading,
    error,
    login,
    register,
    logout
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};