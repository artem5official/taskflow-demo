import assert from 'node:assert/strict';
import test from 'node:test';
import { isStatusConflict } from '../src/services/statusConflict.js';

test('409 є конфліктом незалежно від повідомлення', () => {
  assert.equal(isStatusConflict({ issueStatus: 409, issue: 'Інший текст' }), true);
});

test('404 і непідтверджений офлайн-запис не є конфліктами', () => {
  assert.equal(isStatusConflict({
    issueStatus: 404,
    issue: 'Статус змінився в іншій вкладці.',
  }), false);
  assert.equal(isStatusConflict({ taskId: 'pending', status: 'done', version: 0 }), false);
});

test('записи зі старими повідомленнями читаються без міграції', () => {
  assert.equal(isStatusConflict({ issue: 'Статус змінився в іншій вкладці.' }), true);
  assert.equal(isStatusConflict({ issue: 'Статус змінився на іншому пристрої.' }), true);
  assert.equal(isStatusConflict({ issue: 'Завдання більше недоступне.' }), false);
});

test('підрахунок зменшується від двох до нуля після прийняття рішень', () => {
  const edits = [
    { taskId: 'first', issueStatus: 409 },
    { taskId: 'second', issue: 'Статус змінився на іншому пристрої.' },
    { taskId: 'unavailable', issueStatus: 404 },
  ];
  assert.equal(edits.filter(isStatusConflict).length, 2);
  const afterFirst = edits.filter(edit => edit.taskId !== 'first');
  assert.equal(afterFirst.filter(isStatusConflict).length, 1);
  const afterBoth = afterFirst.filter(edit => edit.taskId !== 'second');
  assert.equal(afterBoth.length, 1);
  assert.equal(afterBoth.filter(isStatusConflict).length, 0);
});
