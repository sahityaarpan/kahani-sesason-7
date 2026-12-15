import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readFileSync } from "node:fs";
import type { Env } from "../backend/src/index";
export async function setup() {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: "export default {fetch(){return new Response()}}",
      d1Databases: ["DB"],
      compatibilityDate: "2026-10-01",
    }),
  );
  const db = await mf.getD1Database("DB");
  // Freeze only the test database clock so CI is independent of the season.
  await db.prepare("CREATE TABLE test_time(now TEXT)").run();
  await db
    .prepare("INSERT INTO test_time VALUES ('2026-12-15 00:00:00')")
    .run();
  const freeze = (sql: string) =>
    sql
      .replaceAll(">CURRENT_TIMESTAMP", ">(SELECT now FROM test_time)")
      .replaceAll("<=CURRENT_TIMESTAMP", "<=(SELECT now FROM test_time)")
      .replaceAll("unixepoch()", "unixepoch((SELECT now FROM test_time))");
  for (const file of [
    "0001",
    "0002",
    "0002",
    "0003_notifications",
    "0004_slot_holds",
  ]) {
    const sql = readFileSync("backend/migrations/" + file + ".sql", "utf8");
    const statements = sql
      .split(/;\r?\n(?=CREATE|INSERT INTO (?:settings|notification_jobs)|$)/)
      .filter((v) => v.trim());
    for (const statement of statements)
      await db.prepare(freeze(statement)).run();
  }
  await db.prepare("UPDATE settings SET opened=1").run();
  return {
    env: {
      DB: { prepare: (s: string) => db.prepare(freeze(s)) },
      TURNSTILE_SECRET: "synthetic",
      LIMIT: { limit: async () => ({ success: true }) },
    } as unknown as Env,
    close: () => mf.dispose(),
  };
}
