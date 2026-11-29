import api from './api';
import { LoginFormData } from '../types/auth';
import { storage } from '../utils/storage';

export const authService = {
  login: async (role: 'student' | 'teacher', credentials: LoginFormData) => {
    const response = await api.post(`/${role}/login`, credentials);
    const { token, user } = response.data;
    storage.setToken(token);
    return { token, user };
  },

  verifyToken: async (token: string) => {
    try {
      const response = await api.post('/auth/verify-token', { token });
      return response.data.user as { id: string; name: string; role: 'student' | 'teacher' };
    } catch {
      throw new Error('Invalid token');
    }
  },

  refreshToken: async () => {
    const currentToken = storage.getToken();
    if (!currentToken) {
      throw new Error('No authentication token is available');
    }

    const response = await api.post('/auth/refresh-token', { token: currentToken });
    const { token } = response.data;
    storage.setToken(token);
    return token;
  },

  logout: async () => {
    await api.post('/auth/logout');
    storage.removeToken();
  }
};
