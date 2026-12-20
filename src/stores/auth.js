import { defineStore } from 'pinia';
import { apiRequest } from '../lib/api';

export const useAuthStore = defineStore('auth', {
  state: () => ({
    authenticated: false,
    checking: true,
    loading: false,
    username: '',
    error: '',
  }),
  actions: {
    async checkSession() {
      this.checking = true;
      this.error = '';
      try {
        const session = await apiRequest('/api/auth/session');
        this.authenticated = true;
        this.username = session.username;
      } catch (error) {
        this.authenticated = false;
        this.username = '';
        if (error.status !== 401) {
          this.error = error.message || 'Could not verify your session. Please try again.';
        }
      } finally {
        this.checking = false;
      }
    },
    async login(username, password) {
      this.loading = true;
      this.error = '';
      try {
        const session = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        });
        this.authenticated = true;
        this.username = session.username;
      } catch (error) {
        this.error = error.message || 'Could not sign in. Please try again.';
      } finally {
        this.loading = false;
      }
    },
    async logout() {
      this.error = '';
      try {
        await apiRequest('/api/auth/logout', { method: 'POST' });
      } catch (error) {
        this.error = error.message || 'Could not sign out cleanly. Please try again.';
      } finally {
        this.authenticated = false;
        this.username = '';
      }
    },
  },
});
