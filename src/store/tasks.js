import { reactive } from 'vue';
import initialTasks from '../data/tasks.js';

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

export const taskState = reactive({
  tasks: initialTasks.map(task => ({ ...task })),
});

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
  const { title, description, status, priority, dueDate = '' } = data ?? {};
  const task = { title: trimInput(title), description: trimInput(description), status, priority, dueDate };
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

export function addTask(data) {
  const { task, errors } = validateTaskData(data);
  if (Object.keys(errors).length) return null;

  const nextId = taskState.tasks.reduce((highest, item) => Math.max(highest, item.id), 0) + 1;
  const newTask = { id: nextId, ...task };
  taskState.tasks.push(newTask);
  return newTask;
}

export function updateTask(data) {
  const { task: changes, errors } = validateTaskData(data);
  if (Object.keys(errors).length) return null;

  const task = taskState.tasks.find(item => item.id === data.id);
  if (!task) return null;

  Object.assign(task, changes);
  return task;
}

export function setTaskStatus({ id, status }) {
  if (!allowedStatuses.includes(status)) return;
  const task = taskState.tasks.find(item => item.id === id);
  if (task) task.status = status;
}

export function setTaskPriority({ id, priority }) {
  if (!allowedPriorities.includes(priority)) return;
  const task = taskState.tasks.find(item => item.id === id);
  if (task) task.priority = priority;
}

export function deleteTask(id) {
  const index = taskState.tasks.findIndex(task => task.id === id);
  if (index === -1) return false;

  taskState.tasks.splice(index, 1);
  return true;
}
