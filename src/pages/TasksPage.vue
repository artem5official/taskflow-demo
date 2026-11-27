<script setup>
import { computed, nextTick, ref } from 'vue';
import AppTabbar from '../components/AppTabbar.vue';
import TaskCard from '../components/TaskCard.vue';
import TaskForm from '../components/TaskForm.vue';
import TaskListControls from '../components/TaskListControls.vue';
import {
  addTask,
  deleteTask,
  setTaskPriority,
  setTaskStatus,
  taskState,
  updateTask,
} from '../store/tasks.js';
import '../css/task-components.css';
import '../css/task-form.css';
import '../css/task-list.css';

const searchText = ref('');
const selectedStatus = ref('all');
const selectedPriority = ref('all');
const sortOrder = ref('newest');
const formVisible = ref(false);
const editingId = ref(null);
const formAnchor = ref(null);
const feedback = ref('');
const feedbackAnchor = ref(null);
const saveError = ref('');
const deleteDialog = ref(null);
const pendingDeletion = ref(null);
let formTrigger;

const priorityRank = { high: 0, medium: 1, low: 2 };
const ukrainianCollator = new Intl.Collator('uk-UA');
const newestFirst = (a, b) => b.id - a.id;
const taskComparators = {
  newest: newestFirst,
  title: (a, b) => ukrainianCollator.compare(a.title, b.title) || a.id - b.id,
  priority: (a, b) => priorityRank[a.priority] - priorityRank[b.priority] || newestFirst(a, b),
  dueDate: (a, b) => {
    if (!a.dueDate && b.dueDate) return 1;
    if (a.dueDate && !b.dueDate) return -1;
    return (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || newestFirst(a, b);
  },
};

const editingTask = computed(() => taskState.tasks.find(task => task.id === editingId.value) ?? null);

const visibleTasks = computed(() => {
  const term = searchText.value.trim().toLocaleLowerCase('uk-UA');
  const matchingTasks = taskState.tasks.filter(task => {
    const text = `${task.title} ${task.description ?? ''}`.toLocaleLowerCase('uk-UA');
    const matchesStatus = selectedStatus.value === 'all' || task.status === selectedStatus.value;
    const matchesPriority = selectedPriority.value === 'all' || task.priority === selectedPriority.value;
    return text.includes(term) && matchesStatus && matchesPriority;
  });
  return matchingTasks.sort(taskComparators[sortOrder.value] ?? newestFirst);
});

function resetFilters() {
  searchText.value = '';
  selectedStatus.value = 'all';
  selectedPriority.value = 'all';
  sortOrder.value = 'newest';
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
  const saved = isEditing ? updateTask({ ...data, id: editingId.value }) : addTask(data);
  if (!saved) {
    saveError.value = 'Не вдалося зберегти завдання. Перевірте дані форми.';
    return;
  }

  closeForm();
  if (!isEditing) resetFilters();
  await announce(isEditing
    ? `Завдання «${saved.title}» оновлено.`
    : `Завдання «${saved.title}» створено.`);
}

async function requestDeletion(id) {
  const task = taskState.tasks.find(item => item.id === id);
  if (!task) return;

  pendingDeletion.value = task;
  await nextTick();
  deleteDialog.value?.showModal();
}

async function confirmDeletion() {
  const task = pendingDeletion.value;
  deleteDialog.value?.close();
  if (!task || !deleteTask(task.id)) return;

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

      <TaskListControls
        v-model:search="searchText"
        v-model:status="selectedStatus"
        v-model:priority="selectedPriority"
        v-model:sort="sortOrder"
        @reset="resetFilters"
      />

      <section class="tf3-section">
        <div class="tf3-section-heading">
          <div>
            <div class="tf3-eyebrow">TASK LIST</div>
            <h2>Список завдань</h2>
          </div>
          <div class="tf3-counter" aria-live="polite">
            Показано: {{ visibleTasks.length }} із {{ taskState.tasks.length }}
          </div>
        </div>

        <div v-if="visibleTasks.length" class="tf3-task-grid">
          <TaskCard
            v-for="task in visibleTasks"
            :key="task.id"
            :task="task"
            editable
            @status-change="setTaskStatus"
            @priority-change="setTaskPriority"
            @edit="openForm"
            @delete="requestDeletion"
          />
        </div>
        <div v-else class="tf3-empty tf5-empty">
          <template v-if="taskState.tasks.length">
            <p>За поточними умовами завдань не знайдено.</p>
            <button type="button" class="tf4-button" @click="resetFilters">Показати всі завдання</button>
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
