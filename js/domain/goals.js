export const progress = (minutes, goal) => ({ pct: Math.min(100, Math.round((minutes / goal) * 100)), reached: minutes >= goal, remaining: Math.max(0, goal - minutes) });
/** What is worth celebrating after a session: crossing the goal, or growing a streak past one day. */
export function milestones({ beforeMinutes, afterMinutes, goal, streakBefore, streakAfter }) {
  const out = [];
  if (beforeMinutes < goal && afterMinutes >= goal) out.push({ type: "goal" });
  if (streakAfter > streakBefore && streakAfter > 1) out.push({ type: "streak", days: streakAfter });
  return out;
}
