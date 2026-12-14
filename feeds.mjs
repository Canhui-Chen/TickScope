import { IBApi } from "@stoqey/ib";
import { symbols, specs, contract } from "./instruments.js";
import { ibDate } from "./calendar.js";
import { intervals, now, series } from "./market-store.mjs";
import { planSync, duration, utcEnd, permit } from "./history.mjs";

const validKey = (k) => Object.hasOwn(intervals, k);
const limits = { seconds: 4000, minutes: 6000, days: 12000 };
const barSize = { seconds: "1 secs", minutes: "1 min", days: "1 day" };
const send = (ws, msg) => {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg));
};
const parse = (raw) => {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export function attachFeeds(wss, db) {
  const rooms = new Map(),
    owners = new Map();
  function report(e) {
    console.error("SQLite", e.message);
    for (const ws of wss.clients)
      send(ws, {
        storageError: "数据库读写失败，请检查磁盘空间。" + e.message,
      });
  }
  function flush() {
    try {
      db.flush();
    } catch (e) {
      report(e);
    }
  }
  const writer = setInterval(flush, 500);
  function start(conf, roomKey) {
    const { month, port } = conf;
    const ib = new IBApi({ host: "127.0.0.1", port });
    const room = {
      clients: new Set(),
      ready: false,
      quotes: new Map(),
      start: () => ib.connect(1000 + Math.floor(Math.random() * 20000)),
      stop,
      older,
      days,
    };
    const pending = new Map(),
      queue = [],
      tasks = new Map(),
      lastDays = new Map(),
      lastIndex = new Map();
    let seq = 100,
      closed = false;
    const broadcast = (msg) => {
      for (const ws of room.clients) send(ws, msg);
    };
    const init = setTimeout(() => stop("TWS 握手超时"), 12000);
    const pump = setInterval(dispatch, 350);
    function stop(reason) {
      if (closed) return;
      closed = true;
      room.ready = false;
      clearTimeout(init);
      clearInterval(pump);
      for (const task of pending.values()) clearTimeout(task.timer);
      rooms.delete(roomKey);
      for (const [k, v] of owners) if (v === room) owners.delete(k);
      if (reason) broadcast({ fallback: reason });
      flush();
      ib.disconnect();
    }
    function owns(s) {
      const id = s + series(s, month, "seconds");
      if (!owners.has(id)) owners.set(id, room);
      return owners.get(id) === room;
    }
    function tick(s, t) {
      if (closed) return;
      if (owns(s)) db.enqueue(s, month, t);
      broadcast({ s, tick: t });
    }
    function quote(s, key, value) {
      const msg = { s, key, value };
      room.quotes.set(s + key, msg);
      if (key === "prev")
        try {
          db.quote(s, month, value);
        } catch (e) {
          report(e);
        }
      broadcast(msg);
    }
    function schedule(t, priority = false) {
      if (closed) return;
      const tag = [t.s, t.key, t.before || 0].join(":");
      if (tasks.has(tag)) {
        if (t.manual) tasks.get(tag).notifyPage = true;
        return;
      }
      tasks.set(tag, t);
      t.tag = tag;
      if (priority) queue.unshift(t);
      else queue.push(t);
    }
    function days(s) {
      if (Date.now() - (lastDays.get(s) || 0) < 55000) return;
      schedule(planSync(db, s, month, "days", now()), true);
    }
    function older(s, key, before) {
      schedule(
        { s, key, before, manual: true, duration: duration(key, null, before) },
        true,
      );
    }
    function dispatch() {
      if (!room.ready || closed || pending.size >= 5 || !queue.length) return;
      const i = queue.findIndex((t) =>
        permit(
          [
            t.s,
            series(t.s, month, t.key),
            t.key,
            t.before || 0,
            t.duration,
          ].join("/"),
          t.key,
        ),
      );
      if (i < 0) return;
      const t = queue.splice(i, 1)[0],
        id = seq++;
      t.cutoff = now();
      t.rows = [];
      pending.set(id, t);
      t.timer = setTimeout(() => {
        if (!pending.has(id)) return;
        finish(id, "历史数据请求超时");
        ib.cancelHistoricalData(id);
      }, 90000);
      try {
        ib.reqHistoricalData(
          id,
          contract(t.s, t.key === "days" ? undefined : month),
          t.before ? utcEnd(t.before) : "",
          t.duration,
          barSize[t.key],
          "TRADES",
          false,
          t.key === "days" ? 1 : 2,
          false,
        );
      } catch (e) {
        finish(id, e.message);
      }
    }
    function finish(id, error) {
      const t = pending.get(id);
      if (!t || closed) return;
      const { s, key, before, manual, window } = t;
      clearTimeout(t.timer);
      pending.delete(id);
      tasks.delete(t.tag);
      if (error || !t.rows.length) {
        const msg = error || "没有更早的数据";
        if (manual || t.notifyPage) broadcast({ s, key, before, pageEnd: msg });
        else if (key === "days")
          broadcast({ s, dailyError: s + " 日线 " + msg });
        else broadcast({ s, historyError: msg, key });
        return;
      }
      const rows = t.rows.sort((a, b) => a.time - b.time);
      try {
        db.save(s, month, key, rows, t.cutoff, window);
        if (key === "days") lastDays.set(s, Date.now());
        // Return committed values, including any live ticks received in flight.
        const saved = db.page(s, month, key, before, limits[key]);
        if (manual && !saved.length)
          broadcast({ s, key, before, pageEnd: "已到可用历史起点" });
        else broadcast({ s, key, rows: saved, before, synced: true, manual });
        if (!manual && key !== "days") {
          const gap = db.pending(s, month, key);
          if (gap && (!before || gap.until < before)) {
            schedule({
              s,
              key,
              window: gap,
              before: gap.until,
              duration: duration(key, gap.start, gap.until),
            });
          }
        }
      } catch (e) {
        report(e);
        broadcast({ s, key, rows, before, manual });
      }
    }
    ib.on("error", (e, code, id) => {
      if (closed || [2104, 2106, 2158, 2107, 2108].includes(code)) return;
      const message = [code, e.message || e].filter(Boolean).join(" ");
      if (pending.has(id)) {
        finish(id, message);
        return;
      }
      const s = id >= 10 && id < 30 ? symbols[id % 10] : undefined;
      broadcast({ s, error: [s, message].filter(Boolean).join(" ") });
    });
    ib.on("disconnected", () => stop("IBKR 连接已断开"));
    ib.on("historicalData", (id, date, open, high, low, close, volume) => {
      const t = pending.get(id);
      if (!t || closed) return;
      if (String(date).startsWith("finished")) return finish(id);
      const time = t.key === "days" ? ibDate(date) : +date;
      if (time > 0 && (!t.before || time < t.before))
        t.rows.push({
          time,
          open,
          high,
          low,
          close,
          volume: specs[t.s].index ? 0 : Math.max(0, +volume),
        });
    });
    ib.on("tickPrice", (id, field, value) => {
      const s = symbols[id % 10];
      if (!s || value <= 0 || closed) return;
      if (specs[s].index) {
        if (field === 9) quote(s, "prev", value);
        if (field === 4 && value !== lastIndex.get(s)) {
          if (lastIndex.has(s))
            tick(s, { time: now(), price: value, volume: 0 });
          else quote(s, "snapshot", value);
          lastIndex.set(s, value);
        }
      } else {
        const key = { 1: "bid", 2: "ask", 9: "prev" }[field];
        if (key) quote(s, key, value);
      }
    });
    ib.on("tickByTickAllLast", (id, type, time, price, size) => {
      if (price > 0 && +time > 0)
        tick(symbols[id % 10], { time: +time, price, volume: +size });
    });
    ib.once("nextValidId", () => {
      if (closed) return;
      clearTimeout(init);
      room.ready = true;
      broadcast({ ready: true });
      symbols.forEach((s, i) => {
        const c = contract(s, month);
        ib.reqMktData(10 + i, c, "", false, false);
        if (!specs[s].index) ib.reqTickByTickData(20 + i, c, "Last", 0, false);
        for (const key of ["minutes", "seconds"]) {
          try {
            schedule(planSync(db, s, month, key, now()));
          } catch (e) {
            report(e);
          }
        }
      });
      // Warm the long-period cache for offline use even if the chart stays intraday.
      for (const s of symbols) schedule(planSync(db, s, month, "days", now()));
    });
    return room;
  }
  wss.on("connection", (ws) => {
    let room;
    ws.on("error", () => ws.close());
    ws.on("close", () => {
      if (!room) return;
      room.clients.delete(ws);
      if (!room.clients.size) room.stop();
    });
    ws.once("message", (raw) => {
      const conf = parse(raw);
      if (conf?.stats) {
        try {
          db.flush();
          send(ws, { stats: db.stats() });
        } catch (e) {
          report(e);
        }
        ws.close();
        return;
      }
      if (
        !/^20\d{2}(03|06|09|12)$/.test(conf?.month) ||
        (!conf.offline && ![7496, 7497, 4001, 4002].includes(conf.port))
      )
        return ws.close();
      const { month } = conf;
      try {
        db.flush();
        for (const s of symbols) {
          for (const key of Object.keys(limits)) {
            const rows = db.page(s, month, key, undefined, limits[key]);
            if (rows.length) send(ws, { s, key, rows, cached: true });
          }
          send(ws, { s, summary: db.summary(s, month) });
        }
        send(ws, { cacheReady: true });
      } catch (e) {
        report(e);
      }
      ws.on("message", (raw) => {
        const req = parse(raw);
        if (!req) return;
        try {
          if (req.stats) {
            db.flush();
            send(ws, { stats: db.stats() });
            return;
          }
          if (req.daily && symbols.includes(req.daily) && room?.ready) {
            room.days(req.daily);
            return;
          }
          const { s, key, before } = req;
          if (
            !symbols.includes(s) ||
            !validKey(key) ||
            !Number.isSafeInteger(before) ||
            before <= 0
          )
            return;
          const rows = db.page(s, month, key, before, limits[key]);
          if (rows.length)
            send(ws, { s, key, before, rows, manual: true, cached: true });
          else if (room?.ready && key !== "days") room.older(s, key, before);
          else
            send(ws, {
              s,
              key,
              before,
              pageEnd: room?.ready ? "已到日线可用起点" : "已到本地数据起点",
            });
        } catch (e) {
          report(e);
        }
      });
      if (conf.offline) return;
      const roomKey = conf.port + ":" + month;
      room = rooms.get(roomKey);
      if (!room) {
        room = start(conf, roomKey);
        rooms.set(roomKey, room);
        room.clients.add(ws);
        room.start();
      } else {
        room.clients.add(ws);
        if (room.ready) send(ws, { ready: true });
        for (const msg of room.quotes.values()) send(ws, msg);
      }
    });
  });
  return () => {
    clearInterval(writer);
    for (const room of rooms.values()) room.stop();
    db.close();
  };
}
