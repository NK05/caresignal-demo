import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const python = process.env.CARESIGNAL_PYTHON ?? join(root, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const next = join(root, "node_modules/next/dist/bin/next");
if (!existsSync(python) || !existsSync(next)) {
  console.error("Install dependencies first: npm ci; create .venv; then install apps/api[dev]. See README.");
  process.exit(1);
}
const local = join(root, ".env.local");
const env = {
  ...(existsSync(local) ? parseEnv(readFileSync(local, "utf8")) : {}),
  ...process.env,
};
// Rehearsal must never contact paid providers or a real messaging channel.
env.OPENAI_API_KEY = "";
env.WHATSAPP_CLOUD_API_ENABLED = "false";
env.CARESIGNAL_ENV = "demo";
env.CARESIGNAL_DEMO_RESET_TOKEN = randomBytes(32).toString("hex");
function port(name, fallback) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1024 || value > 65535) throw new Error("Invalid local rehearsal port");
  return String(value);
}
const apiPort = port("CARESIGNAL_API_PORT", 8000);
const webPort = port("CARESIGNAL_WEB_PORT", 3000);
env.CARESIGNAL_API_URL = "http://127.0.0.1:" + apiPort + "/api/v1";
env.CARESIGNAL_DATABASE_URL = process.env.CARESIGNAL_REHEARSAL_DATABASE_URL ?? "sqlite:///./caresignal-rehearsal.db";
env.CARESIGNAL_AUTO_BOOTSTRAP = "true";
env.CARESIGNAL_DEMO_RESET_ENABLED = "true";
env.NEXT_TELEMETRY_DISABLED = "1";
const children = [];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) continue;
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore", timeout: 5000 });
    else child.kill();
  }
  process.exitCode = code;
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop());
function start(executable, args) {
  const child = spawn(executable, args, { cwd: root, env, stdio: "inherit", windowsHide: true });
  children.push(child);
  child.on("error", (error) => { console.error(error.message); stop(1); });
  child.on("exit", (code) => { if (!stopping) stop(code ?? 1); });
}
console.log("CareSignal synthetic rehearsal: http://127.0.0.1:" + webPort + " — external AI and WhatsApp disabled.");
start(python, ["-m", "uvicorn", "app.main:app", "--app-dir", "apps/api", "--host", "127.0.0.1", "--port", apiPort]);
const production = process.argv.includes("--production");
start(process.execPath, [next, production ? "start" : "dev", "apps/web", ...(production ? [] : ["--webpack"]), "--hostname", "127.0.0.1", "--port", webPort]);
