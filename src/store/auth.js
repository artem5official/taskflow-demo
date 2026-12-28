import { defineStore } from 'pinia';
import { api, session } from '../services/secureApi.js';

export const useAuthStore = defineStore('auth', {
  state: () => ({ user: null, ready: false, notice: '' }),
  actions: {
    reset(notice = '') {
      session.clear();
      this.user = null;
      this.notice = notice;
    },
    async restore() {
      this.ready = false;
      try {
        this.user = session.get() ? await api('/auth/me') : null;
      } catch (error) {
        if (error.status !== 401) throw error;
        this.reset('Сесія завершилась. Увійдіть повторно.');
      } finally {
        this.ready = true;
      }
    },
    async authenticate(mode, email, password) {
      const { user, token } = await api('/auth/' + mode, 'POST', { email, password });
      session.set(token);
      this.user = user;
      this.notice = '';
    },
    async logout() {
      try {
        await api('/auth/logout', 'POST');
      } catch (error) {
        if (error.status !== 401) throw error;
      }
      this.reset();
    },
  },
});
