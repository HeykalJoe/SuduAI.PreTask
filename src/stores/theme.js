import { defineStore } from 'pinia';

function getSavedTheme() {
  try {
    return localStorage.getItem('sudu-theme') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export const useThemeStore = defineStore('theme', {
  state: () => ({
    theme: getSavedTheme(),
  }),
  actions: {
    applyTheme() {
      document.documentElement.dataset.theme = this.theme;
    },
    toggleTheme() {
      this.theme = this.theme === 'light' ? 'dark' : 'light';
      this.applyTheme();
      try {
        localStorage.setItem('sudu-theme', this.theme);
      } catch {
        // The selected theme still applies for this page view when storage is unavailable.
      }
    },
  },
});
