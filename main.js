import { switcher, axisWheel } from "./chart-controls.js";
import "./drawing.css";
import { archiveControls, inventory } from "./archive.js";
import { setupICT } from "./ict.js";
import { createGraphics, chartInk } from "./pine-graphics.js";
import { specs } from "./instruments.js";
import "./replay.css";
import { setupReplay } from "./replay.js";
import {
  DAY,
  MONTH,
  intervals,
  labels,
  sourceKey,
  calendarLabel,
  tradingDay,
} from "./calendar.js";
import { setupZone } from "./timezone.js";
import { setupDrawings } from "./drawings.js";
import {
  createChart,
  CandlestickSeries,
  LineSeries,
  HistogramSeries,
} from "lightweight-charts";
import {
  createIcons,
  Database,
  Search,
  ChevronDown,
  ChartCandlestick,
  ChartNoAxesCombined,
  Settings2,
  PanelRight,
  Scan,
  Maximize,
  CodeXml,
  ChevronUp,
  FastForward,
  List,
  Activity,
  Rewind,
  Scissors,
  StepBack,
  StepForward,
  Pause,
  Play,
  X,
} from "lucide";
import {
  append,
  aggregate,
  quarter,
  symbols,
  empty,
  trade,
  demo,
} from "./bars.js";
createIcons({
  icons: {
    Database,
    Search,
    ChevronDown,
    ChartCandlestick,
    ChartNoAxesCombined,
    Settings2,
    PanelRight,
    Scan,
    Maximize,
    CodeXml,
    ChevronUp,
    FastForward,
    List,
    Activity,
    Rewind,
    Scissors,
    StepBack,
    StepForward,
    Pause,
    Play,
    X,
  },
});
const $ = (id) => document.getElementById(id),
  click = (id, fn) => ($(id).onclick = fn);
const green = "#089981",
  red = "#ec4455",
  blue = "#2962df",
  gold = "#d78000";
const fmt = (n) =>
  Number.isFinite(n)
    ? n.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : "—";
const zone = setupZone(() => {
  chart.applyOptions({
    localization: { timeFormatter: (t) => formatTime(t) },
    timeScale: { tickMarkFormatter: (t) => tickLabel(t) },
  });
  status();
  sidebar();
  drawing.invalidate();
  replay.render();
});
function formatTime(t) {
  return period >= DAY ? calendarLabel(t, period) : zone.stamp(t);
}
const clock = zone.clock;
function tickLabel(t) {
  if (period >= DAY)
    return period < MONTH
      ? calendarLabel(t, period).slice(2)
      : calendarLabel(t, period);
  const stamp = zone.stamp(t);
  return stamp.slice(-8) === "00:00:00"
    ? stamp.slice(5, 10)
    : stamp.slice(11, period < 60 ? 19 : 16);
}
const periodName = (p) =>
  labels[p] ??
  (p < 60 ? p + "秒" : p < 3600 ? p / 60 + "分" : p / 3600 + "小时");
const name = (s) => specs[s].name;
const startIB =
  new URLSearchParams(location.hash.slice(1)).get("ib") === "7496";
const startOffline = new URLSearchParams(location.hash.slice(1)).has("offline");
$("choices").innerHTML = symbols
  .map(
    (s) =>
      '<button value="' +
      s +
      '"><b>' +
      s +
      "</b>" +
      name(s) +
      "<small>" +
      specs[s].exchange +
      "</small></button>",
  )
  .join("");
let symbol = "NQ",
  period = 60,
  data = startIB || startOffline ? empty() : demo(),
  live = false,
  offline = false,
  cacheReady = false,
  storageError = "",
  connected = false,
  socket,
  month = quarter(),
  lineMode = false,
  rows = [],
  hover;
let dirty = true,
  refresh = false,
  warning = "",
  lastPaint = 0;
const chart = createChart($("chart"), {
  autoSize: true,
  layout: {
    background: { color: "#ffffff" },
    textColor: "#48556a",
    fontFamily: "Segoe UI, sans-serif",
    panes: { separatorColor: "#dfe5ed" },
  },
  grid: { vertLines: { color: "#eef1f5" }, horzLines: { color: "#eef1f5" } },
  rightPriceScale: {
    borderColor: "#dfe5ed",
    scaleMargins: { top: 0.19, bottom: 0.22 },
    minimumWidth: 80,
  },
  localization: {
    locale: "zh-CN",
    timeFormatter: formatTime,
  },
  timeScale: {
    borderColor: "#dfe5ed",
    timeVisible: true,
    rightOffset: 8,
    barSpacing: 8,
    tickMarkFormatter: tickLabel,
  },
  crosshair: {
    mode: 0,
    vertLine: { color: "#7e8ba1" },
    horzLine: { color: "#7e8ba1" },
  },
});
axisWheel(chart, $("chart"));
$("chart").addEventListener("contextmenu", (e) => {
  const bottom = $("chart").getBoundingClientRect().bottom;
  if (e.clientY >= bottom - chart.timeScale().height()) {
    e.preventDefault();
    $("zoneButton").click();
  }
});
const candles = chart.addSeries(CandlestickSeries, {
  upColor: green,
  downColor: red,
  wickUpColor: green,
  wickDownColor: red,
  borderVisible: false,
  priceFormat: { type: "price", minMove: 0.25, precision: 2 },
});
const lineOpts = {
  lineWidth: 2,
  priceLineVisible: false,
  lastValueVisible: false,
  crosshairMarkerVisible: false,
};
const curve = chart.addSeries(LineSeries, {
  color: blue,
  visible: false,
  lineWidth: 2,
});
const volume = chart.addSeries(HistogramSeries, {
  priceScaleId: "vol",
  priceFormat: { type: "volume" },
  lastValueVisible: false,
  priceLineVisible: false,
});
volume.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
const averages = [
  { n: 9, color: blue },
  { n: 21, color: gold },
  { n: 50, color: "#8449c8" },
].map(({ n, color }) => ({
  n,
  color,
  series: chart.addSeries(LineSeries, {
    ...lineOpts,
    color,
    visible: n !== 50,
  }),
}));
const vol = (b) => ({
  time: b.time,
  value: b.volume,
  color: (b.close >= b.open ? green : red) + "70",
});
const point = (b) => ({ time: b.time, value: b.close });
function ema(b, i, n) {
  return i
    ? rows[i - 1][n] + (2 / (n + 1)) * (b.close - rows[i - 1][n])
    : b.close;
}
function priceMargins() {
  chart
    .priceScale("right")
    .applyOptions({
      scaleMargins: {
        top: 0.19,
        bottom: specs[symbol].index || !volume.options().visible ? 0.08 : 0.22,
      },
    });
}
function resetView() {
  for (const pane of chart.panes()) pane.priceScale("right").setAutoScale(true);
  const space =
    period >= 1800 && rows.length
      ? Math.min(55, $("wrap").clientWidth / (rows.length + 9))
      : 0;
  chart.timeScale().applyOptions({
    barSpacing: Math.max(space, 6, Math.min(11, $("wrap").clientWidth / 125)),
  });
  chart.timeScale().scrollToPosition(space > 12 ? 2 : 8, false);
}
function requestDays() {
  const q = data[symbol];
  if (location.port === "8787") {
    q.dailyError = "此端口运行旧版服务，请使用新版入口 127.0.0.1:8788";
    return;
  }
  if (
    !live ||
    !connected ||
    period < DAY ||
    replay.active ||
    socket?.readyState !== 1 ||
    Date.now() - (q.requested || 0) < 60000
  )
    return;
  q.requested = Date.now();
  socket.send(JSON.stringify({ daily: symbol }));
}
setInterval(requestDays, 10000);
function reload(reset = true, subset = null) {
  const spec = specs[symbol];
  zone.setExchange(spec.exchange);
  requestDays();
  hover = null;
  rows = subset ?? aggregate(data[symbol][sourceKey(period)], period);
  cancelPine();
  removePlots();
  candles.applyOptions({
    priceFormat: {
      type: "price",
      minMove: period >= DAY ? 0.01 : spec.tick,
      precision: 2,
    },
  });
  candles.setData(rows);
  curve.setData(rows.map(point));
  volume.setData(spec.index ? [] : rows.map(vol));
  $("volumeOption").hidden = $("volLegend").hidden = spec.index;
  priceMargins();
  for (const { series, n } of averages)
    series.setData(
      rows.map((b, i) => ({ time: b.time, value: (b[n] = ema(b, i, n)) })),
    );
  chart.timeScale().applyOptions({
    timeVisible: period < DAY,
    secondsVisible: period < 60,
    tickMarkFormatter: (t) => tickLabel(t),
  });
  if (reset) resetView();
  $("ticker").textContent = symbol;
  $("caption").innerHTML =
    symbol +
    " · " +
    name(symbol) +
    (spec.index ? " <span>· " : " 期货 <span>· ") +
    periodName(period) +
    " · " +
    spec.exchange +
    " · " +
    (spec.index
      ? period >= DAY
        ? "指数日线"
        : "指数点位"
      : period >= DAY
        ? live
          ? "连续合约 · 历史快照"
          : "模拟连续合约"
        : month) +
    (period >= DAY && rows.length && !replay.active
      ? " · " + calendarLabel(data[symbol].days.at(-1).time, DAY)
      : "") +
    (replay.active ? " · 回放" : "") +
    "</span>";
  $("periods").innerHTML = intervals
    .map(
      (p) =>
        '<button data-p="' +
        p +
        '" class="' +
        (p === period ? "active" : "") +
        '">' +
        periodName(p) +
        "</button>",
    )
    .join("");
  $("empty").textContent = rows.length
    ? ""
    : offline && cacheReady
      ? "本地暂无此品种或周期的数据"
      : period >= DAY
        ? data[symbol].dailyError || "正在请求 IBKR 日线…"
        : "等待行情数据…";
  $("replay").disabled = !replay.active && rows.length < 2;
  archive.show();
  dirty = false;
  refresh = false;
  legend();
  sidebar();
  status();
  runPine();
  ict.reset();
  drawing.load();
}
function legend() {
  const b = hover || rows.at(-1);
  if (!b) {
    $("ohlc").textContent = "";
    for (const a of averages) a.output.textContent = "";
    return;
  }
  const color = b.close >= b.open ? "var(--green)" : "var(--red)";
  $("ohlc").innerHTML = ["开", "高", "低", "收", "量"]
    .slice(0, specs[symbol].index ? 4 : 5)
    .map(
      (k, i) =>
        k +
        ' <span style="color:' +
        color +
        '">' +
        (i < 4 ? fmt([b.open, b.high, b.low, b.close][i]) : b.volume) +
        "</span>",
    )
    .join("　");
  for (const a of averages)
    a.output.textContent = a.series.options().visible ? fmt(b[a.n]) : "";
}
chart.subscribeCrosshairMove((e) => {
  hover = e.time ? rows[e.logical] : null;
  legend();
});
function onTrade(s, t) {
  trade(data[s], t, live);
  data[s].lastTick = t.time;
  if (!live) {
    const q = data[s];
    append(
      q.days,
      {
        time: tradingDay(t.time),
        open: t.price,
        high: t.price,
        low: t.price,
        close: t.price,
        volume: t.volume,
      },
      DAY,
    );
  }
  if (replay.active) return;
  if (s === symbol && !(period >= DAY && live)) {
    const b = {
      time: period >= DAY ? tradingDay(t.time) : t.time,
      open: t.price,
      high: t.price,
      low: t.price,
      close: t.price,
      volume: t.volume,
    };
    append(rows, b, period);
    $("replay").disabled = rows.length < 2;
    refresh = true;
  }
  dirty = true;
}
function paint() {
  if (refresh && rows.length) {
    const b = rows.at(-1);
    if (
      !replay.active &&
      rows.length > 1 &&
      candles.dataByIndex(rows.length - 2) == null
    ) {
      reload(false);
    } else {
      candles.update(b);
      curve.update(point(b));
      if (!specs[symbol].index) volume.update(vol(b));
      for (const a of averages)
        a.series.update({
          time: b.time,
          value: (b[a.n] = ema(b, rows.length - 1, a.n)),
        });
    }
    $("empty").textContent = "";
    refresh = false;
  }
  legend();

  if (performance.now() - lastSide > 220 || !refreshSide) {
    sidebar();
    lastSide = performance.now();
    refreshSide = true;
    dirty = false;
  }
}
let lastSide = 0,
  refreshSide = false;
function spark(q) {
  const arr = q.minutes.slice(-55).map((b) => b.close);
  if (!arr.length) return "";
  const low = Math.min(...arr),
    range = Math.max(...arr) - low || 1;
  return (
    '<svg viewBox="0 0 55 26" preserveAspectRatio="none"><polyline fill="none" stroke="currentColor" stroke-width="1.4" points="' +
    arr.map((v, i) => i + "," + (24 - ((v - low) * 21) / range)).join(" ") +
    '"/></svg>'
  );
}
function sidebar() {
  if (replay.active) return;
  let html = "";
  for (const s of symbols) {
    const q = data[s],
      sec = q.seconds.at(-1),
      min = q.minutes.at(-1),
      latest = (min?.time ?? 0) > (sec?.time ?? 0) ? min : sec,
      price =
        q.tape[0] &&
        q.tape[0].time >= (latest?.time ?? 0) &&
        (!q.snapshot || q.lastTick)
          ? q.tape[0].price
          : (q.snapshot ?? latest?.close ?? q.days.at(-1)?.close);
    const diff = price - q.prev,
      sign = diff > 0 ? "+" : "",
      pct = Number.isFinite(diff)
        ? sign + ((100 * diff) / q.prev).toFixed(2) + "%"
        : "—";
    const c = diff >= 0 ? "up" : diff < 0 ? "down" : "";
    html +=
      '<button class="row ' +
      (symbol === s ? "selected" : "") +
      '" data-s="' +
      s +
      '"><span><b>' +
      s +
      '</b></span><span class="' +
      c +
      '">' +
      spark(q) +
      "</span><span>" +
      fmt(price) +
      '</span><span class="' +
      c +
      '">' +
      pct +
      "</span></button>";
    if (s !== symbol) continue;
    const { index, exchange, tick, multiplier } = specs[s];
    $("tapeTitle").textContent = index ? "指数更新" : "逐笔成交";
    $("tapePrice").textContent = index ? "点位" : "价格";
    $("tapeSize").textContent = index ? "变动" : "数量";
    $("detail").innerHTML =
      "<b>" +
      s +
      "</b><small>" +
      name(s) +
      " · " +
      exchange +
      (index ? "" : " · " + month) +
      '</small><div class="price">' +
      fmt(price) +
      " <small>" +
      (index ? "点" : "USD") +
      '</small></div><span class="' +
      c +
      '">' +
      sign +
      fmt(diff) +
      "　" +
      pct +
      "</span>" +
      (index
        ? ""
        : '<div class="quotes"><div class="up"><span>买价 BID</span>' +
          fmt(q.bid) +
          '</div><div class="down"><span>卖价 ASK</span>' +
          fmt(q.ask) +
          "</div></div>") +
      '<div class="stat"><small>昨收</small>' +
      fmt(q.prev) +
      "</div>" +
      (index
        ? ""
        : '<div class="stat"><small>每跳价值</small>$' +
          fmt(multiplier * tick) +
          "</div>");
    const last = q.seconds.at(-1) ?? q.minutes.at(-1);
    $("tape").innerHTML = q.tape.length
      ? q.tape
          .map(
            (t, i) =>
              '<div class="prints"><span>' +
              clock(t.time) +
              '</span><span class="' +
              (t.up ? "up" : "down") +
              '">' +
              fmt(t.price) +
              "</span><span>" +
              (index ? fmt(t.price - q.tape[i + 1]?.price) : t.volume) +
              "</span></div>",
          )
          .join("")
      : '<div class="idle">' +
        (last ? "历史 K 线截至 " + zone.stamp(last.time) + "<br>" : "") +
        (index ? "等待指数点位更新" : "等待逐笔成交") +
        "</div>";
  }
  $("watch").innerHTML = html;
}
function status() {
  const now = Math.floor(Date.now() / 1000),
    age = now - (data[symbol].lastTick || 0);
  zone.update(now);
  $("feed").textContent = replay.active
    ? "历史回放"
    : !live
      ? "模拟行情"
      : offline
        ? "本地离线"
        : !connected
          ? socket?.readyState === 3
            ? "IBKR 已断开"
            : "连接中…"
          : period >= DAY
            ? "IBKR 日线快照"
            : age > 15
              ? specs[symbol].index
                ? "IBKR 等待更新"
                : "IBKR 等待成交"
              : specs[symbol].index
                ? "IBKR 指数"
                : "IBKR 实时";
  $("feed").classList.toggle(
    "live",
    !replay.active && period < DAY && live && connected && age <= 15,
  );
  $("feed").classList.toggle("local", offline && !replay.active);
  $("source").textContent = !live
    ? "模拟"
    : offline
      ? "本地记录"
      : connected && age <= 15
        ? "IBKR"
        : "暂无更新";
  $("diagnostic").textContent =
    storageError || warning || data[symbol].error || "";
  $("notice").textContent = replay.active
    ? ""
    : period >= DAY && data[symbol].dailyError && rows.length
      ? data[symbol].dailyError
      : storageError || warning || data[symbol].error || "";
}
setInterval(status, 1000);
setInterval(() => {
  if (live) return;
  for (const s of symbols) {
    const { tick, index, scale } = specs[s];
    const q = data[s],
      price = Math.max(
        tick,
        q.tape[0].price +
          Math.round(
            (Math.random() - 0.5) * Math.max(2, (1.5 * scale) / tick),
          ) *
            tick,
      );
    if (!index) {
      q.bid = price - tick;
      q.ask = price + tick;
    }
    onTrade(s, {
      price,
      time: Math.floor(Date.now() / 1000),
      volume: index ? 0 : 1 + Math.floor(Math.random() ** 3 * 14),
    });
  }
}, 650);
function frame(t) {
  if (dirty && t - lastPaint > 90) {
    paint();
    lastPaint = t;
  }
  requestAnimationFrame(frame);
}
function connect(mode) {
  socket?.close();
  socket = null;
  offline = mode === "offline";
  live = mode !== "demo";
  cacheReady = false;
  storageError = "";
  connected = false;
  warning = "";
  month = live ? $("month").value : quarter();
  data = live ? empty() : demo();
  archive.reset();
  reload();
  status();
  if (!live) return;
  const ws = (socket = new WebSocket("ws://" + location.host));
  ws.onopen = () =>
    ws.send(JSON.stringify({ port: +$("port").value, month, offline }));
  ws.onclose = () => {
    if (socket === ws) {
      connected = false;
      archive.reset();
      warning =
        warning ||
        "连接已断开，请检查 TWS / Gateway 及端口，点击顶部状态重新连接";
      status();
    }
  };
  ws.onmessage = ({ data: raw }) => {
    if (socket !== ws) return;
    const message = JSON.parse(raw);
    const {
      s,
      key,
      value,
      rows: history,
      error,
      ready,
      tick,
      dailyError,
    } = message;
    if (message.storageError) {
      storageError = message.storageError;
      archive.reset();
      status();
      return;
    }
    if (message.fallback) {
      connected = false;
      offline = true;
      warning = warning || message.fallback + " · 已切换至本地数据";
      archive.reset();
      if (!replay.active) reload(false);
      return;
    }
    if (message.cacheReady) {
      cacheReady = true;
      if (!replay.active) reload();
      return;
    }
    if (message.summary) {
      const { prev, tape } = message.summary;
      data[s].prev = prev;
      data[s].tape = tape.map((t, i) => ({
        ...t,
        up: t.price >= (tape[i + 1]?.price ?? t.price),
      }));
      return;
    }
    if (message.before) archive.done(message);
    if (message.pageEnd) return;
    if (message.historyError) {
      data[s].error = message.historyError;
      status();
      return;
    }
    if (error) {
      if (s) {
        data[s].error = error;
        status();
        return;
      }
      warning = error.includes("ECONNREFUSED")
        ? "无法连接本机端口 " +
          $("port").value +
          "，请检查 TWS 或 Gateway 的 API 设置。"
        : error;
      status();
      return;
    }
    if (ready) {
      connected = true;
      requestDays();
      status();
      return;
    }
    const q = data[s];
    if (message.cached && !cacheReady) {
      q[key] = history;
      return;
    }
    if (dailyError || key === "days") {
      if (history?.length) {
        q.days = history;
        q.dailyError = "";
      } else q.dailyError = dailyError || "IBKR 未返回日线";
      if (!replay.active && s === symbol && period >= DAY) reload(!rows.length);
      return;
    }
    if (tick) onTrade(s, tick);
    else if (history) {
      // Database pages already include committed ticks, so replace equal
      // timestamps rather than summing overlapping bars in the browser.
      const all = new Map(q[key].map((b) => [b.time, b]));
      for (const b of history) all.set(b.time, b);
      q[key] = [...all.values()].sort((a, b) => a.time - b.time);
      if (!replay.active && s === symbol && key === sourceKey(period)) {
        const range = chart.timeScale().getVisibleLogicalRange();
        const anchor = rows[0]?.time;
        const preserve = range && rows.length > 20;
        reload(!preserve);
        if (preserve) {
          const shift = rows.findIndex((b) => b.time === anchor);
          if (shift >= 0)
            chart.timeScale().setVisibleLogicalRange({
              from: range.from + shift,
              to: range.to + shift,
            });
        }
      }
    } else q[key] = value;
    if (!replay.active) dirty = true;
  };
}
for (let i = -1; i < 8; i++) {
  const m = +month.slice(4) - 1 + i * 3,
    d = new Date(+month.slice(0, 4), m, 1);
  const v = d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0");
  $("month").add(new Option(v, v, i === 0, i === 0));
}
click("settings", () => {
  $("config").returnValue = "";
  $("config").showModal();
});
click("feed", $("settings").onclick);
$("config").onclose = () => {
  if (["demo", "ib", "offline"].includes($("config").returnValue))
    connect($("config").returnValue);
};
click("instrument", () => {
  $("pick").returnValue = "";
  $("pick").showModal();
});
$("pick").onclose = () => {
  if (symbols.includes($("pick").returnValue)) {
    symbol = $("pick").returnValue;
    reload();
  }
};
click("watch", (e) => {
  const s = e.target.closest("button")?.dataset.s;
  if (s) {
    symbol = s;
    reload();
  }
});
click("periods", (e) => {
  if (e.target.dataset.p) {
    period = +e.target.dataset.p;
    reload();
  }
});
click("style", () => {
  lineMode = !lineMode;
  candles.applyOptions({ visible: !lineMode });
  curve.applyOptions({ visible: lineMode });
  $("style").classList.toggle("active", lineMode);
});
const aside = document.querySelector("aside");
aside.hidden = innerWidth <= 970;
click("side", () => (aside.hidden = !aside.hidden));
click("full", () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen(),
);
click("fit", resetView);
click("latest", () => chart.timeScale().scrollToRealTime());
click("ind", () => $("options").showModal());
for (const [series, label] of [
  ...averages.map((a) => [a.series, "EMA " + a.n]),
  [volume, "成交量"],
]) {
  const el = document.createElement("label");
  if (series === volume) el.id = "volumeOption";
  el.textContent = label;
  const check = document.createElement("input");
  check.type = "checkbox";

  const average = averages.find((a) => a.series === series);
  const key = average ? "ema" + average.n : "volume";
  const entry = document.createElement("span");
  const name = document.createElement("span");
  name.textContent = label;
  entry.append(name);
  if (average) {
    entry.style.color = average.color;
    average.output = document.createElement("span");
    entry.append(average.output);
  } else entry.id = "volLegend";
  $("values").append(entry);
  const saved = localStorage.getItem("indicator-" + key);
  check.checked = saved === null ? series.options().visible : saved === "true";
  series.applyOptions({ visible: check.checked });
  const show = switcher(entry, key, label, check.checked, (on) => {
    check.checked = on;
    check.onchange();
  });
  check.onchange = () => {
    series.applyOptions({ visible: check.checked });
    if (series === volume) priceMargins();
    show(check.checked);
    localStorage.setItem("indicator-" + key, String(check.checked));
    legend();
  };
  el.append(check);
  $("checks").append(el);
}

const replay = setupReplay({
  chart,
  getRows: () => rows,
  format: formatTime,
  dateOf: (t) =>
    period >= DAY ? calendarLabel(t, DAY) : zone.stamp(t).slice(0, 10),
  groupDates: () => period > DAY,
  lastDate: () =>
    period >= DAY ? calendarLabel(data[symbol].days.at(-1).time, DAY) : null,
  display: (slice) => reload(true, slice),
  advance: (b) => {
    rows.push(b);
    hover = null;
    refresh = true;
    paint();
    chart
      .timeScale()
      .scrollToPosition(period >= DAY && rows.length < 60 ? 2 : 8, false);
    runPine();
    ict.refresh();
  },
  restore: () => reload(),
});
const archive = archiveControls({
  chart,
  current: () => ({
    symbol,
    period,
    source: data[symbol],
    real: live,
    playing: replay.active,
  }),
  request: (msg) => {
    if (socket?.readyState !== 1) return false;
    socket.send(JSON.stringify(msg));
    return true;
  },
  offline: () => connect("offline"),
  stats: () => {
    $("storageInfo").textContent = "正在读取本地数据库…";
    const dbSocket = new WebSocket("ws://" + location.host);
    dbSocket.onopen = () => dbSocket.send(JSON.stringify({ stats: true }));
    dbSocket.onmessage = ({ data }) => {
      const response = JSON.parse(data);
      if (!response.stats) {
        $("storageInfo").textContent = response.storageError;
        return;
      }
      inventory(response.stats);
      for (const { series } of response.stats.bars) {
        if (
          /^20\d{4}$/.test(series) &&
          !Array.from($("month").options).some((o) => o.value === series)
        )
          $("month").add(new Option(series, series));
      }
    };
    dbSocket.onerror = () => ($("storageInfo").textContent = "本地服务未连接");
  },
});
const drawing = setupDrawings({
  tick: () => specs[symbol].tick,
  chart,
  series: () => (lineMode ? curve : candles),
  bars: () => rows,
  interval: () => period,
  stamp: (t) =>
    period >= DAY
      ? new Date(t * 1000).toISOString().slice(0, 19).replace("T", " ")
      : zone.stamp(t),
  key: () =>
    [
      replay.active ? "replay" : "draw",
      live,
      specs[symbol].index ? "index" : period >= DAY ? "continuous" : month,
      symbol,
    ].join("-"),
});
const activeSeries = () => (lineMode ? curve : candles);
const ict = setupICT(
  chart,
  activeSeries,
  () => rows,
  () => period,
  () => symbol,
);
const pineGraphics = createGraphics(
  chart,
  activeSeries,
  () => rows,
  () => period,
);
const examples = {
  EMA: '//@version=5\nindicator("EMA 50", overlay=true)\nlength = input.int(50, "Length")\nplot(ta.ema(close, length), "EMA", color=color.purple, linewidth=2)',
  RSI: '//@version=5\nindicator("RSI", overlay=false)\nplot(ta.rsi(close, 14), "RSI", color=color.orange)\nplot(70, "Upper", color=color.gray)\nplot(30, "Lower", color=color.gray)',
  布林带:
    '//@version=5\nindicator("Bollinger Bands", overlay=true)\nbasis = ta.sma(close, 20)\ndev = ta.stdev(close, 20) * 2\nplot(basis + dev, "Upper", color=color.aqua)\nplot(basis - dev, "Lower", color=color.aqua)',
};
const editor = document.querySelector("#editor textarea");
let code = localStorage.getItem("pine") || "",
  worker,
  timeout,
  busy = false,
  plots = [],
  lastRun = 0;

let pineVisible = localStorage.getItem("indicator-pine") !== "false";
const showPine = switcher(
  $("pineLegend"),
  "pine",
  "Pine 指标",
  pineVisible,
  (on) => {
    setPineVisible(on);
    if (on) runPine();
    else {
      cancelPine();
      removePlots();
      $("scriptState").textContent = "Pine · 已隐藏";
    }
  },
);
function setPineVisible(on) {
  pineVisible = on;
  localStorage.setItem("indicator-pine", String(on));
  showPine(on);
  $("pineLegend").hidden = !code;
  $("pineName").textContent =
    code.match(/indicator\s*\(\s*(?:title\s*=\s*)?['"]([^'"]+)['"]/)?.[1] ||
    "Pine";
}
setPineVisible(pineVisible);
editor.value = code || examples.EMA;
$("examples").onchange = (e) => {
  if (examples[e.target.value]) editor.value = examples[e.target.value];
  e.target.value = "";
};
function toggle(open) {
  $("editor").hidden = !open;
  $("pine").classList.toggle("active", open);
}
click("custom", () => toggle(true));
click("pine", () => toggle($("editor").hidden));
click("closeEditor", () => toggle(false));
function removePlots() {
  pineGraphics(null);
  plots.forEach((p) => chart.removeSeries(p));
  plots = [];
}
function cancelPine() {
  clearTimeout(timeout);
  worker?.terminate();
  worker = null;
  busy = false;
}
function failed(message) {
  cancelPine();
  removePlots();
  code = "";
  $("pineLegend").hidden = true;
  $("result").textContent = message;
  $("scriptState").textContent = "脚本错误";
}
function runPine() {
  if (!pineVisible || !code || !rows.length || busy) return;
  busy = true;
  lastRun = rows.at(-1).time;
  worker ??= new Worker(new URL("./pine.js", import.meta.url), {
    type: "module",
  });
  worker.onerror = (e) => failed(e.message);
  worker.onmessage = ({ data: r }) => {
    clearTimeout(timeout);
    busy = false;
    if (r.error?.includes("未找到有效") && rows.length < 1500) {
      removePlots();
      $("scriptState").textContent = "Pine · 等待更多 K 线";
      $("result").textContent = r.error;
      return;
    }
    if (r.error) return failed(r.error);
    try {
      if (plots.length !== r.plots.length) {
        removePlots();
        for (const p of r.plots)
          plots.push(
            chart.addSeries(
              LineSeries,
              {
                ...lineOpts,
                color: /^#[a-f0-9]{6,8}$/i.test(p.color)
                  ? chartInk(p.color)
                  : "#8449c8",
              },
              r.overlay ? 0 : 1,
            ),
          );
        if (!r.overlay) chart.panes()[1].setStretchFactor(0.35);
      }
      r.plots.forEach((p, i) => plots[i].setData(p.points));
      pineGraphics(r.graphics);
      localStorage.setItem("pine", code);
      $("result").textContent =
        "运行成功 · " + (r.plots.map((p) => p.name).join(" / ") || "图形叠加");
      $("scriptState").textContent = plots.length
        ? "Pine · " + plots.length + " 条线"
        : "Pine · 图形叠加";
    } catch (e) {
      failed(e.message);
    }
  };
  timeout = setTimeout(() => failed("运行超时，已停止脚本"), 6000);
  worker.postMessage({ bars: rows.slice(-1500), symbol, period, code });
}
click("run", () => {
  cancelPine();
  removePlots();
  code = editor.value.trim();
  setPineVisible(true);
  if (!code) return failed("请输入脚本");
  $("result").textContent = rows.length ? "计算中…" : "等待数据";
  runPine();
});
click("stop", () => {
  cancelPine();
  code = "";
  setPineVisible(true);
  removePlots();
  localStorage.removeItem("pine");
  $("result").textContent = $("scriptState").textContent = "";
});
let lastPineUpdate = 0;
setInterval(() => {
  if (
    rows.at(-1)?.time !== lastRun ||
    (!replay.active &&
      period < DAY &&
      data[symbol].tape.length &&
      Date.now() - lastPineUpdate > 2000)
  ) {
    lastPineUpdate = Date.now();
    runPine();
  }
}, 500);
if (startOffline) connect("offline");
else if (startIB) connect("ib");
else reload();
status();
requestAnimationFrame(frame);
