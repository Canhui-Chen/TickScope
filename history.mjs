import { DAY } from "./calendar.js";
import { intervals } from "./market-store.mjs";

export function duration(key, latest, end) {
  const age = latest ? Math.max(0, end - latest) : Infinity;
  if (key === "days") {
    if (!latest) return "20 Y";
    const days = Math.ceil(age / DAY) + 2;
    return days > 365 ? Math.ceil(days / 365) + " Y" : Math.max(3, days) + " D";
  }
  if (key === "seconds") return Math.min(1800, Math.max(60, age + 2)) + " S";
  if (age < 86000) return Math.max(300, age + 120) + " S";
  return "2 D";
}
export function utcEnd(seconds) {
  return new Date(seconds * 1000)
    .toISOString()
    .slice(0, 19)
    .replaceAll("-", "")
    .replace("T", "-");
}
export function planSync(db, s, month, key, end) {
  const last = db.latest(s, month, key);
  if (key !== "days" && last) db.gap(s, month, key, last, end);
  const window =
    last && end > last + intervals[key] && key !== "days"
      ? { start: last, until: end }
      : null;
  return { s, key, duration: duration(key, last, end), window };
}
// Only sub-30-second bars carry IB's strict small-bar request quota.
// Pace across all sessions and avoid repeating an identical query too soon.
const recent = [],
  lastSent = new Map();
export function permit(id, key) {
  const t = Date.now();
  while (recent.length && recent[0] <= t - 600000) recent.shift();
  for (const [k, time] of lastSent) if (time <= t - 15500) lastSent.delete(k);
  if (lastSent.has(id) || (key === "seconds" && recent.length >= 54))
    return false;
  if (key === "seconds") recent.push(t);
  lastSent.set(id, t);
  return true;
}
