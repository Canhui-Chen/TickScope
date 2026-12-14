import { switcher } from "./chart-controls.js";
import source from "./indicators/ICT-Concepts-LuxAlgo.pine?raw";
import { createGraphics } from "./pine-graphics.js";

import { settings } from "./ict-settings.js";
import { model, visible, shading } from "./ict-model.js";
const $ = (id) => document.getElementById(id);
export function setupICT(chart, series, bars, interval, symbol) {
  const paint = createGraphics(chart, series, bars, interval);
  const toggle = $("ictEnabled"),
    state = $("ictState");
  const saved = JSON.parse(localStorage.getItem("ict-settings") || "{}");
  const params = new URLSearchParams(location.hash.slice(1));
  toggle.checked = params.get("ict") === "1" || saved.enabled === true;
  if (params.has("ict")) {
    params.delete("ict");
    history.replaceState(
      null,
      "",
      location.pathname + location.search + (params.size ? "#" + params : ""),
    );
  }

  let shown = saved.shown !== false;
  const show = switcher($("ictLegend"), "ict", "ICT Concepts", shown, (on) => {
    shown = on;
    change();
  });
  const schema = model(source);
  let prefs = schema.normalize(saved);
  let worker,
    timeout,
    busy = false,
    code = source,
    failed = false,
    last = "";

  function configure() {
    code = schema.compile(prefs);
    localStorage.setItem(
      "ict-settings",
      JSON.stringify({ ...prefs, shown, enabled: toggle.checked }),
    );
  }
  function clear() {
    clearTimeout(timeout);
    worker?.terminate();
    worker = null;
    busy = false;
    last = "";
    paint(null);
  }
  function error(message) {
    clear();
    failed = true;
    state.textContent = "ICT · " + message;
    $("ictInfo").textContent = message;
  }
  function refresh() {
    const rows = bars(),
      end = rows.at(-1);
    if (
      !shown ||
      !visible(prefs, interval()) ||
      !toggle.checked ||
      !end ||
      busy ||
      failed
    )
      return;
    const revision = [
      rows.length,
      end.time,
      end.high,
      end.low,
      end.close,
      end.volume,
    ].join("/");
    if (revision === last) return;
    last = revision;
    busy = true;
    worker ??= new Worker(new URL("./pine.js", import.meta.url), {
      type: "module",
    });
    worker.onerror = (e) => error(e.message);
    const sample = rows.slice(-1500);
    worker.onmessage = ({ data }) => {
      clearTimeout(timeout);
      busy = false;
      if (data.error) return error(data.error);
      const g = data.graphics;
      g.shading = shading(prefs, sample);
      for (const key of ["lines", "labels", "boxes", "markers"])
        if (!prefs[key]) g[key] = [];
      g.style = prefs;
      paint(g);
      state.textContent =
        "ICT Concepts [LuxAlgo] · " +
        g.lines.length +
        " 线 · " +
        g.boxes.length +
        " 区 · " +
        g.labels.length +
        " 标签";
      $("ictInfo").textContent =
        "已运行 · " + Math.min(rows.length, 1500) + " 根 K 线";
    };
    timeout = setTimeout(() => error("计算超时，请减少显示项目"), 15000);
    worker.postMessage({
      bars: sample,
      symbol: symbol(),
      period: interval(),
      code,
    });
  }
  function reset() {
    clear();
    failed = false;
    state.hidden = $("ictLegend").hidden = !toggle.checked;
    show(shown);
    if (toggle.checked && !shown) {
      state.textContent = "ICT Concepts [LuxAlgo]";
      $("ictInfo").textContent = "已隐藏";
      return;
    }
    state.textContent =
      "ICT Concepts [LuxAlgo] · " + (bars().length ? "计算中…" : "等待行情");
    $("ictInfo").textContent = toggle.checked ? "等待计算" : "未启用";
    if (toggle.checked && !visible(prefs, interval())) {
      state.textContent = "ICT Concepts [LuxAlgo] · 当前周期已隐藏";
      $("ictInfo").textContent = "当前周期已隐藏";
      return;
    }
    refresh();
  }
  function change() {
    configure();
    reset();
  }
  toggle.onchange = () => {
    shown = true;
    change();
  };
  settings(
    schema,
    () => prefs,
    (p) => {
      prefs = p;
      shown = true;
      toggle.checked = true;
      change();
    },
  );
  configure();
  setInterval(refresh, 1500);
  return { reset, refresh };
}
