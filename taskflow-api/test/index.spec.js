import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

const apiUrl = 'http://localhost:8787';
const origin = 'http://localhost:5173';

function request(path, options) {
  return SELF.fetch(`${apiUrl}${path}`, options);
}

function validate(body) {
  return request('/api/tasks/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
}

describe('TaskFlow REST API', () => {
  it.each([
    ['/api/health', 200, { status: 'ok', service: 'taskflow-api' }],
    ['/api/tasks', 200, { total: 3 }],
    ['/api/tasks?status=done', 200, { total: 1, data: [{ status: 'done' }] }],
    ['/api/tasks?q=kanban', 200, { total: 1, data: [{ id: 2 }] }],
    ['/api/tasks/1', 200, { data: { id: 1 } }],
    ['/api/tasks/999', 404, { error: 'Not Found' }],
    ['/api/unknown', 404, { error: 'Not Found' }],
    ['/api/tasks?status=invalid', 422, { fields: { status: expect.any(String) } }],
  ])('GET %s returns %s', async (path, status, payload) => {
    const response = await request(path);

    expect(response.status).toBe(status);
    expect(response.headers.get('Content-Type')).toBe('application/json; charset=utf-8');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toMatchObject(payload);
  });

  it('normalizes a valid task without adding it to the list', async () => {
    const response = await validate(JSON.stringify({ title: '  Перевірити API  ' }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      valid: true,
      normalized: { title: 'Перевірити API', description: '', status: 'todo', priority: 'medium' },
    });
    expect(await (await request('/api/tasks')).json()).toMatchObject({ total: 3 });
  });

  it.each([
    ['title', '   '],
    ['title', 'а'.repeat(121)],
    ['description', 'а'.repeat(501)],
    ['status', 'invalid'],
    ['priority', 'urgent'],
  ])('reports a validation error for %s', async (field, value) => {
    const response = await validate(JSON.stringify({ title: 'Перевірити API', [field]: value }));

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ fields: { [field]: expect.any(String) } });
  });

  it.each(['{', '[]'])('rejects an invalid JSON body: %s', async (body) => {
    const response = await validate(body);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: 'Bad Request' });
  });

  it('rejects DELETE on the task list', async () => {
    const response = await request('/api/tasks', { method: 'DELETE' });

    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('GET, OPTIONS');
  });

  it('allows a JSON POST preflight from the Vite client', async () => {
    const response = await request('/api/tasks/validate', {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
      },
    });

    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    expect(response.headers.get('Access-Control-Allow-Headers')).toBe('Content-Type');
    expect(await response.text()).toBe('');
  });
});
