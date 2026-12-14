import { boundary, simulateDays } from "./calendar.js";
export function append(list, b, period) {
  const time = boundary(b.time, period),
    prev = list.at(-1);
  if (!prev || time > prev.time) list.push({ ...b, time });
  else if (time === prev.time) {
    prev.high = Math.max(prev.high, b.high);
    prev.low = Math.min(prev.low, b.low);
    prev.close = b.close;
    prev.volume += b.volume;
  } else return false;
  return true;
}
export function aggregate(list, period) {
  const bars = [];
  for (const b of list) append(bars, b, period);
  return bars;
}
export function quarter(date = new Date()) {
  let y = date.getFullYear(),
    m = Math.floor(date.getMonth() / 3) * 3 + 3;
  const first = new Date(y, m - 1, 1);
  const expiry = 15 + ((5 - first.getDay() + 7) % 7);
  if (date >= new Date(y, m - 1, expiry - 7)) m += 3;
  if (m > 12) {
    y++;
    m = 3;
  }
  return y + String(m).padStart(2, "0");
}
import { symbols, specs } from "./instruments.js";
export { symbols };
export function empty() {
  return Object.fromEntries(
    symbols.map((s) => [s, { seconds: [], minutes: [], days: [], tape: [] }]),
  );
}
export function trade(q, t, retain = false) {
  const { time, price, volume } = t;
  const bar = {
    time,
    open: price,
    close: price,
    high: price,
    low: price,
    volume,
  };
  if (!append(q.seconds, bar, 1)) return;
  append(q.minutes, bar, 60);
  if (!retain && q.seconds.length > 15000) q.seconds.splice(0, 1000);
  if (!retain && q.minutes.length > 8000) q.minutes.splice(0, 500);
  q.tape.unshift({ ...t, up: price >= (q.tape[0]?.price ?? price) });
  q.tape.length = Math.min(40, q.tape.length);
}
export function demo() {
  const data = empty(),
    now = Math.floor(Date.now() / 1000);
  for (const s of symbols) {
    const { end, scale, index, tick, prev } = specs[s];
    let seed = specs[s].seed;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const q = data[s];
    let price = end,
      drift = 0;
    const snap = (x) => Math.round(x / tick) * tick;
    const rows = [];
    for (let i = 0; i < 86400; i++) {
      if (i % 300 === 0) drift = (rand() - 0.55) * 0.063 * scale;
      const close = snap(price);
      price += (rand() - 0.5) * 1.57 * scale + drift;
      const open = snap(price);
      rows.push({
        time: now - i,
        open,
        close,
        high: Math.max(open, close) + snap(rand() * 0.55 * scale),
        low: Math.min(open, close) - snap(rand() * 0.55 * scale),
        volume: index ? 0 : 1 + Math.floor(rand() ** 4 * 19),
      });
    }
    rows.reverse();
    q.minutes = aggregate(rows, 60);
    q.days = simulateDays(q.minutes, rand, tick, index);
    q.seconds = rows.slice(-12000);
    q.prev = prev;
    if (!index) {
      q.bid = end - tick;
      q.ask = end + tick;
    }
    q.tape = q.seconds
      .slice(-30)
      .reverse()
      .map((b) => ({
        time: b.time,
        price: b.close,
        volume: b.volume,
        up: b.close >= b.open,
      }));
  }
  return data;
}

export function mergeHistory(history, current) {
  if (!current.length) return history;
  const first = current[0];
  const earlier = history.filter((b) => b.time < first.time);
  const overlap = history.find((b) => b.time === first.time);
  if (!overlap) return earlier.concat(current);
  // No trade IDs on IB historical bars. Avoid counting the overlap twice.
  const merged = {
    ...first,
    open: overlap.open,
    high: Math.max(first.high, overlap.high),
    low: Math.min(first.low, overlap.low),
    volume: Math.max(first.volume, overlap.volume),
  };
  return [...earlier, merged, ...current.slice(1)];
}
