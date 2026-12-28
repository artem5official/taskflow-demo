const sessionKey = 'taskflow.session';
const errors = {
  'Invalid credentials': 'Неправильна електронна пошта або пароль.',
  'Invalid email or password': 'Перевірте електронну пошту та пароль.',
  'Email already registered': 'Цю електронну пошту вже зареєстровано.',
  'Project is not empty': 'Спочатку перенесіть або видаліть завдання цього проєкту.',
  'Project not found': 'Проєкт не знайдено.',
  'Not found': 'Запис не знайдено.',
  Unauthorized: 'Сесія завершилась. Увійдіть повторно.',
};

export const session = {
  get: () => sessionStorage.getItem(sessionKey),
  set: token => sessionStorage.setItem(sessionKey, token),
  clear: () => sessionStorage.removeItem(sessionKey),
};

export async function api(path, method = 'GET', data) {
  const token = session.get();
  let response;
  try {
    response = await fetch('/api' + path, {
      method,
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(data === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  } catch {
    throw new Error('Не вдалося підключитися до сервера TaskFlow.');
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && token && session.get() === token && path !== '/auth/login') {
      session.clear();
      window.dispatchEvent(new Event('taskflow:unauthorized'));
    }
    const error = new Error(errors[result?.error] ?? result?.error
      ?? (response.status === 502 ? 'Перевірте, чи запущено Worker TaskFlow.' : 'HTTP ' + response.status));
    error.status = response.status;
    throw error;
  }
  if (result === null) throw new Error('Сервер повернув некоректну відповідь.');
  return result;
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
      return api(query ? path + '?' + query : path);
    },
    get: id => api(item(id)),
    create: data => api(path, 'POST', data),
    update: (id, data) => api(item(id), 'PUT', data),
    remove: id => api(item(id), 'DELETE'),
  };
}

export const projectsApi = resource('projects');
export const tasksApi = resource('tasks');
