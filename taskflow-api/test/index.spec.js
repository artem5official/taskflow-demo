import { applyD1Migrations, env, SELF } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';

function request(path, method = 'GET', body, headers = {}) {
  return SELF.fetch('http://localhost/api' + path, {
    method,
    headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function data(path, status, method, body) {
  const response = await request(path, method, body);
  expect(response.status).toBe(status);
  return (await response.json()).data;
}

beforeAll(() => applyD1Migrations(env.DB, env.TEST_MIGRATIONS));

describe('TaskFlow D1', () => {
  it('checks the D1 connection', async () => {
    const response = await request('/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok', database: 'connected' });
  });

  it('stores projects and tasks, then clears the foreign key when deleting a project', async () => {
    const project = await data('/projects', 201, 'POST', { name: 'Навчальний проєкт' });
    expect(await data('/projects/' + project.id, 200)).toEqual(project);
    const editedProject = await data('/projects/' + project.id, 200, 'PUT', { name: 'Оновлений проєкт' });
    expect(editedProject.name).toBe('Оновлений проєкт');

    const task = await data('/tasks', 201, 'POST', { title: 'Виконати роботу', projectId: project.id });
    expect(task).toMatchObject({ projectId: project.id, status: 'todo', priority: 'medium' });
    const updated = await data('/tasks/' + task.id, 200, 'PUT', {
      title: task.title, projectId: project.id, status: 'done', priority: 'high',
    });
    expect(updated).toMatchObject({ status: 'done', priority: 'high', createdAt: task.createdAt });

    const deleted = await request('/projects/' + project.id, 'DELETE');
    expect(deleted.status).toBe(204);
    expect(await deleted.text()).toBe('');
    expect(await data('/tasks/' + task.id, 200)).toMatchObject({ projectId: null });
    expect((await request('/tasks/' + task.id, 'DELETE')).status).toBe(204);
    expect((await request('/tasks/' + task.id)).status).toBe(404);
  });

  it.each([
    [{ title: '   ' }, 'title: invalid length'],
    [{ title: 'Task', status: 'invalid' }, 'Invalid status'],
    [{ title: 'Task', priority: 'invalid' }, 'Invalid priority'],
    [{ title: 'Task', projectId: 'missing' }, 'Project not found'],
  ])('rejects invalid task %j', async (body, message) => {
    const response = await request('/tasks', 'POST', body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: message });
  });

  it('filters by status and finds literal text in titles', async () => {
    const match = await data('/tasks', 201, 'POST', { title: 'Progress 100% ready', status: 'done' });
    const other = await data('/tasks', 201, 'POST', { title: 'Progress 100x ready' });
    try {
      const filtered = await data('/tasks?status=done&q=Progress', 200);
      expect(filtered.map(t => t.id)).toEqual([match.id]);
      expect((await data('/tasks?q=%25', 200)).map(t => t.id)).toEqual([match.id]);
      expect((await request('/tasks?status=invalid')).status).toBe(400);
    } finally {
      await request('/tasks/' + match.id, 'DELETE');
      await request('/tasks/' + other.id, 'DELETE');
    }
  });

  it('supports preflight and rejects an unrelated origin', async () => {
    const origin = 'http://localhost:5173';
    const response = await request('/tasks', 'OPTIONS', undefined, { Origin: origin });
    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('PUT');
    expect((await request('/tasks', 'GET', undefined, { Origin: 'https://example.com' })).status).toBe(403);
  });

  it('reports malformed JSON, bad content types and unsupported methods', async () => {
    const invalidJson = await SELF.fetch('http://localhost/api/tasks', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{',
    });
    expect(invalidJson.status).toBe(400);
    expect(await invalidJson.json()).toEqual({ error: 'Invalid JSON' });
    expect((await request('/tasks', 'POST', { title: 'Task' }, { 'Content-Type': 'text/plain' })).status).toBe(415);
    const unsupported = await request('/tasks', 'DELETE');
    expect(unsupported.status).toBe(405);
    expect(unsupported.headers.get('Allow')).toBe('GET, POST, OPTIONS');
  });
});
