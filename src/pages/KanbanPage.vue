<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { enqueue, readBoard, settle } from '../services/boardDb.js';
import { syncBoard } from '../services/syncBoard.js';
import { isStatusConflict } from '../services/statusConflict.js';

const props = defineProps({ owner: { type: String, required: true } });
const columns = [
  { status: 'todo', title: 'Нові', option: 'Нове' },
  { status: 'in_progress', title: 'У роботі', option: 'У роботі' },
  { status: 'done', title: 'Виконано', option: 'Виконано' },
];
const labels = Object.fromEntries(columns.map(column => [column.status, column.option]));
const board = ref({ cards: [], pending: [] });
const online = ref(navigator.onLine);
const busy = ref(false);
const error = ref('');
const pendingByCard = computed(() => new Map(board.value.pending.map(edit => [edit.taskId, edit])));
const issues = computed(() => board.value.pending.filter(edit => edit.issue));
const conflictCount = computed(() => board.value.pending.filter(isStatusConflict).length);
const cards = computed(() => board.value.cards.map(card => {
  const edit = pendingByCard.value.get(card.id);
  return {
    ...card,
    shownStatus: edit && !edit.issue ? edit.status : card.status,
    waiting: edit && !edit.issue,
  };
}));

async function refresh() {
  board.value = await readBoard(props.owner);
}

async function run(action) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await action();
  } catch (failure) {
    error.value = failure.name === 'ConstraintError'
      ? 'Ця картка вже має відкладену зміну.'
      : failure.message;
  } finally {
    try {
      await refresh();
    } catch (failure) {
      error.value = failure.message;
    }
    busy.value = false;
  }
}

async function sync() {
  await run(async () => {
    if (online.value) await syncBoard(props.owner);
  });
}

async function move(card, event) {
  const status = event.target.value;
  event.target.value = card.shownStatus;
  if (status === card.shownStatus || pendingByCard.value.has(card.id)) return;
  await run(async () => {
    await enqueue({
      owner: props.owner,
      taskId: card.id,
      title: card.title,
      status,
      version: card.status_version,
      operationId: crypto.randomUUID(),
    });
    await refresh();
    if (online.value) await syncBoard(props.owner);
  });
}

function connected() {
  online.value = true;
  void sync();
}

function disconnected() {
  online.value = false;
}

onMounted(() => {
  addEventListener('online', connected);
  addEventListener('offline', disconnected);
  void run(async () => {
    await refresh();
    if (online.value) {
      await syncBoard(props.owner);
    }
  });
});

onUnmounted(() => {
  removeEventListener('online', connected);
  removeEventListener('offline', disconnected);
});
</script>

<template>
  <section class="board" aria-labelledby="board-title">
    <div class="board-toolbar">
      <div>
        <h2 id="board-title">Kanban-дошка</h2>
        <p role="status">
          {{ online ? 'Онлайн' : 'Офлайн' }} · У черзі {{ board.pending.length }}
          · Конфліктів {{ conflictCount }}
        </p>
      </div>
      <button type="button" :disabled="busy || !online" @click="sync">
        {{ busy && online ? 'Синхронізація…' : 'Синхронізувати' }}
      </button>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <article v-for="edit in issues" :key="edit.operationId" class="board-issue">
      <strong>{{ edit.title }}</strong>
      <p>{{ edit.issue }} Ваш вибір — {{ labels[edit.status] }}.</p>
      <button type="button" :disabled="busy" @click="run(() => settle(owner, [{ edit }]))">
        {{ cards.some(card => card.id === edit.taskId) ? 'Прийняти стан сервера' : 'Прибрати намір' }}
      </button>
    </article>
    <div class="board-columns">
      <section v-for="column in columns" :key="column.status" class="board-column">
        <h3>{{ column.title }}</h3>
        <article v-for="card in cards.filter(item => item.shownStatus === column.status)"
          :key="card.id" class="board-card">
          <h4>{{ card.title }}</h4>
          <p>Версія {{ card.status_version }}<span v-if="card.waiting"> · <b>Очікує</b></span></p>
          <label>
            Статус
            <select :value="card.shownStatus" :disabled="busy || pendingByCard.has(card.id)"
              @change="move(card, $event)">
              <option v-for="choice in columns" :key="choice.status" :value="choice.status">
                {{ choice.option }}
              </option>
            </select>
          </label>
        </article>
      </section>
    </div>
    <p v-if="!cards.length && !busy" role="status">На дошці ще немає завдань.</p>
  </section>
</template>

<style scoped>
.board-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.8rem;
  margin-bottom: 1rem;
}
.board h2, .board h3, .board h4 { margin: 0; }
.board p { margin: 0.35rem 0; }
.board-columns { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.85rem; }
.board-column, .board-card, .board-issue {
  padding: 1rem;
  border: 1px solid var(--taskflow-nav-border);
  border-radius: 12px;
}
.board-column { min-height: 9rem; background: var(--taskflow-nav-surface); }
.board-card, .board-issue { margin-top: 0.7rem; background: var(--taskflow-page-bg, #101e30); }
.board-issue { margin-bottom: 1rem; border-color: #ae7e38; }
.board h4 { overflow-wrap: anywhere; }
.board-card b { color: #ffd479; }
.board-card label { display: grid; gap: 0.3rem; margin-top: 0.7rem; }
.board button, .board select {
  min-height: 42px;
  border: 1px solid #58748f;
  border-radius: 8px;
  background: #20344b;
  color: #edf4ff;
  font: inherit;
  padding: 0.4rem 0.65rem;
}
.board button:disabled, .board select:disabled { opacity: 0.67; }
@media (max-width: 620px) {
  .board-columns { grid-template-columns: minmax(0, 1fr); }
  .board-column { min-height: auto; }
}
</style>
