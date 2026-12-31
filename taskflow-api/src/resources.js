import { HttpError, json, readBody, textField } from './http.js';

const statuses = new Set(['todo', 'in_progress', 'done']);
const priorities = new Set(['low', 'medium', 'high']);
const fieldsFor = {
  projects: ['name', 'description'],
  tasks: ['title', 'description', 'status', 'priority', 'projectId'],
};

function validate(resource, data) {
  const description = textField(data.description ?? '', 'description', 2000);
  if (resource === 'projects') {
    return { name: textField(data.name, 'name', 100, true), description };
  }
  const title = textField(data.title, 'title', 150, true);
  const status = data.status ?? 'todo';
  const priority = data.priority ?? 'medium';
  if (!statuses.has(status)) throw new HttpError(400, 'Invalid status');
  if (!priorities.has(priority)) throw new HttpError(400, 'Invalid priority');

  // Accept the manual's project_id spelling as input while keeping the existing projectId schema.
  if (Object.hasOwn(data, 'projectId') && Object.hasOwn(data, 'project_id')
      && data.projectId !== data.project_id) {
    throw new HttpError(400, 'Conflicting project IDs');
  }
  const projectId = data.projectId ?? data.project_id ?? null;
  if (projectId !== null && (typeof projectId !== 'string' || !projectId.trim())) {
    throw new HttpError(400, 'Invalid project ID');
  }
  return { title, description, status, priority, projectId };
}

function readCollection(db, resource, owner, params) {
  const conditions = ['owner_id = ?'];
  const bindings = [owner];
  if (resource === 'tasks') {
    const status = params.get('status');
    const search = params.get('q')?.trim();
    if (status !== null) {
      if (!statuses.has(status)) throw new HttpError(400, 'Invalid status');
      conditions.push('status = ?');
      bindings.push(status);
    }
    if (search) {
      const term = textField(search, 'q', 150);
      conditions.push("title LIKE ? ESCAPE '\\'");
      bindings.push('%' + term.replace(/[\\%_]/g, '\\$&') + '%');
    }
  }
  const query = 'SELECT * FROM ' + resource + ' WHERE ' + conditions.join(' AND ')
    + ' ORDER BY createdAt DESC, id DESC';
  return db.prepare(query).bind(...bindings).all();
}

function ownedRecord(db, resource, id, owner) {
  return db.prepare('SELECT * FROM ' + resource + ' WHERE id = ? AND owner_id = ?')
    .bind(id, owner).first();
}

// Check the link in the write statement so the project cannot disappear between check and write.
const allowedProject = '(? IS NULL OR EXISTS (SELECT 1 FROM projects WHERE id = ? AND owner_id = ?))';

async function create(db, resource, owner, input) {
  const fields = fieldsFor[resource];
  const values = validate(resource, input);
  const now = new Date().toISOString();
  const columns = ['id', ...fields, 'createdAt', 'updatedAt', 'owner_id'];
  const params = columns.map(() => '?').join(', ');
  const args = [crypto.randomUUID(), ...fields.map(key => values[key]), now, now, owner];
  const guard = resource === 'tasks' ? ' WHERE ' + allowedProject : '';
  if (resource === 'tasks') args.push(values.projectId, values.projectId, owner);
  const row = await db.prepare('INSERT INTO ' + resource + ' (' + columns.join(', ')
    + ') SELECT ' + params + guard + ' RETURNING *').bind(...args).first();
  if (!row) throw new HttpError(404, 'Project not found');
  return json(row, 201);
}

async function update(db, resource, id, owner, input) {
  const fields = fieldsFor[resource];
  const values = validate(resource, input);
  const assignments = fields.map(key => key + ' = ?').join(', ');
  const args = [...fields.map(key => values[key]), new Date().toISOString(), id, owner];
  const guard = resource === 'tasks' ? ' AND ' + allowedProject : '';
  if (resource === 'tasks') args.push(values.projectId, values.projectId, owner);
  const row = await db.prepare('UPDATE ' + resource + ' SET ' + assignments
    + ', updatedAt = ? WHERE id = ? AND owner_id = ?' + guard + ' RETURNING *')
    .bind(...args).first();
  if (!row) {
    if (resource === 'tasks' && await ownedRecord(db, resource, id, owner)) {
      throw new HttpError(404, 'Project not found');
    }
    throw new HttpError(404, 'Not found');
  }
  // SQLite RETURNING precedes AFTER triggers.
  return json(resource === 'tasks' ? await ownedRecord(db, resource, id, owner) ?? row : row);
}

async function remove(db, resource, id, owner) {
  const guard = resource === 'projects'
    ? ' AND NOT EXISTS (SELECT 1 FROM tasks WHERE projectId = projects.id)' : '';
  const result = await db.prepare('DELETE FROM ' + resource + ' WHERE id = ? AND owner_id = ?' + guard)
    .bind(id, owner).run();
  if (!result.meta.changes) {
    if (resource === 'projects' && await ownedRecord(db, resource, id, owner)) {
      throw new HttpError(409, 'Project is not empty');
    }
    throw new HttpError(404, 'Not found');
  }
  return json({ ok: true });
}

export async function resourceRoute(request, db, url, owner) {
  // The route match is also the allowlist for SQL table names.
  const match = /^\/api\/(projects|tasks)(?:\/([^/]+))?$/.exec(url.pathname);
  if (!match) throw new HttpError(404, 'Not found');
  const [, resource, id] = match;
  const method = request.method;
  if (method === 'GET' && !id) {
    const { results } = await readCollection(db, resource, owner, url.searchParams);
    return json(results);
  }
  if (method === 'GET' && id) {
    const row = await ownedRecord(db, resource, id, owner);
    if (!row) throw new HttpError(404, 'Not found');
    return json(row);
  }
  if (method === 'POST' && !id) return create(db, resource, owner, await readBody(request));
  if (method === 'PUT' && id) {
    if (!await ownedRecord(db, resource, id, owner)) throw new HttpError(404, 'Not found');
    return update(db, resource, id, owner, await readBody(request));
  }
  if (method === 'DELETE' && id) return remove(db, resource, id, owner);
  return json({ error: 'Method not allowed' }, 405, {
    Allow: id ? 'GET, PUT, DELETE' : 'GET, POST',
  });
}
