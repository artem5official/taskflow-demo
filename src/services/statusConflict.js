const legacyMessages = new Set([
  'Статус змінився в іншій вкладці.',
  'Статус змінився на іншому пристрої.',
]);

export function isStatusConflict(edit) {
  if (edit.issueStatus === undefined) return legacyMessages.has(edit.issue);
  return edit.issueStatus === 409;
}
