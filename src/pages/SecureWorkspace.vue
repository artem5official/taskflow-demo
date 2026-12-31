<script setup>
import { ref } from 'vue';
import { useAuthStore } from '../store/auth.js';
import { projectsApi, tasksApi } from '../services/secureApi.js';
import KanbanPage from './KanbanPage.vue';
import ServerDataWorkspace from './ServerDataWorkspace.vue';

const auth = useAuthStore();
const exiting = ref(false);
const showingBoard = ref(true);
const logoutError = ref('');

async function logout() {
  exiting.value = true;
  logoutError.value = '';
  try {
    await auth.logout();
  } catch (error) {
    logoutError.value = error.message + ' Спробуйте вийти після відновлення з’єднання.';
  } finally {
    exiting.value = false;
  }
}
</script>

<template>
  <section aria-labelledby="workspace-heading">
    <header class="workspace-header">
      <div>
        <h1 id="workspace-heading">Приватний простір</h1>
        <p>{{ auth.user.email }}</p>
      </div>
      <div class="workspace-actions">
        <button type="button" @click="showingBoard = !showingBoard">
          {{ showingBoard ? 'Завдання і проєкти' : 'До дошки' }}
        </button>
        <button type="button" :disabled="exiting" @click="logout">{{ exiting ? 'Вихід…' : 'Вийти' }}</button>
      </div>
    </header>
    <p v-if="logoutError" class="workspace-error" role="alert">{{ logoutError }}</p>
    <KanbanPage v-if="showingBoard" :owner="auth.user.id" />
    <ServerDataWorkspace v-else :projects-api="projectsApi" :tasks-api="tasksApi" />
  </section>
</template>

<style scoped>
.workspace-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  padding: 18px;
  margin-bottom: 22px;
  background: var(--taskflow-nav-surface);
  border: 1px solid var(--taskflow-nav-border);
  border-radius: 12px;
}
.workspace-header h1, .workspace-header p { margin: 0; overflow-wrap: anywhere; }
.workspace-header h1 { font-size: 25px; }
.workspace-header p { margin-top: 5px; color: #aabed5; }
.workspace-actions { display: flex; flex-wrap: wrap; gap: 0.6rem; }
.workspace-header button {
  min-height: 44px;
  padding: 8px 16px;
  border: 1px solid #58748f;
  border-radius: 8px;
  background: #20344b;
  color: #edf4ff;
  font: inherit;
  cursor: pointer;
}
.workspace-header button:focus-visible { outline: 2px solid var(--taskflow-accent); outline-offset: 2px; }
.workspace-error { color: #ff9fad; }
</style>
