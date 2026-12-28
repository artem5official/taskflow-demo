<script setup>
import { onMounted, onUnmounted, ref } from 'vue';
import AuthPage from './pages/AuthPage.vue';
import SecureWorkspace from './pages/SecureWorkspace.vue';
import { useAuthStore } from './store/auth.js';
import './css/task-components.css';

const auth = useAuthStore();
const restoreError = ref('');

async function restore() {
  restoreError.value = '';
  try {
    await auth.restore();
  } catch (error) {
    restoreError.value = error.message;
  }
}

const unauthorized = () => auth.reset('Сесія завершилась. Увійдіть повторно.');
onMounted(() => {
  window.addEventListener('taskflow:unauthorized', unauthorized);
  void restore();
});
onUnmounted(() => window.removeEventListener('taskflow:unauthorized', unauthorized));
</script>

<template>
  <f7-app name="TaskFlow" id="com.taskflow.app" theme="auto">
    <f7-view main :router="false">
      <f7-page name="session" class="tf3-page">
        <f7-navbar title="TaskFlow" />
        <div class="tf3-container">
          <p v-if="!auth.ready" role="status">Перевірка сесії…</p>
          <div v-else-if="restoreError">
            <p role="alert">{{ restoreError }}</p>
            <f7-button outline @click="restore">Повторити</f7-button>
          </div>
          <SecureWorkspace v-else-if="auth.user" :key="auth.user.id" />
          <AuthPage v-else />
        </div>
      </f7-page>
    </f7-view>
  </f7-app>
</template>
