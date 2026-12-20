import { defineStore } from 'pinia';
import { apiRequest } from '../lib/api';
import { useAuthStore } from './auth';

export const useOrdersStore = defineStore('orders', {
  state: () => ({
    orders: [],
    loading: false,
    error: '',
    saving: false,
  }),
  actions: {
    handleError(error) {
      if (error.status === 401) {
        const auth = useAuthStore();
        auth.authenticated = false;
        auth.username = '';
        auth.error = error.message || 'Your session expired. Please sign in again.';
        this.orders = [];
        this.error = '';
        return;
      }
      this.error = error.message || 'The request could not be completed. Please try again.';
    },
    async loadOrders() {
      this.loading = true;
      this.error = '';
      try {
        this.orders = await apiRequest('/api/orders');
      } catch (error) {
        this.handleError(error);
      } finally {
        this.loading = false;
      }
    },
    async createOrder(order) {
      this.saving = true;
      this.error = '';
      try {
        const body = await apiRequest('/api/orders', {
          method: 'POST',
          body: JSON.stringify(order),
        });
        this.orders = [...this.orders, body].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id - b.id);
        return true;
      } catch (error) {
        this.handleError(error);
        return false;
      } finally {
        this.saving = false;
      }
    },
    async updateStatus(order, status) {
      this.error = '';
      try {
        const body = await apiRequest(`/api/orders/${order.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        });
        this.orders = this.orders.map((item) => item.id === body.id ? body : item);
      } catch (error) {
        this.handleError(error);
      }
    },
  },
});
