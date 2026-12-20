import axios from 'axios';
import { getStoredToken } from '../utils/authStorage';

export const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5001';

export const getApiAssetUrl = (url) => {
  if (!url || typeof url !== 'string') return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  return `${API_BASE_URL.replace(/\/$/, '')}/${url.replace(/^\//, '')}`;
};

const api = axios.create({
  baseURL: API_BASE_URL,
});

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  
  // Let axios auto-set Content-Type for FormData
  if (config.data instanceof FormData && !config.headers['Content-Type']) {
    // Delete the Content-Type header to let axios set it automatically
    delete config.headers['Content-Type'];
  }
  
  return config;
});

export default api;
