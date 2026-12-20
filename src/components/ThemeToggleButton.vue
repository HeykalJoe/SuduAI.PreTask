<script setup>
import { useThemeStore } from '../stores/theme';

const theme = useThemeStore();
</script>

<template>
  <button
    class="theme-button"
    type="button"
    :aria-label="theme.theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'"
    :title="theme.theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'"
    @click="theme.toggleTheme"
  >{{ theme.theme === 'light' ? '☀️' : '🌙' }}</button>
</template>
