const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PORT = 5900 + Math.floor(Math.random() * 90);
const DB = path.join(os.tmpdir(), "test-restaurant-" + Date.now() + ".db");
const BASE = "http://127.0.0.1:" + PORT;
let server;

async function api(method, url, body, token) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const res = await fetch(BASE + url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

async function login(username, password) {
  const r = await api("POST", "/login", { username, password });
  return r.data.token;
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

test("login rejects a wrong password and accepts a good one", async () => {
  const bad = await api("POST", "/login", { username: "waiter", password: "nope" });
  assert.strictEqual(bad.status, 401);
  const good = await api("POST", "/login", { username: "waiter", password: "waiter123" });
  assert.strictEqual(good.status, 200);
  assert.strictEqual(good.data.role, "waiter");
  assert.ok(good.data.token);
});

test("order total is worked out from the menu prices", async () => {
  const waiter = await login("waiter", "waiter123");
  const r = await api("POST", "/orders", { table: 1, items: [{ id: 5, qty: 2 }, { id: 14, qty: 1 }] }, waiter);
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.total, 350);
});

test("a bad table number is rejected", async () => {
  const waiter = await login("waiter", "waiter123");
  for (const table of [0, -1, "abc", ""]) {
    const r = await api("POST", "/orders", { table, items: [{ id: 5, qty: 1 }] }, waiter);
    assert.strictEqual(r.status, 400, "table " + JSON.stringify(table) + " should be rejected");
  }
});

test("order numbers count per table, not overall", async () => {
  const waiter = await login("waiter", "waiter123");
  const chef = await login("chef", "chef123");
  await api("POST", "/orders", { table: 2, items: [{ id: 18, qty: 1 }] }, waiter);
  await api("POST", "/orders", { table: 2, items: [{ id: 19, qty: 1 }] }, waiter);
  const r = await api("GET", "/orders", null, chef);
  const table2 = r.data.filter((o) => o.table === "2");
  assert.deepStrictEqual(table2.map((o) => o.orderNo), [1, 2]);
});

test("paying a bill closes the table and empties its bill", async () => {
  const accountant = await login("accountant", "acc123");
  const before = await api("GET", "/bills/1", null, accountant);
  assert.strictEqual(before.data.total, 350);
  const pay = await api("POST", "/bills/1/pay", {}, accountant);
  assert.strictEqual(pay.status, 200);
  assert.strictEqual(pay.data.closed, 1);
  const afterPay = await api("GET", "/bills/1", null, accountant);
  assert.strictEqual(afterPay.data.total, 0);
});

test("only the right roles can reach a route", async () => {
  const waiter = await login("waiter", "waiter123");
  const r = await api("GET", "/bills", null, waiter);
  assert.strictEqual(r.status, 403);
  const anon = await api("GET", "/bills", null, null);
  assert.strictEqual(anon.status, 401);
});