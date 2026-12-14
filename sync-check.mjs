import WebSocket from "ws";
import { quarter } from "./bars.js";
import assert from "node:assert/strict";
const ws = new WebSocket("ws://127.0.0.1:8788", {
  origin: "http://127.0.0.1:8788",
});
const synced = new Set(),
  cache = new Set();
let extra = false,
  earliest,
  live = 0,
  requested = false;
const send = (msg) => ws.send(JSON.stringify(msg));
const timeout = setTimeout(() => {
  console.log("timeout", synced.size, extra);
  process.exit(1);
}, 150000);
ws.on("open", () => send({ month: quarter(), port: 7496 }));
ws.on("message", (buf) => {
  const m = JSON.parse(buf);
  if (
    m.error ||
    m.historyError ||
    m.storageError ||
    m.dailyError ||
    m.fallback ||
    m.pageEnd
  )
    console.log(m);
  if (m.tick) live++;
  if (m.cached) cache.add(m.s + m.key);
  if (m.synced && !m.before) {
    synced.add(m.s + m.key);
    console.log(m.s, m.key, m.rows.length);
    if (m.s === "NQ" && m.key === "minutes") {
      earliest = m.rows[0].time;
      send({ s: m.s, key: m.key, before: earliest });
    }
  }
  if (m.manual) {
    console.log("older", m.rows.length, m.rows.at(-1).time, earliest);
    assert(m.rows.at(-1).time < earliest);
    extra = true;
  }
  if (m.stats) {
    console.log("summary", {
      cached: cache.size,
      synced: synced.size,
      ticks: live,
      stored: m.stats.ticks,
      gaps: m.stats.gaps,
      bytes: m.stats.bytes,
    });
    assert(m.stats.bars.length >= 18);
    clearTimeout(timeout);
    ws.close();
    return;
  }
  if (synced.size === 18 && extra && !requested) {
    requested = true;
    send({ stats: true });
  }
});
