import { sleep } from "../src/server/connectors/live/http";
import { needsAttention, runSync } from "../src/server/connectors/live/run";

async function tick() {
  process.exitCode = 0;
  try {
    const result = await runSync();
    if (!result) throw Error();
    console.log(result);
    if (needsAttention(result)) process.exitCode = 1;
  } catch {
    console.error("Sync disabled or configuration unavailable.");
    process.exitCode = 1;
  }
}

// An optional private process. No scheduler is installed by the web app.
await tick();
if (
  process.argv.includes("--schedule") &&
  process.env.LIVE_SYNC_ENABLED === "yes"
) {
  while (true) {
    const interval = 15 * 60 * 1000;
    await sleep(interval - (Date.now() % interval));
    await tick();
  }
}
