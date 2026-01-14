import axios from 'axios';

const API_BASE_URL = 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000, // 10 second timeout
});

// Add token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle response errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Messages API with error handling
export const messagesApi = {
  getRoomMessages: async (roomId, limit = 50, skip = 0) => {
    try {
      return await api.get(`/messages/room/${roomId}?limit=${limit}&skip=${skip}`);
    } catch (error) {
      console.error('Failed to get room messages:', error);
      throw error;
    }
  },

  sendMessage: async (roomId, content) => {
    try {
      return await api.post('/messages/send', { roomId, content });
    } catch (error) {
      console.error('Failed to send message:', error);
      throw error;
    }
  },

  updateMessageStatus: async (messageId, status) => {
    try {
      return await api.patch(`/messages/${messageId}/status`, { status });
    } catch (error) {
      console.error('Failed to update message status:', error);
      throw error;
    }
  },

  addReaction: async (messageId, emoji, userId) => {
    try {
      return await api.post(`/messages/${messageId}/reaction`, { emoji, userId });
    } catch (error) {
      console.error('Failed to add reaction:', error);
      throw error;
    }
  },

  removeReaction: async (messageId, emoji, userId) => {
    try {
      return await api.delete(`/messages/${messageId}/reaction`, { data: { emoji, userId } });
    } catch (error) {
      console.error('Failed to remove reaction:', error);
      throw error;
    }
  },

  getAllUsers: async () => {
    try {
      return await api.get('/messages/users');
    } catch (error) {
      console.error('Failed to get users:', error);
      throw error;
    }
  },
};

// Auth API
export const authApi = {
  login: (email, password) =>
    api.post('/auth/login', { email, password }),

  register: (username, email, password) =>
    api.post('/auth/register', { username, email, password }),

  getCurrentUser: () => api.get('/auth/me'),

  logout: () => api.post('/auth/logout'),
};

export default api;