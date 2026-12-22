import { openDB } from 'idb';

const storeNames = ['tasks', 'projects', 'metadata'];
let connection;

function getDatabase() {
  connection ??= openDB('taskflow-db', 1, {
    upgrade(db) {
      db.createObjectStore('tasks', { keyPath: 'id' });
      db.createObjectStore('projects', { keyPath: 'id' });
      db.createObjectStore('metadata');
    },
    blocking(_currentVersion, _blockedVersion, event) {
      event.target.close();
      connection = undefined;
    },
    terminated() {
      connection = undefined;
    },
  }).catch(error => {
    connection = undefined;
    throw error;
  });
  return connection;
}

async function runTransaction(mode, operation) {
  const db = await getDatabase();
  const tx = db.transaction(storeNames, mode);

  try {
    const [result] = await Promise.all([operation(tx), tx.done]);
    return result;
  } catch (error) {
    // A synchronous request error can leave the transaction active.
    try {
      tx.abort();
    } catch {
      // IndexedDB may already have aborted the transaction.
    }
    throw error;
  }
}

async function replaceSnapshot(tx, snapshot) {
  const tasks = tx.objectStore('tasks');
  const projects = tx.objectStore('projects');
  const metadata = tx.objectStore('metadata');

  await Promise.all([tasks.clear(), projects.clear()]);
  await Promise.all([
    ...snapshot.tasks.map(task => tasks.put(task)),
    ...snapshot.projects.map(project => projects.put(project)),
    metadata.put(true, 'initialized'),
    metadata.put(snapshot.nextProjectId, 'nextProjectId'),
  ]);
}

async function readSnapshot(tx) {
  const metadata = tx.objectStore('metadata');
  if (await metadata.get('initialized') !== true) return null;

  const [tasks, projects, nextProjectId] = await Promise.all([
    tx.objectStore('tasks').getAll(),
    tx.objectStore('projects').getAll(),
    metadata.get('nextProjectId'),
  ]);
  return { tasks, projects, nextProjectId };
}

export async function loadSnapshot(initialSnapshot) {
  const existing = await runTransaction('readonly', readSnapshot);
  if (existing) return existing;

  // Recheck under the write lock in case another tab seeded the database.
  return runTransaction('readwrite', async tx => {
    const seeded = await readSnapshot(tx);
    if (seeded) return seeded;
    await replaceSnapshot(tx, initialSnapshot);
    return initialSnapshot;
  });
}

export function writeSnapshot(snapshot) {
  return runTransaction('readwrite', tx => replaceSnapshot(tx, snapshot));
}
