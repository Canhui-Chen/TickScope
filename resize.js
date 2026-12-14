// The time axis compresses market closures. Keep anchors in Unix seconds,
// interpolate inside a candle and extrapolate beyond the data in bar units.
export function logicalAt(rows, time, period) {
  const last = rows.length - 1;
  if (time <= rows[0].time) return (time - rows[0].time) / period;
  if (time >= rows[last].time) return last + (time - rows[last].time) / period;
  let lo = 0,
    hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].time <= time) lo = mid;
    else hi = mid;
  }
  return lo + Math.min(1, (time - rows[lo].time) / period);
}
export function timeAt(rows, index, period) {
  const base = Math.max(0, Math.min(rows.length - 1, Math.floor(index)));
  return Math.round(rows[base].time + (index - base) * period);
}
const boxed = new Set(["rect", "ellipse", "measure", "fib", "brush"]);
export function bounds(points) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const { x, y } of points) {
    left = Math.min(x, left);
    right = Math.max(x, right);
    top = Math.min(y, top);
    bottom = Math.max(y, bottom);
  }
  return {
    left,
    right,
    top,
    bottom,
    cx: (left + right) / 2,
    cy: (top + bottom) / 2,
  };
}
export function grips(mode, points) {
  if (mode === "text") return [];
  if (!boxed.has(mode))
    return points.map((p, i) => ({ ...p, id: String(i), cursor: "move" }));
  const { left, right, top, bottom, cx, cy } = bounds(points);
  return [
    ["nw", left, top, "nwse"],
    ["ne", right, top, "nesw"],
    ["se", right, bottom, "nwse"],
    ["sw", left, bottom, "nesw"],
    ["n", cx, top, "ns"],
    ["s", cx, bottom, "ns"],
    ["w", left, cy, "ew"],
    ["e", right, cy, "ew"],
  ]
    .filter(
      ([id]) =>
        id.length === 2 ||
        (id === "n" || id === "s" ? right - left : bottom - top) > 26,
    )
    .map(([id, x, y, cursor]) => ({ id, x, y, cursor: cursor + "-resize" }));
}
export function resize(points, id, p, rows, period) {
  if (/^\d+$/.test(id)) return points.map((q, i) => (i === Number(id) ? p : q));
  // Affine transform in chart coordinates so closed sessions have no artificial width.
  const pos = (t) => logicalAt(rows, t, period);
  const { left, right, top, bottom } = bounds(
    points.map((q) => ({ x: pos(q.time), y: -q.price })),
  );
  const x = id.includes("w") ? left : id.includes("e") ? right : null;
  const y = id.includes("n") ? top : id.includes("s") ? bottom : null;
  const fixedX = id.includes("w") ? right : left,
    fixedY = id.includes("n") ? bottom : top;
  function stretch(value, edge, fixed, next, i) {
    if (edge === fixed) return i ? next : value;
    if (value === edge) return next;
    if (value === fixed) return fixed;
    return fixed + ((value - fixed) * (next - fixed)) / (edge - fixed);
  }
  return points.map((q, i) => ({
    time:
      x === null
        ? q.time
        : timeAt(rows, stretch(pos(q.time), x, fixedX, pos(p.time), i), period),
    price: y === null ? q.price : -stretch(-q.price, y, fixedY, -p.price, i),
  }));
}
