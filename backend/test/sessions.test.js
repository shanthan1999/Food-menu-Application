const { test, after } = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

let counter = 0;

async function startServer(dbFile, extraEnv) {
  const port = 6000 + Math.floor(Math.random() * 300) + counter++;
  const base = "http://127.0.0.1:" + port;
  const server = spawn(process.execPath, ["server.js"], {
    cwd: path.join(__dirname, ".."),
    env: Object.assign({}, process.env, { PORT: String(port), DB_FILE: dbFile }, extraEnv || {}),
  });
  server.stderr.on("data", (d) => process.stderr.write(d));
  for (let i = 0; i < 60; i++) {
    try { await fetch(base + "/menu"); break; } catch (e) { await new Promise((r) => setTimeout(r, 200)); }
  }
  return { server, base, stop: () => new Promise((r) => { server.once("exit", r); server.kill(); }) };
}

async function login(base, username, password) {
  const res = await fetch(base + "/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json();
  return data.token;
}

const dbFiles = [];
function tempDb() {
  const f = path.join(os.tmpdir(), "test-sessions-" + Date.now() + "-" + counter++ + ".db");
  dbFiles.push(f);
  return f;
}

after(() => {
  dbFiles.forEach((f) => { try { fs.unlinkSync(f); } catch (e) {} });
});

test("a login still works after the backend restarts", async () => {
  const dbFile = tempDb();
  const first = await startServer(dbFile);
  const token = await login(first.base, "owner", "owner123");
  const beforeRestart = await fetch(first.base + "/bills", { headers: { Authorization: "Bearer " + token } });
  assert.strictEqual(beforeRestart.status, 200);
  await first.stop();

  const second = await startServer(dbFile);
  const afterRestart = await fetch(second.base + "/bills", { headers: { Authorization: "Bearer " + token } });
  await second.stop();
  assert.strictEqual(afterRestart.status, 200);
});

test("an expired token is rejected", async () => {
  const dbFile = tempDb();
  const srv = await startServer(dbFile, { SESSION_HOURS: "0.0003" });
  const token = await login(srv.base, "chef", "chef123");
  const fresh = await fetch(srv.base + "/orders", { headers: { Authorization: "Bearer " + token } });
  assert.strictEqual(fresh.status, 200);
  await new Promise((r) => setTimeout(r, 1600));
  const stale = await fetch(srv.base + "/orders", { headers: { Authorization: "Bearer " + token } });
  await srv.stop();
  assert.strictEqual(stale.status, 401);
});