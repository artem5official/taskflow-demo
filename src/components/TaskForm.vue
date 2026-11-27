<script setup>
import { computed, nextTick, reactive, ref } from 'vue';
import PriorityBadge from './PriorityBadge.vue';
import StatusBadge from './StatusBadge.vue';
import { taskPriorityOptions, taskStatusOptions, taskTextLimits, validateTaskData } from '../store/tasks.js';

const props = defineProps({
  task: { type: Object, default: null },
  projects: { type: Array, required: true },
  defaultProject: { type: String, required: true },
  saveError: { type: String, default: '' },
});
const emit = defineEmits(['save', 'cancel']);

const form = reactive({
  title: props.task?.title ?? '',
  description: props.task?.description ?? '',
  status: props.task?.status ?? 'todo',
  priority: props.task?.priority ?? 'medium',
  projectId: props.task?.projectId ?? props.defaultProject,
  dueDate: props.task?.dueDate ?? '',
});
const isEditing = computed(() => props.task !== null);
const formElement = ref(null);
const showErrors = ref(false);
const validation = computed(() => {
  const result = validateTaskData(form);
  if (!props.projects.some(project => project.id === form.projectId)) {
    result.errors.projectId = 'Оберіть наявний проєкт.';
  }
  return result;
});
const errors = computed(() => showErrors.value ? validation.value.errors : {});

async function submitForm() {
  showErrors.value = true;
  if (Object.keys(errors.value).length) {
    await nextTick();
    formElement.value?.querySelector('[aria-invalid="true"]')?.focus();
    return;
  }

  emit('save', validation.value.task);
}
</script>

<template>
  <div class="tf4-form-panel">
    <div class="tf4-form-heading">
      <h2 id="task-form-heading">{{ isEditing ? 'Редагування завдання' : 'Нове завдання' }}</h2>
      <button type="button" class="tf4-button" @click="emit('cancel')">Закрити</button>
    </div>

    <form ref="formElement" class="tf4-form" novalidate @submit.prevent="submitForm">
      <div class="tf4-field tf4-field--wide">
        <label for="task-form-title">Назва завдання *</label>
        <input
          id="task-form-title"
          v-model.trim="form.title"
          type="text"
          placeholder="Наприклад, підготувати презентацію"
          :maxlength="taskTextLimits.titleMax"
          :aria-invalid="Boolean(errors.title)"
          :aria-describedby="errors.title ? 'task-title-hint task-title-error' : 'task-title-hint'"
          required
        />
        <div id="task-title-hint" class="tf4-field-hint">
          <span>Від {{ taskTextLimits.titleMin }} до {{ taskTextLimits.titleMax }} символів.</span>
          <span>{{ form.title.length }}/{{ taskTextLimits.titleMax }}</span>
        </div>
        <p v-if="errors.title" id="task-title-error" class="tf4-error">{{ errors.title }}</p>
      </div>

      <div class="tf4-field tf4-field--wide">
        <label for="task-form-description">Опис</label>
        <textarea
          id="task-form-description"
          v-model.trim="form.description"
          rows="2"
          placeholder="Що потрібно зробити?"
          :maxlength="taskTextLimits.descriptionMax"
          :aria-invalid="Boolean(errors.description)"
          :aria-describedby="errors.description ? 'task-description-hint task-description-error' : 'task-description-hint'"
        ></textarea>
        <div id="task-description-hint" class="tf4-field-hint">
          <span>Необов’язкове поле.</span>
          <span>{{ form.description.length }}/{{ taskTextLimits.descriptionMax }}</span>
        </div>
        <p v-if="errors.description" id="task-description-error" class="tf4-error">{{ errors.description }}</p>
      </div>

      <div class="tf4-field">
        <label for="task-form-status">Статус *</label>
        <select
          id="task-form-status"
          v-model="form.status"
          :aria-invalid="Boolean(errors.status)"
          :aria-describedby="errors.status ? 'task-status-error' : undefined"
          required
        >
          <option v-for="option in taskStatusOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
        <p v-if="errors.status" id="task-status-error" class="tf4-error">{{ errors.status }}</p>
      </div>

      <div class="tf4-field">
        <label for="task-form-priority">Пріоритет *</label>
        <select
          id="task-form-priority"
          v-model="form.priority"
          :aria-invalid="Boolean(errors.priority)"
          :aria-describedby="errors.priority ? 'task-priority-error' : undefined"
          required
        >
          <option v-for="option in taskPriorityOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
        <p v-if="errors.priority" id="task-priority-error" class="tf4-error">{{ errors.priority }}</p>
      </div>

      <div class="tf4-field">
        <label for="task-form-project">Проєкт *</label>
        <select
          id="task-form-project"
          v-model="form.projectId"
          :aria-invalid="Boolean(errors.projectId)"
          :aria-describedby="errors.projectId ? 'task-project-error' : undefined"
          required
        >
          <option v-for="project in projects" :key="project.id" :value="project.id">
            {{ project.title }}
          </option>
        </select>
        <p v-if="errors.projectId" id="task-project-error" class="tf4-error">{{ errors.projectId }}</p>
      </div>

      <div class="tf4-field">
        <label for="task-form-date">Дата завершення</label>
        <input
          id="task-form-date"
          v-model="form.dueDate"
          type="date"
          :aria-invalid="Boolean(errors.dueDate)"
          :aria-describedby="errors.dueDate ? 'task-date-error' : undefined"
        />
        <p v-if="errors.dueDate" id="task-date-error" class="tf4-error">{{ errors.dueDate }}</p>
      </div>

      <div class="tf4-preview tf4-field--wide" aria-live="polite">
        <strong>Попередній перегляд</strong>
        <p>{{ form.title || 'Назва нового завдання' }}</p>
        <div class="tf4-preview-badges">
          <StatusBadge :status="form.status" />
          <PriorityBadge :priority="form.priority" />
        </div>
      </div>

      <p v-if="saveError" class="tf4-error tf4-field--wide" role="alert">{{ saveError }}</p>

      <div class="tf4-form-actions tf4-field--wide">
        <button type="submit" class="tf4-button tf4-button--primary">
          {{ isEditing ? 'Зберегти зміни' : 'Створити завдання' }}
        </button>
        <button type="button" class="tf4-button" @click="emit('cancel')">Скасувати</button>
      </div>
    </form>
  </div>
</template>
