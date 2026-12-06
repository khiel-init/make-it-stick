// The session log is the source of truth. Stats are always derived from it.
export function makeSession({ id, day, start, end, cat, minutes, taskId, taskName }) {
  return {
    id, day, start, end, cat, minutes, n: 1, legacy: false, taskId: taskId ?? null,
    byCat: { [cat]: minutes },
    byTask: taskId == null ? {} : { [taskId]: { name: taskName ?? "", cat, minutes } },
  };
}
export function appendSession(list, session) {
  return list.some(s => s.id === session.id) ? { list, added: false } : { list: [...list, session], added: true };
}
