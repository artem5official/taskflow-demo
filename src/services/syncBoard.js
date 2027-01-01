import { readBoard, settle } from './boardDb.js';
import { api, session } from './secureApi.js';

export async function syncBoard(owner) {
  const token = session.get();
  if (!token) return;
  await navigator.locks.request('taskflow-board-' + owner, async () => {
    if (session.get() !== token) return;
    const { pending } = await readBoard(owner);
    const decisions = [];

    for (const edit of pending) {
      if (edit.issue) continue;
      try {
        await api('/tasks/' + encodeURIComponent(edit.taskId) + '/status', 'PATCH', {
          status: edit.status,
          version: edit.version,
        }, token);
        decisions.push({ edit });
      } catch (error) {
        const issueStatus = error.status;
        if (issueStatus !== 409 && issueStatus !== 404) throw error;
        const issue = issueStatus === 409
          ? 'Статус змінився на іншому пристрої.'
          : 'Завдання більше недоступне.';
        decisions.push({ edit, issue, issueStatus });
      }
    }

    const rows = await api('/tasks', 'GET', undefined, token);
    const cards = rows.map(({ id, title, status, status_version }) => ({
      id, title, status, status_version,
    }));
    await settle(owner, decisions, cards);
  });
}
