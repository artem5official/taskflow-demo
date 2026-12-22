import { reactive } from 'vue';
import { useProjectsStore } from '../store/projects.js';
import { useTasksStore } from '../store/tasks.js';
import { loadSnapshot, writeSnapshot } from './database.js';

export const persistenceState = reactive({
  status: 'loading',
  error: '',
  canRetry: false,
});

let savePending;

export function retrySave() {
  if (persistenceState.canRetry) void savePending();
}

export async function initializePersistence(pinia) {
  const taskStore = useTasksStore(pinia);
  const projectStore = useProjectsStore(pinia);
  const serializeSnapshot = () => JSON.stringify({
    tasks: taskStore.tasks,
    projects: projectStore.projects,
    nextProjectId: projectStore.nextProjectId,
  });

  try {
    const { tasks, projects, nextProjectId } = await loadSnapshot(JSON.parse(serializeSnapshot()));
    // IndexedDB sorts string keys alphabetically. Keep the catalogue in creation order.
    const defaultOrder = new Map(projectStore.projects.map(({ id }, index) => [id, index]));
    const sequence = id => Number(/^project-(\d+)$/.exec(id)?.[1]) || 0;
    const order = id => defaultOrder.get(id) ?? defaultOrder.size + sequence(id);
    projects.sort((a, b) => order(a.id) - order(b.id));
    const nextAvailableId = projects.reduce((next, project) => Math.max(next, sequence(project.id) + 1), 1);

    projectStore.$patch({
      projects,
      nextProjectId: Number.isSafeInteger(nextProjectId) ? Math.max(nextProjectId, nextAvailableId) : nextAvailableId,
    });
    taskStore.$patch({ tasks });
    persistenceState.status = 'saved';
  } catch (error) {
    console.error('TaskFlow: не вдалося завантажити IndexedDB.', error);
    persistenceState.status = 'error';
    persistenceState.error = 'Локальні дані недоступні. Цей сеанс працює з тимчасовими даними.';
    return;
  }

  let saved = serializeSnapshot();
  let pending = saved;
  let writing = false;
  let scheduled = false;

  savePending = async () => {
    if (writing) return;
    writing = true;
    persistenceState.status = 'saving';
    persistenceState.error = '';
    persistenceState.canRetry = false;

    try {
      while (pending !== saved) {
        const snapshot = pending;
        await writeSnapshot(JSON.parse(snapshot));
        saved = snapshot;
      }
      persistenceState.status = 'saved';
    } catch (error) {
      console.error('TaskFlow: не вдалося зберегти зміни.', error);
      persistenceState.status = 'error';
      persistenceState.error = 'Не вдалося зберегти зміни. Вони поки що залишаються в пам’яті.';
      persistenceState.canRetry = true;
    } finally {
      writing = false;
    }
  };

  function onStoreChanged() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      const snapshot = serializeSnapshot();
      if (snapshot === pending) return;
      pending = snapshot;
      void savePending();
    });
  }

  taskStore.$subscribe(onStoreChanged, { detached: true, flush: 'sync' });
  projectStore.$subscribe(onStoreChanged, { detached: true, flush: 'sync' });
}
