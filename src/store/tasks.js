import { defineStore } from 'pinia';
import initialTasks from '../data/tasks.js';
import { defaultProjectId, useProjectsStore } from './projects.js';

export const taskStatusOptions = [
  { value: 'todo', label: 'Заплановано' },
  { value: 'progress', label: 'У роботі' },
  { value: 'done', label: 'Виконано' },
];
export const taskPriorityOptions = [
  { value: 'low', label: 'Низький' },
  { value: 'medium', label: 'Середній' },
  { value: 'high', label: 'Високий' },
];
export const taskTextLimits = { titleMin: 3, titleMax: 80, descriptionMax: 500 };

const allowedStatuses = taskStatusOptions.map(option => option.value);
const allowedPriorities = taskPriorityOptions.map(option => option.value);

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
const defaultFilters = {
  searchText: '',
  selectedStatus: 'all',
  selectedPriority: 'all',
  selectedProject: 'all',
  sortOrder: 'newest',
};

function trimInput(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isValidDueDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateTaskData(data) {
  const { title, description, status, priority, dueDate = '', projectId = defaultProjectId } = data ?? {};
  const task = {
    title: trimInput(title),
    description: trimInput(description),
    status,
    priority,
    dueDate,
    projectId,
  };
  const errors = {};

  if (!task.title) {
    errors.title = 'Вкажіть назву завдання.';
  } else if (task.title.length < taskTextLimits.titleMin) {
    errors.title = `Назва має містити щонайменше ${taskTextLimits.titleMin} символи.`;
  } else if (task.title.length > taskTextLimits.titleMax) {
    errors.title = `Максимальна довжина назви — ${taskTextLimits.titleMax} символів.`;
  }

  if (task.description.length > taskTextLimits.descriptionMax) {
    errors.description = `Опис не повинен перевищувати ${taskTextLimits.descriptionMax} символів.`;
  }
  if (!allowedStatuses.includes(status)) errors.status = 'Оберіть коректний статус.';
  if (!allowedPriorities.includes(priority)) errors.priority = 'Оберіть коректний пріоритет.';
  if (dueDate !== '' && !isValidDueDate(dueDate)) errors.dueDate = 'Укажіть коректну дату завершення.';

  return { task, errors };
}

function getValidTask(data) {
  const { task, errors } = validateTaskData(data);
  if (Object.keys(errors).length) return null;

  const projectStore = useProjectsStore();
  if (!projectStore.projects.some(project => project.id === task.projectId)) {
    task.projectId = defaultProjectId;
  }
  return task;
}

export const useTasksStore = defineStore('tasks', {
  state: () => ({
    tasks: initialTasks.map(task => ({ ...task, projectId: task.projectId ?? defaultProjectId })),
    ...defaultFilters,
  }),

  getters: {
    totalTasks: state => state.tasks.length,
    completedTasks: state => state.tasks.filter(task => task.status === 'done').length,
    progressTasks: state => state.tasks.filter(task => task.status === 'progress').length,
    activeTasks: state => state.tasks
      .filter(task => task.status !== 'done')
      .sort(taskComparators.priority)
      .slice(0, 3),
    visibleTasks: state => {
      const term = state.searchText.trim().toLocaleLowerCase('uk-UA');
      const matchingTasks = state.tasks.filter(task => {
        const text = `${task.title} ${task.description ?? ''}`.toLocaleLowerCase('uk-UA');
        const matchesStatus = state.selectedStatus === 'all' || task.status === state.selectedStatus;
        const matchesPriority = state.selectedPriority === 'all' || task.priority === state.selectedPriority;
        const matchesProject = state.selectedProject === 'all' || task.projectId === state.selectedProject;
        return text.includes(term) && matchesStatus && matchesPriority && matchesProject;
      });
      return matchingTasks.sort(taskComparators[state.sortOrder] ?? newestFirst);
    },
  },

  actions: {
    addTask(data) {
      const task = getValidTask(data);
      if (!task) return null;

      const nextId = this.tasks.reduce((highest, item) => Math.max(highest, item.id), 0) + 1;
      const newTask = { id: nextId, ...task };
      this.tasks.push(newTask);
      return newTask;
    },

    updateTask(data) {
      const task = this.tasks.find(item => item.id === data?.id);
      if (!task) return null;

      const changes = getValidTask(data);
      if (!changes) return null;

      Object.assign(task, changes);
      return task;
    },

    setTaskStatus({ id, status }) {
      if (!allowedStatuses.includes(status)) return;
      const task = this.tasks.find(item => item.id === id);
      if (task) task.status = status;
    },

    setTaskPriority({ id, priority }) {
      if (!allowedPriorities.includes(priority)) return;
      const task = this.tasks.find(item => item.id === id);
      if (task) task.priority = priority;
    },

    deleteTask(id) {
      const index = this.tasks.findIndex(task => task.id === id);
      if (index === -1) return false;
      this.tasks.splice(index, 1);
      return true;
    },

    resetFilters() {
      this.$patch(defaultFilters);
    },
  },
});
