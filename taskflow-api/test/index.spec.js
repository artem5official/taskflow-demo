import { createHash } from 'node:crypto';
import { applyD1Migrations, env, SELF } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';

const password = 'Local-Test-Only-2026!';
const tokenDigest = token => createHash('sha256').update(token).digest('hex');

async function request(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await SELF.fetch('http://localhost/api' + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  return { status: response.status, data: await response.json() };
}

async function register(email) {
  const response = await request('/auth/register', { method: 'POST', body: { email, password } });
  expect(response.status).toBe(201);
  return response.data;
}

beforeAll(async () => {
  const [initial, auth] = env.TEST_MIGRATIONS;
  await applyD1Migrations(env.DB, [initial]);
  await env.DB.prepare(
    "INSERT INTO projects (id, name, createdAt, updatedAt) VALUES ('legacy', 'Old project', '2026-12-01', '2026-12-01')",
  ).run();
  await applyD1Migrations(env.DB, [auth]);
});

describe('TaskFlow: authentication', () => {
  let owner;

  beforeAll(async () => {
    owner = await register('owner@example.test');
  });

  it('stores secrets only as derived values and keeps legacy rows unowned', async () => {
    const user = await env.DB.prepare('SELECT salt, password_hash FROM users WHERE id = ?')
      .bind(owner.user.id).first();
    const session = await env.DB.prepare('SELECT token_hash, expires_at FROM sessions WHERE user_id = ?')
      .bind(owner.user.id).first();
    expect(user.salt).toMatch(/^[a-f0-9]{32}$/);
    expect(user.password_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(user.password_hash).not.toBe(password);
    expect(session.token_hash).toBe(tokenDigest(owner.token));
    expect(session.token_hash).not.toBe(owner.token);
    expect(session.expires_at - Math.floor(Date.now() / 1000)).toBeGreaterThan(7 * 3600);
    expect((await env.DB.prepare("SELECT owner_id FROM projects WHERE id = 'legacy'").first()).owner_id).toBeNull();
    expect(await request('/projects', { token: owner.token })).toEqual({ status: 200, data: [] });
  });

  it('normalizes email, rejects duplicate registration and validates login credentials', async () => {
    const duplicate = await request('/auth/register', {
      method: 'POST', body: { email: ' OWNER@example.test ', password },
    });
    expect(duplicate.status).toBe(409);
    const wrong = await request('/auth/login', {
      method: 'POST', body: { email: owner.user.email, password: 'wrong' },
    });
    const unknown = await request('/auth/login', {
      method: 'POST', body: { email: 'unknown@example.test', password },
    });
    expect(wrong).toEqual({ status: 401, data: { error: 'Invalid credentials' } });
    expect(unknown).toEqual(wrong);
    const login = await request('/auth/login', { method: 'POST', body: { email: owner.user.email, password } });
    expect(login.status).toBe(200);
    expect(login.data.token).not.toBe(owner.token);
    expect(await request('/auth/me', { token: login.data.token })).toEqual({ status: 200, data: owner.user });
  });

  it('requires a real session for all private requests', async () => {
    expect((await request('/tasks')).status).toBe(401);
    expect((await request('/projects', { token: 'a'.repeat(64) })).status).toBe(401);
    expect((await request('/tasks/legacy', { method: 'DELETE' })).status).toBe(401);
  });

  it('revokes logout tokens and rejects expired sessions', async () => {
    const user = await register('sessions@example.test');
    expect(await request('/auth/logout', { method: 'POST', token: user.token })).toEqual({
      status: 200, data: { ok: true },
    });
    expect((await request('/auth/me', { token: user.token })).status).toBe(401);
    const login = await request('/auth/login', { method: 'POST', body: { email: user.user.email, password } });
    await env.DB.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?')
      .bind(1, tokenDigest(login.data.token)).run();
    expect((await request('/auth/me', { token: login.data.token })).status).toBe(401);
  });

  it('isolates private records, links and protected filters by owner', async () => {
    const a = await register('a@example.test');
    const b = await register('b@example.test');
    const project = await request('/projects', { method: 'POST', token: a.token, body: {
      name: 'Project A', owner_id: b.user.id,
    } });
    expect(project.status).toBe(201);
    expect(project.data.owner_id).toBe(a.user.id);
    const projectPath = '/projects/' + project.data.id;
    const task = await request('/tasks', { method: 'POST', token: a.token, body: {
      title: 'Task A', project_id: project.data.id, owner_id: b.user.id, status: 'done',
    } });
    expect(task.status).toBe(201);
    expect(task.data.owner_id).toBe(a.user.id);
    expect(task.data.projectId).toBe(project.data.id);
    const taskPath = '/tasks/' + task.data.id;
    expect((await request('/tasks?status=done&q=Task', { token: a.token })).data).toEqual([task.data]);
    expect((await request('/tasks?status=done&q=Task', { token: b.token })).data).toEqual([]);
    expect((await request('/projects', { token: b.token })).data).toEqual([]);
    for (const path of [taskPath, projectPath]) {
      for (const method of ['GET', 'PUT', 'DELETE']) {
        const options = { method, token: b.token };
        if (method === 'PUT') options.body = { title: 'Another title', name: 'Another project' };
        expect((await request(path, options)).status).toBe(404);
      }
    }
    expect((await request('/tasks', { method: 'POST', token: b.token, body: {
      title: 'Task B', projectId: project.data.id,
    } })).status).toBe(404);
    expect((await request(taskPath, { method: 'PUT', token: a.token, body: {
      title: 'Updated Task A', priority: 'high', projectId: project.data.id,
    } })).data.priority).toBe('high');
    expect((await request(projectPath, { method: 'DELETE', token: a.token })).status).toBe(409);
    expect((await request(taskPath, { method: 'DELETE', token: a.token })).status).toBe(200);
    expect((await request(projectPath, { method: 'DELETE', token: a.token })).status).toBe(200);
  });
});
