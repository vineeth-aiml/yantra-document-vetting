// src/services/api.ts
import axios from 'axios';

// Local Docker Compose:
//   browser -> http://localhost:3000 frontend
//   frontend calls -> http://localhost:8000 backend
// Kubernetes/Ingress:
//   browser -> http(s)://YANTRA_HOST
//   frontend calls -> /api, and ingress rewrites /api/* to backend /*
const isLocalBrowser = ['localhost', '127.0.0.1'].includes(window.location.hostname);

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || (isLocalBrowser ? 'http://localhost:8000' : '/api'),
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
