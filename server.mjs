import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { WebSocketServer } from "ws";
import { openStore } from "./market-store.mjs";
import { attachFeeds } from "./feeds.mjs";
const port = Number(process.env.TICKSCOPE_PORT || 8788);
const host = "127.0.0.1:" + port;
const server = createServer(async (req, res) => {
  const url = req.url.split("?")[0];
  const path = url === "/" ? "/index.html" : url;
  if (
    req.headers.host !== host ||
    !/^\/(assets\/)?[\w.-]+\.(html|css|js|svg)$/.test(path)
  )
    return res.writeHead(404).end();
  try {
    const file = await readFile(new URL("./dist" + path, import.meta.url));
    res
      .writeHead(200, {
        "Content-Type": {
          html: "text/html; charset=utf-8",
          js: "text/javascript",
          css: "text/css",
          svg: "image/svg+xml",
        }[path.split(".").pop()],
        "Content-Security-Policy":
          "default-src 'self'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://" +
          host +
          "; img-src 'self' data:; frame-ancestors 'none'",
      })
      .end(file);
  } catch {
    res.writeHead(404).end();
  }
});
const wss = new WebSocketServer({
  server,
  maxPayload: 512,
  verifyClient: ({ origin, req }) =>
    origin === "http://" + host && req.headers.host === host,
});

const db = openStore();
const close = attachFeeds(wss, db);
function shutdown() {
  close();
  process.exit(0);
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
server.listen(port, "127.0.0.1", () => {
  console.log("TickScope http://" + host);
  if (process.env.TICKSCOPE_OPEN === "1")
    execFile("explorer.exe", ["http://" + host + "/#ib=7496"]);
});
