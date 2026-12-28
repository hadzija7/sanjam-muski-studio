import { createHash, timingSafeEqual } from "node:crypto";
import { envFlag, type Env } from "./env.js";
import { runReminders } from "./reminders/run.js";
import { resolveStore } from "./store/index.js";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function sameSecret(a: string, b: string): boolean {
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}

/** Called by Vercel Cron, cron-job.org or similar with `Authorization: Bearer $CRON_SECRET`. */
export async function handleRemindersRequest(request: Request, env: Env): Promise<Response> {
  const secret = env.CRON_SECRET?.trim();
  if (!secret) return json(503, { error: "CRON_SECRET nije podešen." });
  const auth = request.headers.get("authorization") ?? "";
  if (!sameSecret(auth, `Bearer ${secret}`)) return json(401, { error: "unauthorized" });
  if (!envFlag(env, "REMINDERS_ENABLED")) {
    return json(200, { disabled: true, message: "Ugrađeni podsetnici su isključeni (REMINDERS_ENABLED)." });
  }

  try {
    const { config, store } = resolveStore(env);
    const dryRun = new URL(request.url).searchParams.get("dryRun") === "1" || config.mode === "mock";
    const report = await runReminders({ env, config, store, dryRun });
    const failed = report.results.filter((r) => r.status === "failed");
    if (failed.length) console.error("[reminders] failed", failed);
    return json(200, { mode: config.mode, dryRun, ...report });
  } catch (err) {
    console.error("[reminders] run failed", err);
    return json(502, { error: err instanceof Error ? err.message : "Greška" });
  }
}
