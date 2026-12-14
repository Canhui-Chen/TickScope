import { DatabaseSync, backup } from "node:sqlite";
import { dirname, join } from "node:path";
import { mkdirSync } from "node:fs";
import { databaseFile } from "./market-store.mjs";

const folder = join(dirname(databaseFile), "backups");
mkdirSync(folder, { recursive: true });
const stamp = new Date().toISOString().replaceAll(":", "-");
const target = join(folder, "market-" + stamp + ".sqlite");
const source = new DatabaseSync(databaseFile, { readOnly: true });
try {
  await backup(source, target);
} finally {
  source.close();
}
const copy = new DatabaseSync(target, { readOnly: true });
try {
  if (copy.prepare("PRAGMA quick_check").get().quick_check !== "ok")
    throw Error("备份校验失败");
  console.log("已备份并校验", target);
} finally {
  copy.close();
}
