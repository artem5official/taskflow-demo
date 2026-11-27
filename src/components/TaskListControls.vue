<script setup>
defineProps({
  search: { type: String, default: '' },
  status: { type: String, default: 'all' },
  priority: { type: String, default: 'all' },
  project: { type: String, default: 'all' },
  sort: { type: String, default: 'newest' },
  projects: { type: Array, required: true },
  statusOptions: { type: Array, required: true },
  priorityOptions: { type: Array, required: true },
});

const emit = defineEmits([
  'update:search', 'update:status', 'update:priority', 'update:project', 'update:sort', 'reset',
]);
</script>

<template>
  <section class="tf5-controls" aria-labelledby="task-list-controls-heading">
    <div class="tf5-controls-heading">
      <h2 id="task-list-controls-heading">Пошук і впорядкування</h2>
      <button type="button" class="tf4-button" @click="emit('reset')">Скинути фільтри</button>
    </div>

    <div class="tf5-controls-grid">
      <div class="tf5-control tf5-search">
        <label for="task-list-search">Пошук за назвою та описом</label>
        <input
          id="task-list-search"
          type="search"
          :value="search"
          placeholder="Наприклад, інтерфейс"
          @input="emit('update:search', $event.target.value)"
        />
      </div>

      <div class="tf5-control">
        <label for="task-list-status">Статус</label>
        <select id="task-list-status" :value="status" @change="emit('update:status', $event.target.value)">
          <option value="all">Усі статуси</option>
          <option v-for="option in statusOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </div>

      <div class="tf5-control">
        <label for="task-list-priority">Пріоритет</label>
        <select id="task-list-priority" :value="priority" @change="emit('update:priority', $event.target.value)">
          <option value="all">Усі пріоритети</option>
          <option v-for="option in priorityOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </div>

      <div class="tf5-control">
        <label for="task-list-project">Проєкт</label>
        <select id="task-list-project" :value="project" @change="emit('update:project', $event.target.value)">
          <option value="all">Усі проєкти</option>
          <option v-for="item in projects" :key="item.id" :value="item.id">{{ item.title }}</option>
        </select>
      </div>

      <div class="tf5-control">
        <label for="task-list-sort">Сортування</label>
        <select id="task-list-sort" :value="sort" @change="emit('update:sort', $event.target.value)">
          <option value="newest">Спочатку нові</option>
          <option value="title">За назвою (А–Я)</option>
          <option value="priority">За пріоритетом (високий перший)</option>
          <option value="dueDate">За терміном (найближчий перший)</option>
        </select>
      </div>
    </div>
  </section>
</template>
