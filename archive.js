import { sourceKey, calendarLabel, DAY } from "./calendar.js";
const $ = (id) => document.getElementById(id);
const names = { days: "日线", minutes: "分钟", seconds: "秒线" };
export function inventory(stats) {
  $("storageInfo").textContent =
    "SQLite · " +
    (stats.bytes / 1048576).toFixed(2) +
    " MB · " +
    stats.ticks.toLocaleString() +
    " 条逐笔 / 指数更新 · " +
    stats.gaps +
    " 段待补数据";
  const rows = stats.bars.map((b) => {
    const series = { INDEX: "指数", CONT: "连续" }[b.series] || b.series;
    return (
      "<tr><td>" +
      b.symbol +
      " · " +
      series +
      "</td><td>" +
      names[b.kind] +
      "</td><td>" +
      b.total.toLocaleString() +
      "</td><td>" +
      calendarLabel(b.first, DAY) +
      " — " +
      calendarLabel(b.last, DAY) +
      "</td></tr>"
    );
  });
  $("inventory").innerHTML = rows.length
    ? "<table><thead><tr><th>品种</th><th>周期</th><th>根数</th><th>日期范围 · UTC</th></tr></thead><tbody>" +
      rows.join("") +
      "</tbody></table>"
    : "还没有已保存的行情，连接 IBKR 后会自动写入。";
}
export function archiveControls({ current, request, offline, stats, chart }) {
  let timer,
    gesture = 0,
    autoKey = "",
    loading = "",
    note = "";
  const identity = () => {
    const { symbol, period, source } = current();
    const key = sourceKey(period);
    return [symbol, key, source[key][0]?.time].join(":");
  };
  function show() {
    const { real, playing, source, period } = current();
    const key = sourceKey(period);
    $("library").hidden = playing;
    $("older").hidden =
      !real || playing || key === "days" || !source[key].length;
    $("older").disabled = !!loading;
    $("older").textContent = loading ? "加载中…" : "更早";
    $("dbLabel").textContent = note || "本地数据";
  }
  function message(msg) {
    clearTimeout(timer);
    note = msg;
    show();
    timer = setTimeout(() => {
      note = "";
      show();
    }, 5000);
  }
  function reset() {
    loading = autoKey = note = "";
    gesture = 0;
    show();
  }
  function older() {
    const { real, playing, source, period, symbol } = current();
    const key = sourceKey(period),
      before = source[key][0]?.time;
    if (!real || playing || loading || !before || key === "days") return;
    autoKey = identity();
    if (request({ s: symbol, key, before })) {
      loading = autoKey;
      show();
    } else message("本地服务未连接");
  }
  function done({ s, key, before, pageEnd, cached, rows }) {
    if (loading !== [s, key, before].join(":")) return;
    loading = "";
    message(pageEnd || (cached ? "本地 +" : "IBKR +") + rows.length + " 根");
  }
  for (const event of ["pointerdown", "wheel", "touchstart"]) {
    $("chart").addEventListener(
      event,
      () => {
        gesture = Date.now();
      },
      { passive: true },
    );
  }
  chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
    if (
      range &&
      range.from < 18 &&
      Date.now() - gesture < 2500 &&
      identity() !== autoKey
    )
      older();
  });
  $("older").onclick = older;
  $("library").onclick = () => {
    $("storage").showModal();
    stats();
  };
  $("refreshStorage").onclick = stats;
  $("openOffline").onclick = offline;
  return { show, reset, done, message };
}
