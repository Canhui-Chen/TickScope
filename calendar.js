// These are interval identifiers. Calendar boundaries use Gregorian dates,
// never a fixed number of seconds for a month, quarter or year.
export const DAY = 86400,
  WEEK = 7 * DAY,
  MONTH = 30 * DAY,
  QUARTER = 90 * DAY,
  YEAR = 365 * DAY;
export const labels = {
  [DAY]: "日",
  [WEEK]: "周",
  [MONTH]: "月",
  [QUARTER]: "季",
  [YEAR]: "年",
};
export const pinePeriods = {
  [DAY]: "D",
  [WEEK]: "W",
  [MONTH]: "M",
  [QUARTER]: "3M",
  [YEAR]: "12M",
};
export const intervals = [
  1,
  5,
  15,
  30,
  60,
  180,
  300,
  900,
  1800,
  3600,
  14400,
  DAY,
  WEEK,
  MONTH,
  QUARTER,
  YEAR,
];
export const sourceKey = (p) =>
  p >= DAY ? "days" : p < 60 ? "seconds" : "minutes";
export function ibDate(date) {
  const raw = String(date);
  if (!/^\d{8}$/.test(raw)) return NaN;
  return Date.UTC(+raw.slice(0, 4), +raw.slice(4, 6) - 1, +raw.slice(6)) / 1000;
}
export function boundary(t, p, advance = 0) {
  if (p < DAY) return (Math.floor(t / p) + advance) * p;
  const d = new Date(t * 1000);
  const year = d.getUTCFullYear(),
    month = d.getUTCMonth();
  if (p === DAY) return Math.floor(t / DAY) * DAY + advance * DAY;
  if (p === WEEK)
    return boundary(t, DAY) - ((d.getUTCDay() + 6) % 7) * DAY + advance * WEEK;
  const span = p === MONTH ? 1 : p === QUARTER ? 3 : 12;
  return Date.UTC(year, (Math.floor(month / span) + advance) * span, 1) / 1000;
}
export function calendarLabel(t, p) {
  const iso = new Date(t * 1000).toISOString();
  if (p === YEAR) return iso.slice(0, 4);
  if (p === QUARTER)
    return iso.slice(0, 4) + " Q" + Math.ceil(+iso.slice(5, 7) / 3);
  if (p === MONTH) return iso.slice(0, 7);
  return iso.slice(0, 10);
}
// Demo history only. IB dates are already exchange trading dates.
const chicago = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Chicago",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});
export function tradingDay(t) {
  const wall = chicago.format(t * 1000);
  let day = Date.parse(wall.slice(0, 10) + "T00:00:00Z") / 1000;
  if (+wall.slice(-2) >= 17) day += DAY;
  const weekday = new Date(day * 1000).getUTCDay();
  return day - (weekday === 6 ? 1 : weekday === 0 ? 2 : 0) * DAY;
}
export function simulateDays(minutes, rand, tick = 0.25, index = false) {
  const snap = (n) => Math.round(n / tick) * tick;
  const days = [];
  for (const b of minutes) {
    const time = tradingDay(b.time),
      last = days.at(-1);
    if (last?.time === time) {
      last.high = Math.max(last.high, b.high);
      last.low = Math.min(last.low, b.low);
      last.close = b.close;
      last.volume += b.volume;
    } else days.push({ ...b, time });
  }
  let close = days[0].open;
  const past = [];
  for (let time = days[0].time - DAY; past.length < 6500; time -= DAY) {
    const day = new Date(time * 1000).getUTCDay();
    if (day === 0 || day === 6) continue;
    const open = snap(close * Math.exp((rand() - 0.515) * 0.036));
    past.push({
      time,
      open,
      close,
      high: snap(Math.max(open, close) + rand() * close * 0.012),
      low: snap(Math.min(open, close) - rand() * close * 0.012),
      volume: index ? 0 : Math.round(300000 + rand() * 1100000),
    });
    close = open;
  }
  return past.reverse().concat(days);
}
