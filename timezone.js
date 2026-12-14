const cities = {
  "Asia/Shanghai": "上海 / 北京",
  "America/Chicago": "芝加哥",
  "America/New_York": "纽约",
  "America/Los_Angeles": "洛杉矶",
  "America/Denver": "丹佛",
  "America/Toronto": "多伦多",
  "Europe/London": "伦敦",
  "Europe/Paris": "巴黎",
  "Europe/Berlin": "柏林",
  "Europe/Zurich": "苏黎世",
  "Asia/Tokyo": "东京",
  "Asia/Hong_Kong": "香港",
  "Asia/Taipei": "台北",
  "Asia/Singapore": "新加坡",
  "Asia/Seoul": "首尔",
  "Asia/Dubai": "迪拜",
  "Asia/Kolkata": "孟买",
  "Australia/Sydney": "悉尼",
};
const exchange = "America/Chicago";
const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
// Test both UTC offsets around a DST transition. Preserve the original
// occurrence of a repeated wall clock time whenever possible.
export function parseWallTime(value, stamp, original) {
  const wall = value.length === 16 ? value + ":00" : value;
  const utc = Date.parse(wall + "Z") / 1000;
  if (!Number.isFinite(utc)) return null;
  const offset = (t) => Date.parse(stamp(t).replace(" ", "T") + "Z") / 1000 - t;
  for (const t of [original, utc - 86400, utc + 86400]) {
    const candidate = utc - offset(t);
    if (stamp(candidate).replace(" ", "T") === wall) return candidate;
  }
  return null;
}
export function formatter(timeZone) {
  const date = new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const offset = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "shortOffset",
  });
  return {
    stamp: (t) => date.format(t * 1000).replace(",", ""),
    offset: (t) =>
      offset
        .formatToParts(t * 1000)
        .find((p) => p.type === "timeZoneName")
        .value.replace("GMT", "UTC"),
  };
}
export function setupZone(onChange) {
  let venue = "CME";
  const $ = (id) => document.getElementById(id);
  const list = [
    ...new Set([
      "exchange",
      "local",
      "UTC",
      ...Object.keys(cities),
      ...Intl.supportedValuesOf("timeZone"),
    ]),
  ];
  let id = localStorage.getItem("timeZone") || "Asia/Shanghai";
  if (!list.includes(id)) id = "Asia/Shanghai";
  const zone = (k) => (k === "exchange" ? exchange : k === "local" ? local : k);
  const label = (k) =>
    k === "exchange"
      ? "交易所 · " + venue + " 芝加哥"
      : k === "local"
        ? "本机 · " + (cities[local] || local)
        : k === "UTC"
          ? "协调世界时"
          : cities[k] || k.replaceAll("_", " ");
  let current = formatter(zone(id));
  const menu = $("zoneMenu"),
    search = $("zoneSearch"),
    results = $("zones");
  const cache = new Map();
  function render() {
    const q = search.value.trim().toLowerCase();
    const frag = document.createDocumentFragment();
    for (const k of list) {
      const title = label(k);
      if (q && !(title + " " + zone(k)).toLowerCase().includes(q)) continue;
      const b = document.createElement("button");
      b.dataset.zone = k;
      b.classList.toggle("active", k === id);
      b.textContent = title;
      b.title = zone(k);
      frag.append(b);
    }
    results.replaceChildren(frag);
    results.scrollTop = 0;
    if (!results.children.length) results.textContent = "未找到时区";
    updateOffsets();
  }
  function updateOffsets() {
    const now = Date.now() / 1000;
    const start = Math.max(0, Math.floor(results.scrollTop / 34) - 1);
    for (const b of Array.from(results.children).slice(start, start + 16)) {
      const tz = zone(b.dataset.zone);
      if (!cache.has(tz)) cache.set(tz, formatter(tz));
      b.dataset.offset = cache.get(tz).offset(now);
    }
  }
  results.onscroll = updateOffsets;
  results.onclick = (e) => {
    const k = e.target.dataset.zone;
    if (!k) return;
    id = k;
    localStorage.setItem("timeZone", id);
    current = formatter(zone(id));
    menu.hidePopover();
    onChange();
  };
  search.oninput = render;
  search.onkeydown = (e) => {
    if (e.key === "Enter") results.firstElementChild?.click();
  };
  menu.ontoggle = () => {
    if (menu.matches(":popover-open")) {
      search.value = "";
      render();
      search.focus();
    }
  };
  $("zoneButton").onclick = () => {
    const r = $("zoneButton").getBoundingClientRect();
    menu.style.right = Math.max(5, innerWidth - r.right) + "px";
    menu.style.bottom = innerHeight - r.top + 5 + "px";
    menu.style.maxHeight = Math.max(160, r.top - 12) + "px";
    menu.togglePopover();
  };
  return {
    setExchange(value) {
      venue = value;
    },
    stamp: (t) => current.stamp(t),
    clock: (t) => current.stamp(t).slice(-8),
    update(t) {
      $("clock").textContent = current.stamp(t).slice(-8);
      $("zoneName").textContent =
        (id === "exchange" ? venue + " · " : id === "local" ? "本机 · " : "") +
        current.offset(t);
      $("zoneButton").title = label(id) + " · " + zone(id);
    },
  };
}
