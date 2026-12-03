
const API_BASE_URL = '/api';

const api = {
  
  getToken() {
    return localStorage.getItem('token');
  },

  
  setToken(token) {
    localStorage.setItem('token', token);
  },

  
  getCurrentUser() {
    const userJson = localStorage.getItem('user');
    if (!userJson) return null;
    try {
      return JSON.parse(userJson);
    } catch (e) {
      localStorage.removeItem('user');
      return null;
    }
  },

  
  setCurrentUser(user) {
    localStorage.setItem('user', JSON.stringify(user));
  },

  
  logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login.html';
  },

  
  async request(endpoint, options = {}) {
    const url = `${API_BASE_URL}${endpoint}`;
    const isFormData = options.body instanceof FormData;
    
    const headers = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    };

    
    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const config = {
      ...options,
      headers,
    };

    try {
      const response = await fetch(url, config);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Something went wrong');
      }

      return data;
    } catch (error) {
      console.error(`API Error on ${endpoint}:`, error.message);
      throw error;
    }
  },

  async fetchArrayBuffer(endpoint) {
    const url = `${API_BASE_URL}${endpoint}`;
    const headers = {};
    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(url, { method: 'GET', headers });
    if (!response.ok) {
      let message = 'Failed to load document';
      try {
        const errData = await response.json();
        if (errData && errData.message) message = errData.message;
      } catch (_) {}
      throw new Error(message);
    }

    const buffer = await response.arrayBuffer();
    return {
      buffer,
      contentType: response.headers.get('content-type') || ''
    };
  },

  
  get(endpoint, headers = {}) {
    return this.request(endpoint, { method: 'GET', headers });
  },

  post(endpoint, body, headers = {}) {
    return this.request(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  },

  postForm(endpoint, formData, headers = {}) {
    return this.request(endpoint, {
      method: 'POST',
      headers,
      body: formData,
    });
  },

  put(endpoint, body, headers = {}) {
    return this.request(endpoint, {
      method: 'PUT',
      headers,
      body: JSON.stringify(body),
    });
  },

  delete(endpoint, headers = {}) {
    return this.request(endpoint, { method: 'DELETE', headers });
  }
};
