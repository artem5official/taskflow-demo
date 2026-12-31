import { HttpError, json, readBody } from './http.js';

const statuses = new Set(['todo', 'in_progress', 'done']);

export async function statusRoute(request, db, id, owner) {
  if (request.method !== 'PATCH') {
    return json({ error: 'Method not allowed' }, 405, { Allow: 'PATCH' });
  }
  const { status, version } = await readBody(request);
  if (!statuses.has(status) || !Number.isSafeInteger(version) || version < 0) {
    throw new HttpError(400, 'Invalid status or version');
  }

  const result = await db.prepare(
    'UPDATE tasks SET status = ?, updatedAt = ? '
    + 'WHERE id = ? AND owner_id = ? AND status_version = ? AND status <> ?',
  ).bind(status, new Date().toISOString(), id, owner, version, status).run();
  if (result.meta.changes) return json({ ok: true });

  const task = await db.prepare('SELECT status FROM tasks WHERE id = ? AND owner_id = ?')
    .bind(id, owner).first();
  if (!task) throw new HttpError(404, 'Task not found');
  if (task.status === status) return json({ ok: true });
  throw new HttpError(409, 'Status changed on the server');
}
