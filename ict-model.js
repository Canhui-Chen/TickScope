// ICT Concepts [LuxAlgo] adapter, CC BY-NC-SA 4.0. See README.md.
import { DAY, WEEK, MONTH } from "./calendar.js";
export const sessions = [
  ["ny", "showNy", "nyCss", "纽约", "America/New_York"],
  ["ldn_open", "showLdno", "ldnoCss", "伦敦开盘", "Europe/London"],
  ["ldn_close", "showLdnc", "ldncCss", "伦敦收盘", "Europe/London"],
  ["asian", "showAsia", "asiaCss", "亚洲", "Asia/Tokyo"],
];
export const ranges = [
  ["seconds", "秒", 1, 59],
  ["minutes", "分钟", 1, 59],
  ["hours", "小时", 1, 24],
  ["days", "日", 1, 365],
  ["weeks", "周", 1, 52],
  ["months", "月", 1, 12],
];
export function visible(p, period) {
  const [k] =
    ranges[
      period < 60
        ? 0
        : period < 3600
          ? 1
          : period < DAY
            ? 2
            : period === DAY
              ? 3
              : period === WEEK
                ? 4
                : 5
    ];
  const v =
    period < 60
      ? period
      : period < 3600
        ? period / 60
        : period < DAY
          ? period / 3600
          : period < MONTH
            ? 1
            : Math.round(period / MONTH);
  return p[k] && v >= p[k + "Min"] && v <= p[k + "Max"];
}
const options = {
  i_mode: ["Present", "Historical"],
  i_FVG: ["FVG", "IFVG"],
  iFib: ["NONE", "FVG", "BPR", "OB", "Liq", "VI", "NWOG"],
};
const bounds = {
  len: [3, 10],
  length: [3, 1500],
  showBull: [0, 500],
  showBear: [0, 500],
  visLiq: [1, 50],
  visBxs: [1, 20],
  visVim: [2, 100],
  a: [2, 7, 0.1],
  maxNWOG: [0, 50],
  maxNDOG: [0, 50],
};
const pattern =
  /^(\w+)([^\n/]*?=\s*(?:10\s*\/\s*|time\(timeframe\.period,\s*)?input\.(\w+)\s*\(\s*)(color\.new\((#\w+),\s*(\d+)\)|true|false|'[^']*'|\d+(?:\.\d+)?)/gm;
export function model(source) {
  const defaults = {},
    fields = {};
  for (const [, k, , type, value, rgb, t] of source.matchAll(pattern)) {
    fields[k] = type;
    defaults[k] =
      type === "color"
        ? rgb.toLowerCase()
        : type === "bool"
          ? value === "true"
          : value.startsWith("'")
            ? value.slice(1, -1)
            : Number(value);
    if (rgb) defaults[k + "Alpha"] = 100 - Number(t);
  }
  const bool = (k) => {
    fields[k] = "bool";
    defaults[k] = true;
  };
  const number = (k, min, max, v) => {
    fields[k] = "int";
    bounds[k] = [min, max];
    defaults[k] = v;
  };
  for (const k of [
    "lines",
    "boxes",
    "labels",
    "markers",
    "shading",
    "boxText",
    "contrast",
  ])
    bool(k);
  number("stroke", 1, 4, 1);
  number("font", 9, 18, 11);
  number("opacity", 0, 100, 100);
  for (const [k, , min, max] of ranges) {
    bool(k);
    number(k + "Min", min, max, min);
    number(k + "Max", min, max, max);
  }
  function normalize(raw = {}) {
    const p = { ...defaults };
    for (const [k, type] of Object.entries(fields)) {
      const v = raw[k];
      if (
        (type === "bool" && typeof v === "boolean") ||
        (type === "string" && options[k].includes(v)) ||
        (type === "session" &&
          /^(?:[01]\d|2[0-3])[0-5]\d-(?:[01]\d|2[0-3])[0-5]\d$/.test(v))
      )
        p[k] = v;
      if (type === "color") {
        if (/^#[a-f0-9]{6}$/i.test(v)) p[k] = v;
        const a = raw[k + "Alpha"];
        if (Number.isInteger(a) && a >= 0 && a <= 100) p[k + "Alpha"] = a;
      }
      if (
        bounds[k] &&
        Number.isFinite(v) &&
        v >= bounds[k][0] &&
        v <= bounds[k][1] &&
        (type === "float" || Number.isInteger(v))
      )
        p[k] = v;
    }
    return p;
  }
  function compile(raw) {
    const p = normalize(raw);
    return source.replace(
      pattern,
      (_, k, head, type) =>
        k +
        head +
        (type === "color"
          ? "color.new(" + p[k] + ", " + (100 - p[k + "Alpha"]) + ")"
          : typeof p[k] === "string"
            ? "'" + p[k] + "'"
            : p[k]),
    );
  }
  return { fields, defaults, normalize, compile, options, bounds };
}
// Session times refer to exchange-local clocks, independent of the chart display zone.
export function shading(p, bars) {
  const result = [];
  if (!p.showKZ || !p.shading) return result;
  for (const [k, flag, ink, , zone] of sessions) {
    if (!p[flag]) continue;
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    const [start, end] = p[k].split("-");
    const color =
      p[ink] +
      Math.round((p[ink + "Alpha"] * 255) / 100)
        .toString(16)
        .padStart(2, "0");
    for (
      let i = p.i_mode === "Present" ? Math.max(0, bars.length - 501) : 0;
      i < bars.length;
      i++
    ) {
      const clock = fmt.format(bars[i].time * 1000).replace(":", "");
      if (
        start < end
          ? clock >= start && clock < end
          : clock >= start || clock < end
      )
        result.push({ index: i, color });
    }
  }
  return result;
}
