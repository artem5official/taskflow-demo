export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function json(data, status = 200, headers = {}) {
  return Response.json(data, {
    status,
    headers: { ...headers, 'Cache-Control': 'no-store' },
  });
}

export async function readBody(request) {
  const type = request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'Expected application/json');
  let data;
  try {
    data = await request.json();
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new HttpError(400, 'Expected JSON object');
  }
  return data;
}

export function textField(value, name, max, required = false) {
  if (typeof value !== 'string') throw new HttpError(400, name + ': expected string');
  const text = value.trim();
  if ((required && !text) || text.length > max) {
    throw new HttpError(400, name + ': invalid length');
  }
  return text;
}
