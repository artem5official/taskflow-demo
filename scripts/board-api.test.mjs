import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';

const origin = process.env.TASKFLOW_TEST_URL ?? 'http://127.0.0.1:8787';

async function request(route, expected, { method = 'GET', token, body } = {}) {
  const response = await fetch(origin + '/api' + route, {
    method,
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  assert.equal(response.status, expected, method + ' ' + route);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  return response.json();
}

test('Kanban API against the running Worker and D1', async t => {
  assert.deepEqual(await request('/health', 200), { ok: true });
  async function account() {
    const { token } = await request('/auth/register', 201, {
      method: 'POST',
      body: { email: 'board-' + randomUUID() + '@example.test', password: randomUUID() },
    });
    t.after(() => request('/auth/logout', 200, { method: 'POST', token }));
    return token;
  }
  const owner = await account();
  const other = await account();
  const created = await request('/tasks', 201, {
    method: 'POST', token: owner, body: { title: 'Перевірити мобільну версію' },
  });
  const path = '/tasks/' + created.id;
  const read = () => request(path, 200, { token: owner });
  const patch = (status, version, expected, token = owner) => request(path + '/status', expected, {
    method: 'PATCH', token, body: { status, version },
  });
  function revision(task, status, version) {
    assert.equal(task.status, status);
    assert.equal(task.status_version, version);
  }
  try {
    await t.test('нова картка має todo і версію 0', async () => {
      revision(created, 'todo', 0);
      revision(await read(), 'todo', 0);
    });
    await t.test('перехід і повтор запиту з тією самою початковою версією', async () => {
      await patch('in_progress', 0, 200);
      revision(await read(), 'in_progress', 1);
      await patch('in_progress', 0, 200);
      revision(await read(), 'in_progress', 1);
    });
    await t.test('конфлікт версій повертає 409 і зберігає фактичний стан', async () => {
      await patch('done', 0, 409);
      revision(await read(), 'in_progress', 1);
    });
    await t.test('валідація й окремі списки власників', async () => {
      await patch('invalid', 1, 400);
      assert.deepEqual(await request('/tasks', 200, { token: other }), []);
      await patch('done', 1, 404, other);
      revision(await read(), 'in_progress', 1);
    });
    await t.test('звичайне редагування збільшує версію лише при зміні статусу', async () => {
      const put = body => request(path, 200, { method: 'PUT', token: owner, body });
      revision(await put({ ...created, description: 'QA', status: 'in_progress' }), 'in_progress', 1);
      revision(await put({ ...created, status: 'done' }), 'done', 2);
      revision(await read(), 'done', 2);
    });
  } finally {
    await request(path, 200, { method: 'DELETE', token: owner });
  }
  await t.test('видалена картка повертає 404 при синхронізації', () => patch('todo', 2, 404));
});
