// Tiny pub/sub: the spine that connects timer, tasks, stats, goals, alerts and notes.
export function createBus() {
  const subs = new Map();
  return {
    on(event, fn) {
      if (!subs.has(event)) subs.set(event, new Set());
      subs.get(event).add(fn);
      return () => subs.get(event).delete(fn);
    },
    emit(event, data) {
      for (const fn of [...(subs.get(event) ?? [])]) {
        try { fn(data); } catch (error) { console.error(`[bus:${event}]`, error); }
      }
    },
  };
}
