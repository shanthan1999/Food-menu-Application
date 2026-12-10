const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const PORT = 6400 + Math.floor(Math.random() * 300);
const DB = path.join(os.tmpdir(), "test-auth-" + Date.now() + ".db");
const BASE = "http://127.0.0.1:" + PORT;
let server;

async function post(url, body) {
  const res = await fetch(BASE + url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

before(async () => {
  server = spawn(process.execPath, ["server.js"], {
    cwd: path.join(__dirname, ".."),
    env: Object.assign({}, process.env, { PORT: String(PORT), DB_FILE: DB }),
  });
  server.stderr.on("data", (d) => process.stderr.write(d));
  for (let i = 0; i < 60; i++) {
    try { await fetch(BASE + "/menu"); return; } catch (e) { await new Promise((r) => setTimeout(r, 200)); }
  }
  throw new Error("server did not start");
});

after(() => {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) {}
});

test("all four demo logins still work", async () => {
  const logins = [["waiter", "waiter123", "waiter"], ["chef", "chef123", "chef"], ["accountant", "acc123", "accountant"], ["owner", "owner123", "owner"]];
  for (const [username, password, role] of logins) {
    const r = await post("/login", { username, password });
    assert.strictEqual(r.status, 200, username + " should log in");
    assert.strictEqual(r.data.role, role);
    assert.ok(r.data.token);
  }
});

test("a wrong password or unknown user is refused", async () => {
  assert.strictEqual((await post("/login", { username: "waiter", password: "waiter124" })).status, 401);
  assert.strictEqual((await post("/login", { username: "nobody", password: "waiter123" })).status, 401);
  assert.strictEqual((await post("/login", { username: "waiter" })).status, 401);
  assert.strictEqual((await post("/login", {})).status, 401);
});

test("passwords are stored hashed, never in plain text", async () => {
  const db = new DatabaseSync(DB);
  const rows = db.prepare("SELECT username, password_hash, salt, role FROM users").all();
  db.close();
  assert.strictEqual(rows.length, 4);
  for (const row of rows) {
    assert.notStrictEqual(row.password_hash, "waiter123");
    assert.ok(row.password_hash.length === 128, "hash should be 64 bytes in hex");
    assert.ok(row.salt && row.salt.length === 32, "salt should be 16 bytes in hex");
  }
});

test("a password changed in the database is the one that works", async () => {
  const db = new DatabaseSync(DB);
  const salt = "a".repeat(32);
  const hash = require("node:crypto").scryptSync("newpass123", salt, 64).toString("hex");
  db.prepare("UPDATE users SET password_hash = ?, salt = ? WHERE username = ?").run(hash, salt, "chef");
  db.close();
  assert.strictEqual((await post("/login", { username: "chef", password: "chef123" })).status, 401);
  assert.strictEqual((await post("/login", { username: "chef", password: "newpass123" })).status, 200);
});