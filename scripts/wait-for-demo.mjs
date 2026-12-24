import { setTimeout } from "node:timers/promises";
const web = process.env.CARESIGNAL_E2E_BASE_URL ?? "http://127.0.0.1:3000";
const api = "http://127.0.0.1:" + (process.env.CARESIGNAL_API_PORT ?? "8000") + "/api/v1/health";
let ready = false;
for (let attempt = 0; attempt < 120; attempt++) {
  try {
    const responses = await Promise.all([fetch(web + "/api/health", { signal: AbortSignal.timeout(2000) }), fetch(api, { signal: AbortSignal.timeout(2000) })]);
    if (responses.every(r => r.ok)) { ready = true; break; }
  } catch { /* Services may still be booting. */ }
  await setTimeout(1000);
}
if (!ready) { console.error("Synthetic demo services did not become healthy."); process.exitCode = 1; }
else console.log("Synthetic demo services are ready.");
