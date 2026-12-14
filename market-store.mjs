import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { specs } from "./instruments.js";
import { DAY } from "./calendar.js";

export const databaseFile = fileURLToPath(
  new URL("./data/market.sqlite", import.meta.url),
);
export const intervals = { seconds: 1, minutes: 60, days: DAY };
export const series = (s, month, key) =>
  specs[s].index ? "INDEX" : key === "days" ? "CONT" : month;
export const now = () => Math.floor(Date.now() / 1000);
export function openStore(file = databaseFile) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
 CREATE TABLE IF NOT EXISTS bars(
  symbol TEXT,series TEXT,kind TEXT,time INTEGER,open REAL NOT NULL,high REAL NOT NULL,low REAL NOT NULL,close REAL NOT NULL,volume REAL NOT NULL,
  PRIMARY KEY(symbol,series,kind,time)
 ) WITHOUT ROWID;
 CREATE TABLE IF NOT EXISTS ticks(
  id INTEGER PRIMARY KEY,symbol TEXT NOT NULL,series TEXT NOT NULL,time INTEGER NOT NULL,price REAL NOT NULL,volume REAL NOT NULL
 );
 CREATE INDEX IF NOT EXISTS tape ON ticks(symbol,series,time DESC,id DESC);
 CREATE TABLE IF NOT EXISTS gaps(
  symbol TEXT,series TEXT,kind TEXT,start INTEGER,until INTEGER NOT NULL,
  PRIMARY KEY(symbol,series,kind,start)
 ) WITHOUT ROWID;
 CREATE TABLE IF NOT EXISTS quotes(symbol TEXT,series TEXT,prev REAL,PRIMARY KEY(symbol,series)) WITHOUT ROWID;
 PRAGMA user_version=1;`);
  const query = (sql) => db.prepare(sql);
  const identity = "symbol=? AND series=? AND kind=?";
  const latest = query(
    "SELECT time FROM bars WHERE " + identity + " ORDER BY time DESC LIMIT 1",
  );
  const read = query(
    "SELECT time,open,high,low,close,volume FROM bars WHERE " +
      identity +
      " AND time<? ORDER BY time DESC LIMIT ?",
  );
  const tape = query(
    "SELECT time,price,volume FROM ticks WHERE symbol=? AND series=? ORDER BY time DESC,id DESC LIMIT 40",
  );
  const tick = query(
    "INSERT INTO ticks(symbol,series,time,price,volume) VALUES(?,?,?,?,?)",
  );
  const quote = query("INSERT OR REPLACE INTO quotes VALUES(?,?,?)");
  const prev = query("SELECT prev FROM quotes WHERE symbol=? AND series=?");
  const add =
    "INSERT INTO bars VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(symbol,series,kind,time) DO UPDATE SET ";
  const replace = query(
    add +
      "open=excluded.open,high=excluded.high,low=excluded.low,close=excluded.close,volume=excluded.volume",
  );
  // IB snapshots can overlap the live subscription. Take the range union
  // for the open bucket, never add the snapshot volume a second time.
  const join = query(
    add +
      "open=excluded.open,high=max(high,excluded.high),low=min(low,excluded.low),volume=max(volume,excluded.volume)",
  );
  const accumulate = query(
    add +
      "high=max(high,excluded.high),low=min(low,excluded.low),close=excluded.close,volume=volume+excluded.volume",
  );
  const mark = query("INSERT OR IGNORE INTO gaps VALUES(?,?,?,?,?)");
  const next = query(
    "SELECT start,until FROM gaps WHERE " +
      identity +
      " ORDER BY until DESC LIMIT 1",
  );
  const remove = query("DELETE FROM gaps WHERE " + identity + " AND start=?");
  const shorten = query(
    "UPDATE gaps SET until=? WHERE " + identity + " AND start=?",
  );
  const stats = query(
    "SELECT symbol,series,kind,count(*) AS total,min(time) AS first,max(time) AS last FROM bars GROUP BY symbol,series,kind ORDER BY symbol,series,kind",
  );
  const totals = query(
    "SELECT (SELECT count(*) FROM ticks) AS ticks,(SELECT count(*) FROM gaps) AS gaps",
  );
  const bytes = query(
    "SELECT page_count*page_size AS bytes FROM pragma_page_count,pragma_page_size",
  );
  const args = (s, m, k) => [s, series(s, m, k), k];
  const transaction = (fn) => {
    db.exec("BEGIN IMMEDIATE");
    try {
      fn();
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  };
  const queue = [];
  function flush() {
    if (!queue.length) return;
    transaction(() => {
      const batch = new Map();
      for (const [s, m, t] of queue) {
        const name = series(s, m, "seconds");
        tick.run(s, name, t.time, t.price, t.volume);
        for (const kind of ["seconds", "minutes"]) {
          const time = Math.floor(t.time / intervals[kind]) * intervals[kind];
          const id = [s, name, kind, time].join("/");
          const b = batch.get(id);
          if (b) {
            b.high = Math.max(b.high, t.price);
            b.low = Math.min(b.low, t.price);
            b.close = t.price;
            b.volume += t.volume;
          } else
            batch.set(id, {
              s,
              name,
              kind,
              time,
              open: t.price,
              high: t.price,
              low: t.price,
              close: t.price,
              volume: t.volume,
            });
        }
      }
      for (const b of batch.values())
        accumulate.run(
          b.s,
          b.name,
          b.kind,
          b.time,
          b.open,
          b.high,
          b.low,
          b.close,
          b.volume,
        );
    });
    queue.length = 0;
  }
  return {
    flush,
    enqueue(s, m, t) {
      if (
        Number.isSafeInteger(t.time) &&
        t.time > 0 &&
        Number.isFinite(t.price) &&
        t.price > 0 &&
        Number.isFinite(t.volume) &&
        t.volume >= 0
      )
        queue.push([s, m, t]);
    },
    quote(s, m, value) {
      quote.run(s, series(s, m, "minutes"), value);
    },
    summary(s, m) {
      const a = [s, series(s, m, "minutes")];
      return { prev: prev.get(...a)?.prev, tape: tape.all(...a) };
    },
    page(s, m, k, before = Number.MAX_SAFE_INTEGER, limit = 4000) {
      return read.all(...args(s, m, k), before, limit).reverse();
    },
    latest(s, m, k) {
      return latest.get(...args(s, m, k))?.time;
    },
    // Register a window before starting the stream, so new ticks cannot
    // hide a failed or interrupted historical request on the next start.
    gap(s, m, k, start, until) {
      if (until > start + intervals[k])
        mark.run(...args(s, m, k), start, until);
    },
    pending(s, m, k) {
      return next.get(...args(s, m, k));
    },
    save(s, m, k, rows, cutoff, window) {
      flush();
      const a = args(s, m, k),
        step = intervals[k];
      transaction(() => {
        for (const b of rows) {
          if (
            ![b.open, b.high, b.low, b.close, b.volume].every(
              Number.isFinite,
            ) ||
            !Number.isSafeInteger(b.time) ||
            b.time <= 0 ||
            b.high < b.low
          )
            throw Error("无效行情数据");
          const sql = k === "days" || b.time + step <= cutoff ? replace : join;
          sql.run(...a, b.time, b.open, b.high, b.low, b.close, b.volume);
        }
        if (window && rows.length) {
          const first = rows[0].time;
          if (first <= window.start + step) remove.run(...a, window.start);
          else if (first < window.until) shorten.run(first, ...a, window.start);
        }
      });
    },
    stats() {
      return { ...totals.get(), ...bytes.get(), bars: stats.all() };
    },
    close() {
      flush();
      db.close();
    },
  };
}
