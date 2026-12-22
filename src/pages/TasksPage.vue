<script setup>
import { storeToRefs } from 'pinia';
import { computed, nextTick, ref } from 'vue';
import AppTabbar from '../components/AppTabbar.vue';
import TaskCard from '../components/TaskCard.vue';
import TaskForm from '../components/TaskForm.vue';
import TaskListControls from '../components/TaskListControls.vue';
import { defaultProjectId, projectTitleLimits, useProjectsStore } from '../store/projects.js';
import { taskPriorityOptions, taskStatusOptions, useTasksStore } from '../store/tasks.js';
import { persistenceState, retrySave } from '../services/persistence.js';
import '../css/task-components.css';
import '../css/task-form.css';
import '../css/task-list.css';
import '../css/persistence.css';

const persistenceMessages = {
  loading: 'Завантаження локальних даних…',
  saving: 'Збереження змін…',
  saved: 'Усі зміни збережено.',
};

const taskStore = useTasksStore();
const projectStore = useProjectsStore();
const {
  tasks,
  totalTasks,
  visibleTasks,
  searchText,
  selectedStatus,
  selectedPriority,
  selectedProject,
  sortOrder,
} = storeToRefs(taskStore);
const { projects, projectCount } = storeToRefs(projectStore);

const newProjectTitle = ref('');
const projectError = ref('');
const formVisible = ref(false);
const editingId = ref(null);
const formAnchor = ref(null);
const feedback = ref('');
const feedbackAnchor = ref(null);
const saveError = ref('');
const deleteDialog = ref(null);
const pendingDeletion = ref(null);
let formTrigger;

const editingTask = computed(() => tasks.value.find(task => task.id === editingId.value) ?? null);
const newTaskProject = computed(() => selectedProject.value === 'all' ? defaultProjectId : selectedProject.value);
const projectTaskCounts = computed(() => {
  const counts = new Map();
  for (const task of tasks.value) {
    counts.set(task.projectId, (counts.get(task.projectId) ?? 0) + 1);
  }
  return counts;
});

function createProject() {
  const project = projectStore.addProject(newProjectTitle.value);
  if (!project) {
    const { min, max } = projectTitleLimits;
    projectError.value = newProjectTitle.value.length < min || newProjectTitle.value.length > max
      ? `Назва проєкту має містити від ${min} до ${max} символів.`
      : 'Проєкт із такою назвою вже існує.';
    return;
  }

  newProjectTitle.value = '';
  projectError.value = '';
  selectedProject.value = project.id;
}

async function openForm(id = null) {
  formTrigger = document.activeElement;
  editingId.value = id;
  feedback.value = '';
  saveError.value = '';
  formVisible.value = true;

  await nextTick();
  formAnchor.value?.focus({ preventScroll: true });
  formAnchor.value?.scrollIntoView({ block: 'start' });
}

function closeForm() {
  formVisible.value = false;
  editingId.value = null;
  saveError.value = '';
}

async function cancelForm() {
  closeForm();
  await nextTick();
  if (formTrigger instanceof HTMLElement && formTrigger.isConnected) formTrigger.focus();
}

async function announce(message) {
  feedback.value = message;
  await nextTick();
  feedbackAnchor.value?.focus({ preventScroll: true });
  feedbackAnchor.value?.scrollIntoView({ block: 'start' });
}

async function saveTask(data) {
  const isEditing = editingId.value !== null;
  const saved = isEditing ? taskStore.updateTask({ ...data, id: editingId.value }) : taskStore.addTask(data);
  if (!saved) {
    saveError.value = 'Не вдалося зберегти завдання. Перевірте дані форми.';
    return;
  }

  closeForm();
  await announce(isEditing
    ? `Завдання «${saved.title}» оновлено.`
    : `Завдання «${saved.title}» створено.`);
}

async function requestDeletion(id) {
  const task = tasks.value.find(item => item.id === id);
  if (!task) return;

  pendingDeletion.value = task;
  await nextTick();
  deleteDialog.value?.showModal();
}

async function confirmDeletion() {
  const task = pendingDeletion.value;
  deleteDialog.value?.close();
  if (!task || !taskStore.deleteTask(task.id)) return;

  if (editingId.value === task.id) closeForm();
  await announce(`Завдання «${task.title}» видалено.`);
}
</script>

<template>
  <f7-page name="tasks" class="tf3-page tf4-tasks-page">
    <f7-navbar title="Мої завдання" />

    <div class="tf3-container">
      <section class="tf3-hero tf4-tasks-hero">
        <div>
          <div class="tf3-eyebrow">TASKFLOW / TASK MANAGER</div>
          <h1>Мої завдання</h1>
          <p>Знаходьте, впорядковуйте й редагуйте завдання.</p>
        </div>
        <button
          type="button"
          class="tf4-button tf4-button--primary"
          :aria-expanded="formVisible && editingId === null"
          @click="openForm()"
        >
          Додати завдання
        </button>
      </section>

      <div class="tf7-persistence" :data-state="persistenceState.status">
        <p role="status">
          <strong>Локальне збереження</strong>
          <span>{{ persistenceState.error || persistenceMessages[persistenceState.status] }}</span>
        </p>
        <button v-if="persistenceState.canRetry" type="button" class="tf4-button" @click="retrySave">
          Повторити збереження
        </button>
      </div>

      <p v-if="feedback" ref="feedbackAnchor" class="tf4-feedback" role="status" tabindex="-1">
        {{ feedback }}
      </p>

      <section
        v-if="formVisible"
        ref="formAnchor"
        class="tf4-form-section"
        tabindex="-1"
        aria-labelledby="task-form-heading"
      >
        <TaskForm
          :key="editingId ?? 'new'"
          :task="editingTask"
          :projects="projects"
          :default-project="newTaskProject"
          :save-error="saveError"
          @save="saveTask"
          @cancel="cancelForm"
        />
      </section>

      <section class="tf5-controls" aria-labelledby="projects-heading">
        <div class="tf5-controls-heading">
          <h2 id="projects-heading">Мої проєкти</h2>
          <span class="tf3-counter" role="status">Проєктів: {{ projectCount }}</span>
        </div>
        <ul class="tf6-project-list">
          <li v-for="project in projects" :key="project.id">
            <span>{{ project.title }}</span>
            <strong :aria-label="'Завдань: ' + (projectTaskCounts.get(project.id) ?? 0)">
              {{ projectTaskCounts.get(project.id) ?? 0 }}
            </strong>
          </li>
        </ul>
        <form class="tf6-project-form" novalidate @submit.prevent="createProject">
          <div class="tf5-control">
            <label for="new-project-title">Назва нового проєкту</label>
            <input
              id="new-project-title"
              v-model.trim="newProjectTitle"
              type="text"
              :maxlength="projectTitleLimits.max"
              :aria-invalid="Boolean(projectError)"
              :aria-describedby="projectError ? 'new-project-error' : undefined"
              required
              @input="projectError = ''"
            />
          </div>
          <button type="submit" class="tf4-button">Додати проєкт</button>
          <p v-if="projectError" id="new-project-error" class="tf4-error" role="alert">{{ projectError }}</p>
        </form>
      </section>

      <TaskListControls
        v-model:search="searchText"
        v-model:status="selectedStatus"
        v-model:priority="selectedPriority"
        v-model:project="selectedProject"
        v-model:sort="sortOrder"
        :projects="projects"
        :status-options="taskStatusOptions"
        :priority-options="taskPriorityOptions"
        @reset="taskStore.resetFilters"
      />

      <section class="tf3-section">
        <div class="tf3-section-heading">
          <div>
            <div class="tf3-eyebrow">TASK LIST</div>
            <h2>Список завдань</h2>
          </div>
          <div class="tf3-counter" aria-live="polite">
            Показано: {{ visibleTasks.length }} із {{ totalTasks }}
          </div>
        </div>

        <div v-if="visibleTasks.length" class="tf3-task-grid">
          <TaskCard
            v-for="task in visibleTasks"
            :key="task.id"
            :task="task"
            :project-title="projectStore.projectTitle(task.projectId)"
            editable
            @status-change="taskStore.setTaskStatus"
            @priority-change="taskStore.setTaskPriority"
            @edit="openForm"
            @delete="requestDeletion"
          />
        </div>
        <div v-else class="tf3-empty tf5-empty">
          <template v-if="totalTasks">
            <p>За поточними умовами завдань не знайдено.</p>
            <button type="button" class="tf4-button" @click="taskStore.resetFilters">Показати всі завдання</button>
          </template>
          <p v-else>Список порожній. Натисніть «Додати завдання», щоб створити перший запис.</p>
        </div>
      </section>

      <dialog
        ref="deleteDialog"
        class="tf5-delete-dialog"
        role="alertdialog"
        aria-labelledby="delete-task-heading"
        aria-describedby="delete-task-message"
        @close="pendingDeletion = null"
      >
        <h2 id="delete-task-heading">Видалити завдання?</h2>
        <p id="delete-task-message">«{{ pendingDeletion?.title }}» зникне зі списку.</p>
        <div class="tf4-form-actions">
          <button type="button" class="tf4-button" autofocus @click="deleteDialog.close()">Скасувати</button>
          <button type="button" class="tf4-button tf5-delete-confirm" @click="confirmDeletion">Видалити</button>
        </div>
      </dialog>
    </div>

    <template #fixed>
      <AppTabbar active="tasks" />
    </template>
  </f7-page>
</template>
