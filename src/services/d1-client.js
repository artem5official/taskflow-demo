const baseUrl = (import.meta.env.VITE_API_URL || 'http://localhost:8787').replace(/\/+$/, '');

async function request(path, method = 'GET', data) {
  let response;
  try {
    response = await fetch(baseUrl + '/api' + path, {
      method,
      ...(data === undefined ? {} : {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
    });
  } catch {
    throw new Error('Не вдалося підключитися до сервера TaskFlow. Перевірте, чи запущено Worker.');
  }
  if (response.status === 204) return null;

  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error || 'HTTP ' + response.status);
  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    throw new Error('Некоректна відповідь сервера TaskFlow.');
  }
  return payload.data;
}

function resource(name) {
  const path = '/' + name;
  const item = id => path + '/' + encodeURIComponent(id);
  return {
    list(filters = {}) {
      const params = new URLSearchParams();
      if (filters.status) params.set('status', filters.status);
      if (filters.q) params.set('q', filters.q);
      const query = params.toString();
      return request(query ? path + '?' + query : path);
    },
    get: id => request(item(id)),
    create: data => request(path, 'POST', data),
    update: (id, data) => request(item(id), 'PUT', data),
    remove: id => request(item(id), 'DELETE'),
  };
}

export const projectsApi = resource('projects');
export const tasksApi = resource('tasks');
