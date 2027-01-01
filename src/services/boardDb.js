import { openDB } from 'idb';

let connection;

function database() {
  connection ??= openDB('taskflow-board-v12', 1, {
    upgrade(db) {
      db.createObjectStore('snapshots', { keyPath: 'owner' });
      const outbox = db.createObjectStore('outbox', { keyPath: ['owner', 'taskId'] });
      outbox.createIndex('byOwner', 'owner');
    },
    blocking() {
      void connection?.then(db => db.close());
      connection = undefined;
    },
  }).catch(error => {
    connection = undefined;
    throw error;
  });
  return connection;
}

export async function readBoard(owner) {
  const db = await database();
  const tx = db.transaction(['snapshots', 'outbox']);
  const [snapshot, pending] = await Promise.all([
    tx.objectStore('snapshots').get(owner),
    tx.objectStore('outbox').index('byOwner').getAll(owner),
  ]);
  await tx.done;
  return { cards: snapshot?.cards ?? [], pending };
}

export async function enqueue(edit) {
  await (await database()).add('outbox', edit);
}

export async function settle(owner, decisions, cards) {
  const db = await database();
  const tx = db.transaction(['snapshots', 'outbox'], 'readwrite');
  const outbox = tx.objectStore('outbox');
  for (const { edit, issue, issueStatus } of decisions) {
    const key = [owner, edit.taskId];
    const current = await outbox.get(key);
    if (current?.operationId !== edit.operationId) continue;
    if (issue) await outbox.put({ ...current, issue, issueStatus });
    else await outbox.delete(key);
  }
  if (cards) await tx.objectStore('snapshots').put({ owner, cards });
  await tx.done;
}
