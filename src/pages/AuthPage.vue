<script setup>
import { ref } from 'vue';
import { useAuthStore } from '../store/auth.js';

const auth = useAuthStore();
const mode = ref('login');
const email = ref('');
const password = ref('');
const busy = ref(false);
const error = ref('');

function changeMode(value) {
  mode.value = value;
  password.value = '';
  error.value = '';
}

async function submit() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await auth.authenticate(mode.value, email.value, password.value);
  } catch (err) {
    error.value = err.message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section class="auth-panel" aria-labelledby="auth-heading">
    <h1 id="auth-heading">{{ mode === 'register' ? 'Реєстрація' : 'Вхід у TaskFlow' }}</h1>
    <div class="auth-options" role="group" aria-label="Дія з обліковим записом">
      <button type="button" :aria-pressed="mode === 'login'" :disabled="busy" @click="changeMode('login')">Вхід</button>
      <button type="button" :aria-pressed="mode === 'register'" :disabled="busy" @click="changeMode('register')">Реєстрація</button>
    </div>
    <p v-if="auth.notice" class="auth-message" role="status">{{ auth.notice }}</p>
    <form class="auth-form" @submit.prevent="submit">
      <label>Електронна пошта
        <input v-model.trim="email" type="email" autocomplete="username" maxlength="254" required :disabled="busy" />
      </label>
      <label>Пароль
        <input v-model="password" type="password" :autocomplete="mode === 'register' ? 'new-password' : 'current-password'"
          :minlength="mode === 'register' ? 12 : undefined" maxlength="128" required :disabled="busy" />
      </label>
      <p v-if="mode === 'register'" class="auth-hint">Щонайменше 12 символів.</p>
      <p v-if="error" class="auth-error" role="alert">{{ error }}</p>
      <button class="auth-submit" :disabled="busy">
        {{ busy ? 'Зачекайте…' : mode === 'register' ? 'Створити акаунт' : 'Увійти' }}
      </button>
    </form>
  </section>
</template>

<style scoped>
.auth-panel {
  width: min(100%, 440px);
  box-sizing: border-box;
  margin: clamp(12px, 8vh, 80px) auto 0;
  padding: clamp(18px, 5vw, 32px);
  border: 1px solid var(--taskflow-nav-border);
  border-radius: 18px;
  background: var(--taskflow-nav-surface);
}
.auth-panel h1 { margin: 0 0 20px; font-size: 26px; line-height: 1.2; }
.auth-options { display: flex; gap: 6px; margin-bottom: 20px; }
.auth-options button { flex: 1; }
.auth-form { display: grid; gap: 13px; }
.auth-form label { display: grid; gap: 6px; color: #d7e5f7; }
.auth-form input, .auth-panel button {
  box-sizing: border-box;
  width: 100%;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid #58748f;
  border-radius: 8px;
  background: #0c192b;
  color: #edf4ff;
  font: inherit;
}
.auth-form input { color-scheme: dark; }
.auth-panel button { cursor: pointer; font-weight: 600; }
.auth-options button[aria-pressed="true"] { border-color: #59b6d7; color: var(--taskflow-accent); background: #203953; }
.auth-form button.auth-submit { background: #12668b; color: #fff; }
.auth-panel button:disabled { cursor: default; opacity: .6; }
.auth-panel :is(input, button):focus-visible { outline: 2px solid var(--taskflow-accent); outline-offset: 2px; }
.auth-hint, .auth-message, .auth-error { margin: 0; line-height: 1.4; }
.auth-message { margin-bottom: 12px; color: var(--taskflow-accent); }
.auth-hint { color: #aabed5; }
.auth-error { color: #ff9fad; }
</style>
