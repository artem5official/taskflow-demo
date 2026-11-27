<script setup>
import { computed, nextTick, ref } from 'vue';
import AppTabbar from '../components/AppTabbar.vue';
import TaskCard from '../components/TaskCard.vue';
import TaskForm from '../components/TaskForm.vue';
import {
  addTask,
  setTaskPriority,
  setTaskStatus,
  taskPriorityOptions,
  taskState,
  taskStatusOptions,
  updateTask,
} from '../store/tasks.js';
import '../css/task-components.css';
import '../css/task-form.css';

const selectedStatus = ref('all');
const selectedPriority = ref('all');
const formVisible = ref(false);
const editingId = ref(null);
const formAnchor = ref(null);
const feedback = ref('');
const feedbackAnchor = ref(null);
const saveError = ref('');
let formTrigger;

const allOption = { value: 'all', label: 'Усі' };
const statusOptions = [allOption, ...taskStatusOptions];
const priorityOptions = [allOption, ...taskPriorityOptions];

const editingTask = computed(() => taskState.tasks.find(task => task.id === editingId.value) ?? null);

const filteredTasks = computed(() => taskState.tasks.filter(task =>
  (selectedStatus.value === 'all' || task.status === selectedStatus.value) &&
  (selectedPriority.value === 'all' || task.priority === selectedPriority.value),
));

function handleStatusChange(payload) {
  setTaskStatus(payload);
}

function handlePriorityChange(payload) {
  setTaskPriority(payload);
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

async function saveTask(data) {
  const isEditing = editingId.value !== null;
  const saved = isEditing ? updateTask({ ...data, id: editingId.value }) : addTask(data);
  if (!saved) {
    saveError.value = 'Не вдалося зберегти завдання. Перевірте дані форми.';
    return;
  }

  closeForm();
  selectedStatus.value = 'all';
  selectedPriority.value = 'all';
  feedback.value = isEditing
    ? `Завдання «${saved.title}» оновлено.`
    : `Завдання «${saved.title}» створено.`;

  await nextTick();
  feedbackAnchor.value?.focus({ preventScroll: true });
  feedbackAnchor.value?.scrollIntoView({ block: 'start' });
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
          <p>Керуйте завданнями, статусами та пріоритетами.</p>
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
          :save-error="saveError"
          @save="saveTask"
          @cancel="cancelForm"
        />
      </section>

      <section class="tf3-filters" aria-label="Фільтри завдань">
        <div class="tf3-filter-group">
          <div class="tf3-filter-title">Фільтр за статусом</div>
          <div class="tf3-filter-buttons" role="group" aria-label="Фільтр за статусом">
            <button
              v-for="option in statusOptions"
              :key="option.value"
              type="button"
              class="tf3-filter-button"
              :class="{ 'is-active': selectedStatus === option.value }"
              :aria-pressed="selectedStatus === option.value"
              @click="selectedStatus = option.value"
            >
              {{ option.label }}
            </button>
          </div>
        </div>

        <div class="tf3-filter-group">
          <div class="tf3-filter-title">Фільтр за пріоритетом</div>
          <div class="tf3-filter-buttons" role="group" aria-label="Фільтр за пріоритетом">
            <button
              v-for="option in priorityOptions"
              :key="option.value"
              type="button"
              class="tf3-filter-button"
              :class="{ 'is-active': selectedPriority === option.value }"
              :aria-pressed="selectedPriority === option.value"
              @click="selectedPriority = option.value"
            >
              {{ option.label }}
            </button>
          </div>
        </div>
      </section>

      <section class="tf3-section">
        <div class="tf3-section-heading">
          <div>
            <div class="tf3-eyebrow">TASK LIST</div>
            <h2>Список завдань</h2>
          </div>
          <div class="tf3-counter" aria-live="polite">
            Знайдено: {{ filteredTasks.length }}
          </div>
        </div>

        <div v-if="filteredTasks.length" class="tf3-task-grid">
          <TaskCard
            v-for="task in filteredTasks"
            :key="task.id"
            :task="task"
            editable
            @status-change="handleStatusChange"
            @priority-change="handlePriorityChange"
            @edit="openForm"
          />
        </div>
        <div v-else class="tf3-empty" role="status">
          За обраними фільтрами завдань не знайдено.
        </div>
      </section>
    </div>

    <template #fixed>
      <AppTabbar active="tasks" />
    </template>
  </f7-page>
</template>
