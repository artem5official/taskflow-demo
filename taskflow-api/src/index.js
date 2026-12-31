import { authRoute, currentSession } from './auth.js';
import { HttpError, json } from './http.js';
import { resourceRoute } from './resources.js';
import { statusRoute } from './status.js';

export default {
  async fetch(request, { DB }) {
    try {
      const url = new URL(request.url);
      url.pathname = url.pathname.replace(/\/+$/, '');
      if (url.pathname === '/api/health' && request.method === 'GET') {
        await DB.prepare('SELECT 1').first();
        return json({ ok: true });
      }
      if (url.pathname.startsWith('/api/auth/')) return await authRoute(request, DB, url.pathname);
      if (/^\/api\/(projects|tasks)(?:\/|$)/.test(url.pathname)) {
        const { user } = await currentSession(request, DB);
        const statusMatch = /^\/api\/tasks\/([^/]+)\/status$/.exec(url.pathname);
        if (statusMatch) return await statusRoute(request, DB, statusMatch[1], user.id);
        return await resourceRoute(request, DB, url, user.id);
      }
      return json({ error: 'Not found' }, 404);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      console.error('TaskFlow API request failed', error.name);
      return json({ error: 'Internal server error' }, 500);
    }
  },
};
