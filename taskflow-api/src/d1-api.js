const localOrigins = new Set(['http://localhost:5173', 'http://127.0.0.1:5173']);
const statuses = new Set(['todo', 'in_progress', 'done']);
const priorities = new Set(['low', 'medium', 'high']);
const resources = {
  projects: ['name', 'description'],
  tasks: ['title', 'description', 'status', 'priority', 'projectId'],
};

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function textField(value, name, max, required = false) {
  if (typeof value !== 'string') {
    throw new ApiError(400, name + ': expected string');
  }
  const text = value.trim();
  if ((required && !text) || text.length > max) {
    throw new ApiError(400, name + ': invalid length');
  }
  return text;
}

async function readBody(request) {
  const type = request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') {
    throw new ApiError(415, 'Expected application/json');
  }
  let body;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, 'Invalid JSON');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'Expected JSON object');
  }
  return body;
}

async function validate(db, resource, input) {
  const description = textField(input.description ?? '', 'description', 2000);
  if (resource === 'projects') {
    return { name: textField(input.name, 'name', 100, true), description };
  }

  const title = textField(input.title, 'title', 150, true);
  const status = input.status ?? 'todo';
  const priority = input.priority ?? 'medium';
  if (!statuses.has(status)) throw new ApiError(400, 'Invalid status');
  if (!priorities.has(priority)) throw new ApiError(400, 'Invalid priority');

  const projectId = input.projectId ?? null;
  if (projectId !== null) {
    if (typeof projectId !== 'string' || !projectId.trim()) {
      throw new ApiError(400, 'Invalid projectId');
    }
    const project = await db.prepare('SELECT id FROM projects WHERE id = ?').bind(projectId).first();
    if (!project) throw new ApiError(400, 'Project not found');
  }
  return { title, description, status, priority, projectId };
}

function readCollection(db, resource, params) {
  // Resource names are fixed by the route. User values are bound separately.
  const conditions = [];
  const values = [];
  if (resource === 'tasks') {
    const status = params.get('status');
    const search = params.get('q')?.trim();
    if (status !== null) {
      if (!statuses.has(status)) throw new ApiError(400, 'Invalid status');
      conditions.push('status = ?');
      values.push(status);
    }
    if (search) {
      if (search.length > 150) throw new ApiError(400, 'q: invalid length');
      const escaped = search.replace(/[\\%_]/g, '\\$&');
      conditions.push("title LIKE ? ESCAPE '\\'");
      values.push('%' + escaped + '%');
    }
  }
  const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
  const query = 'SELECT * FROM ' + resource + where + ' ORDER BY createdAt DESC, id DESC';
  return db.prepare(query).bind(...values).all();
}

async function crud(request, db, resource, id, params, json) {
  const fields = resources[resource];
  const method = request.method;
  if (method === 'GET' && !id) {
    const { results } = await readCollection(db, resource, params);
    return json({ data: results });
  }
  if (method === 'GET' && id) {
    const row = await db.prepare('SELECT * FROM ' + resource + ' WHERE id = ?').bind(id).first();
    if (!row) throw new ApiError(404, 'Not found');
    return json({ data: row });
  }
  if (method === 'POST' && !id) {
    const body = await validate(db, resource, await readBody(request));
    const now = new Date().toISOString();
    const columns = ['id', ...fields, 'createdAt', 'updatedAt'];
    const marks = columns.map(() => '?').join(', ');
    const sql = 'INSERT INTO ' + resource + ' (' + columns.join(', ') + ') VALUES (' + marks + ') RETURNING *';
    const row = await db.prepare(sql)
      .bind(crypto.randomUUID(), ...fields.map(key => body[key]), now, now).first();
    return json({ data: row }, 201);
  }
  if (method === 'PUT' && id) {
    const body = await validate(db, resource, await readBody(request));
    const assignments = fields.map(key => key + ' = ?').join(', ');
    const sql = 'UPDATE ' + resource + ' SET ' + assignments + ', updatedAt = ? WHERE id = ? RETURNING *';
    const row = await db.prepare(sql)
      .bind(...fields.map(key => body[key]), new Date().toISOString(), id).first();
    if (!row) throw new ApiError(404, 'Not found');
    return json({ data: row });
  }
  if (method === 'DELETE' && id) {
    const result = await db.prepare('DELETE FROM ' + resource + ' WHERE id = ?').bind(id).run();
    if (!result.meta.changes) throw new ApiError(404, 'Not found');
    return json(null, 204);
  }
  return json({ error: 'Method not allowed' }, 405, {
    Allow: id ? 'GET, PUT, DELETE, OPTIONS' : 'GET, POST, OPTIONS',
  });
}

export async function handleApi(request, env) {
  const origin = request.headers.get('Origin');
  const extraOrigin = env.DEV_ORIGIN;
  const allowedOrigin = localOrigins.has(origin)
    || (origin === extraOrigin && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin ?? ''));
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' });
  if (allowedOrigin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type');
  }
  function json(data, status = 200, extraHeaders = {}) {
    const responseHeaders = new Headers(headers);
    for (const [name, value] of Object.entries(extraHeaders)) responseHeaders.set(name, value);
    if (status === 204) return new Response(null, { status, headers: responseHeaders });
    responseHeaders.set('Content-Type', 'application/json; charset=utf-8');
    return new Response(JSON.stringify(data), { status, headers: responseHeaders });
  }

  try {
    if (origin && !allowedOrigin) throw new ApiError(403, 'Origin not allowed');
    if (request.method === 'OPTIONS') return json(null, 204);

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '');
    if (path === '/api/health') {
      if (request.method !== 'GET') {
        return json({ error: 'Method not allowed' }, 405, { Allow: 'GET, OPTIONS' });
      }
      await env.DB.prepare('SELECT 1 AS ok').first();
      return json({ status: 'ok', database: 'connected' });
    }
    const match = /^\/api\/(projects|tasks)(?:\/([^/]+))?$/.exec(path);
    if (!match) throw new ApiError(404, 'Route not found');
    return await crud(request, env.DB, match[1], match[2], url.searchParams, json);
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.message }, error.status);
    if (error?.message?.includes('FOREIGN KEY constraint failed')) {
      return json({ error: 'Project not found' }, 400);
    }
    console.error(error);
    return json({ error: 'Internal server error' }, 500);
  }
}
