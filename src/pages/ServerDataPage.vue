<script setup>
import { onMounted, ref } from 'vue';
import { projectsApi, tasksApi } from '../services/d1-client.js';

const statusLabels = { todo: 'До виконання', in_progress: 'У роботі', done: 'Виконано' };
const priorityLabels = { low: 'Низький', medium: 'Середній', high: 'Високий' };
const projects = ref([]);
const tasks = ref([]);
const busy = ref(false);
const error = ref('');
const loaded = ref(false);
const projectId = ref(null);
const taskId = ref(null);
const blankProject = () => ({ name: '', description: '' });
const blankTask = () => ({
  title: '', description: '', status: 'todo', priority: 'medium', projectId: null,
});
const project = ref(blankProject());
const task = ref(blankTask());
const filterForm = ref({ status: '', q: '' });
const appliedFilters = ref({ status: '', q: '' });

async function execute(action) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await action();
  } catch (err) {
    error.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function refresh(filters = appliedFilters.value) {
  const [nextProjects, nextTasks] = await Promise.all([
    projectsApi.list(),
    tasksApi.list(filters),
  ]);
  projects.value = nextProjects;
  tasks.value = nextTasks;
  if (task.value.projectId && !nextProjects.some(item => item.id === task.value.projectId)) {
    task.value.projectId = null;
  }
  loaded.value = true;
}

const load = () => execute(() => refresh());
onMounted(load);

function applyFilters() {
  const filters = { status: filterForm.value.status, q: filterForm.value.q.trim() };
  return execute(async () => {
    await refresh(filters);
    appliedFilters.value = filters;
  });
}

function clearFilters() {
  filterForm.value = { status: '', q: '' };
  return applyFilters();
}

function resetProject() {
  projectId.value = null;
  project.value = blankProject();
}

function resetTask() {
  taskId.value = null;
  task.value = blankTask();
}

function editProject(item) {
  projectId.value = item.id;
  project.value = { name: item.name, description: item.description };
}

function editTask(item) {
  taskId.value = item.id;
  task.value = {
    title: item.title, description: item.description, status: item.status,
    priority: item.priority, projectId: item.projectId,
  };
}

function projectName(id) {
  return projects.value.find(item => item.id === id)?.name ?? 'Без проєкту';
}

const saveProject = () => execute(async () => {
  if (projectId.value) await projectsApi.update(projectId.value, project.value);
  else await projectsApi.create(project.value);
  resetProject();
  await refresh();
});

const saveTask = () => execute(async () => {
  if (taskId.value) await tasksApi.update(taskId.value, task.value);
  else await tasksApi.create(task.value);
  resetTask();
  await refresh();
});

function removeProject(item) {
  if (!window.confirm('Видалити проєкт «' + item.name + '»? Його завдання залишаться без проєкту.')) return;
  return execute(async () => {
    await projectsApi.remove(item.id);
    if (projectId.value === item.id) resetProject();
    await refresh();
  });
}

function removeTask(item) {
  if (!window.confirm('Видалити завдання «' + item.title + '»?')) return;
  return execute(async () => {
    await tasksApi.remove(item.id);
    if (taskId.value === item.id) resetTask();
    await refresh();
  });
}
</script>

<template>
  <f7-page name="server-data" class="tf3-page">
    <f7-navbar title="Серверні дані" back-link="Назад" />
    <div class="tf3-container server-data">
      <div class="page-heading server-data__toolbar">
        <h1>Серверні дані</h1>
        <button class="server-data__secondary" :disabled="busy" @click="load">Оновити дані</button>
      </div>
      <p v-if="busy" role="status">Завантаження…</p>
      <p v-if="error" class="server-data__error" role="alert">{{ error }}</p>

      <div class="server-data__columns">
        <section aria-labelledby="server-projects">
          <h2 id="server-projects">Проєкти</h2>
          <form class="server-data__card" @submit.prevent="saveProject">
            <label>Назва проєкту
              <input v-model="project.name" required maxlength="100" />
            </label>
            <label>Опис проєкту
              <textarea v-model="project.description" rows="2" maxlength="2000" />
            </label>
            <div class="server-data__actions">
              <button :disabled="busy">{{ projectId ? 'Зберегти проєкт' : 'Додати проєкт' }}</button>
              <button v-if="projectId" type="button" class="server-data__secondary" :disabled="busy" @click="resetProject">Скасувати</button>
            </div>
          </form>

          <p v-if="loaded && !projects.length" class="server-data__muted">На сервері ще немає проєктів.</p>
          <article v-for="item in projects" :key="item.id" class="server-data__card">
            <h3>{{ item.name }}</h3>
            <p v-if="item.description">{{ item.description }}</p>
            <div class="server-data__actions">
              <button class="server-data__secondary" :disabled="busy" @click="editProject(item)">Редагувати</button>
              <button class="server-data__danger" :disabled="busy" @click="removeProject(item)">Видалити</button>
            </div>
          </article>
        </section>

        <section aria-labelledby="server-tasks">
          <h2 id="server-tasks">Завдання</h2>
          <form class="server-data__card" @submit.prevent="saveTask">
            <label>Назва завдання
              <input v-model="task.title" required maxlength="150" />
            </label>
            <label>Опис завдання
              <textarea v-model="task.description" rows="2" maxlength="2000" />
            </label>
            <div class="server-data__fields">
              <label>Статус
                <select v-model="task.status" aria-label="Статус">
                  <option v-for="(label, value) in statusLabels" :key="value" :value="value">{{ label }}</option>
                </select>
              </label>
              <label>Пріоритет
                <select v-model="task.priority" aria-label="Пріоритет">
                  <option v-for="(label, value) in priorityLabels" :key="value" :value="value">{{ label }}</option>
                </select>
              </label>
              <label>Проєкт
                <select v-model="task.projectId" aria-label="Проєкт">
                  <option :value="null">Без проєкту</option>
                  <option v-for="item in projects" :key="item.id" :value="item.id">{{ item.name }}</option>
                </select>
              </label>
            </div>
            <div class="server-data__actions">
              <button :disabled="busy">{{ taskId ? 'Зберегти завдання' : 'Додати завдання' }}</button>
              <button v-if="taskId" type="button" class="server-data__secondary" :disabled="busy" @click="resetTask">Скасувати</button>
            </div>
          </form>

          <form class="server-data__card" aria-label="Фільтри серверних завдань" @submit.prevent="applyFilters">
            <div class="server-data__fields">
              <label>Пошук за назвою
                <input v-model="filterForm.q" type="search" maxlength="150" />
              </label>
              <label>Фільтр за статусом
                <select v-model="filterForm.status" aria-label="Фільтр за статусом">
                  <option value="">Усі статуси</option>
                  <option v-for="(label, value) in statusLabels" :key="value" :value="value">{{ label }}</option>
                </select>
              </label>
            </div>
            <div class="server-data__actions">
              <button class="server-data__secondary" :disabled="busy">Застосувати</button>
              <button type="button" class="server-data__secondary" :disabled="busy" @click="clearFilters">Скинути</button>
            </div>
          </form>

          <p v-if="loaded && !tasks.length" class="server-data__muted">Серверних завдань за цим запитом немає.</p>
          <article v-for="item in tasks" :key="item.id" class="server-data__card">
            <h3>{{ item.title }}</h3>
            <p v-if="item.description">{{ item.description }}</p>
            <p class="server-data__muted">{{ statusLabels[item.status] }} · {{ priorityLabels[item.priority] }} · {{ projectName(item.projectId) }}</p>
            <div class="server-data__actions">
              <button class="server-data__secondary" :disabled="busy" @click="editTask(item)">Редагувати</button>
              <button class="server-data__danger" :disabled="busy" @click="removeTask(item)">Видалити</button>
            </div>
          </article>
        </section>
      </div>
    </div>
  </f7-page>
</template>

<style scoped>
.server-data__toolbar, .server-data__actions, .server-data__fields {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.server-data__toolbar { justify-content: space-between; }
.server-data__columns { display: grid; grid-template-columns: 1fr 1.25fr; gap: 22px; }
.server-data__columns > section { min-width: 0; }
.server-data__card {
  display: grid;
  gap: 10px;
  padding: 14px;
  margin: 0 0 12px;
  overflow-wrap: anywhere;
  border: 1px solid var(--taskflow-nav-border);
  background: var(--taskflow-nav-surface);
  border-radius: 12px;
}
.server-data__card h3, .server-data__card p { margin: 0; }
.server-data__muted { color: #aabed5; }
.server-data__error { color: #ff9fad; }
.server-data__fields > label { flex: 1 1 7rem; }
.server-data label { display: grid; gap: 5px; color: #d7e5f7; }
.server-data input, .server-data textarea, .server-data select, .server-data button {
  box-sizing: border-box;
  min-height: 40px;
  padding: 8px 10px;
  border: 1px solid #58748f;
  border-radius: 7px;
  color: #edf4ff;
  font: inherit;
}
.server-data :is(input, textarea, select) {
  width: 100%;
  min-width: 0;
  background: #0c192b;
  color-scheme: dark;
}
.server-data select { appearance: auto; }
.server-data button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: auto;
  cursor: pointer;
  background: #12668b;
  color: #fff;
}
.server-data button.server-data__secondary { background: #20344b; color: #edf4ff; }
.server-data button.server-data__danger { background: transparent; color: #ff9fad; }
.server-data :is(input, textarea, select, button):focus-visible {
  outline: 2px solid var(--taskflow-accent);
  outline-offset: 2px;
}
.server-data button:disabled { opacity: .55; cursor: default; }
@media (max-width: 760px) {
  .server-data__columns { grid-template-columns: 1fr; gap: 8px; }
}
</style>
