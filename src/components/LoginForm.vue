<script setup>
import { reactive } from 'vue';
import ThemeToggleButton from './ThemeToggleButton.vue';
import { useAuthStore } from '../stores/auth';

const auth = useAuthStore();
const credentials = reactive({ username: '', password: '' });
const demoCredentials = import.meta.env.DEV
  && import.meta.env.VITE_DEMO_USERNAME
  && import.meta.env.VITE_DEMO_PASSWORD
  ? {
      username: import.meta.env.VITE_DEMO_USERNAME,
      password: import.meta.env.VITE_DEMO_PASSWORD,
    }
  : null;

function submit() {
  auth.login(credentials.username, credentials.password);
}

function fillDemoCredentials() {
  credentials.username = demoCredentials.username;
  credentials.password = demoCredentials.password;
}
</script>

<template>
  <main class="login-page">
    <section class="login-card" aria-labelledby="login-title">
      <div class="login-card-heading">
        <a class="brand login-brand" href="/" aria-label="SuDu AI home">
          <span class="brand-mark" aria-hidden="true">S</span>
          <span>SuDu<span class="brand-light">AI</span></span>
        </a>
        <ThemeToggleButton />
      </div>
      <p class="eyebrow">MANUFACTURING WORKSPACE</p>
      <h1 id="login-title">Welcome back</h1>
      <p class="login-subtitle">Sign in to manage your production orders.</p>

      <aside v-if="demoCredentials" class="demo-credentials" aria-label="Demo login credentials">
        <div class="demo-credentials-heading">
          <strong>Demo credentials</strong>
          <span>For demonstration</span>
        </div>
        <dl>
          <div><dt>Username</dt><dd>{{ demoCredentials.username }}</dd></div>
          <div><dt>Password</dt><dd>{{ demoCredentials.password }}</dd></div>
        </dl>
        <button class="demo-fill-button" type="button" @click="fillDemoCredentials">Use demo credentials</button>
      </aside>

      <div v-if="auth.error" class="alert login-alert" role="alert">{{ auth.error }}</div>
      <form class="login-form" @submit.prevent="submit">
        <label for="username">Username</label>
        <input id="username" v-model="credentials.username" autocomplete="username" name="username" required />
        <label for="password">Password</label>
        <input id="password" v-model="credentials.password" autocomplete="current-password" name="password" type="password" required />
        <button class="submit-button" type="submit" :disabled="auth.loading">
          {{ auth.loading ? 'Signing in…' : 'Sign in' }}
        </button>
      </form>
      <p class="login-footnote">Contact your administrator if you need access.</p>
    </section>
  </main>
</template>
