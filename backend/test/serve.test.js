const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PORT = 7700 + Math.floor(Math.random() * 90);
const DB = path.join(os.tmpdir(), "test-serve-" + Date.now() + ".db");
const BASE = "http://127.0.0.1:" + PORT;
let server;

async function api(method, url, body, token) {
  const res = await fetch(BASE + url, {
    method,
    headers: Object.assign({ "Content-Type": "application/json" }, token ? { Authorization: "Bearer " + token } : {}),
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

async function login(username, password) {
  return (await api("POST", "/login", { username, password })).data.token;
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

test("a ready order comes back to the waiter and the waiter marks it served", async () => {
  const waiter = await login("waiter", "waiter123");
  const chef = await login("chef", "chef123");
  const placed = await api("POST", "/orders", { table: 21, items: [{ id: 1, qty: 2 }] }, waiter);
  assert.strictEqual(placed.status, 200);
  assert.strictEqual(placed.data.status, "placed");

  await api("PATCH", "/orders/" + placed.data.id, { status: "cooking" }, chef);
  const ready = await api("PATCH", "/orders/" + placed.data.id, { status: "ready" }, chef);
  assert.strictEqual(ready.status, 200);
  assert.strictEqual(ready.data.status, "ready");

  const toServe = await api("GET", "/orders/ready", null, waiter);
  assert.strictEqual(toServe.status, 200);
  const mine = toServe.data.find((o) => o.id === placed.data.id);
  assert.ok(mine, "the ready order should be on the waiter's list");
  assert.strictEqual(mine.table, "21");
  assert.strictEqual(mine.orderNo, 1);
  assert.deepStrictEqual(mine.items, [{ name: "Paneer Tikka", qty: 2, price: 200 }]);

  const served = await api("PATCH", "/orders/" + placed.data.id, { status: "served" }, waiter);
  assert.strictEqual(served.status, 200);
  assert.strictEqual(served.data.status, "served");

  const afterServing = await api("GET", "/orders/ready", null, waiter);
  assert.strictEqual(afterServing.data.filter((o) => o.id === placed.data.id).length, 0, "a served order leaves the waiter's list");

  const kitchen = await api("GET", "/orders", null, chef);
  const row = kitchen.data.find((o) => o.id === placed.data.id);
  assert.strictEqual(row.status, "served", "the order is still open, so the owner and chef still see it");
});

test("the diner's tracking page follows the order all the way to served", async () => {
  const seen = await api("GET", "/orders/status?table=21&order=1");
  assert.strictEqual(seen.status, 200);
  assert.strictEqual(seen.data.status, "served");
});

test("the waiter's ready list numbers orders the same way the kitchen does", async () => {
  const waiter = await login("waiter", "waiter123");
  const chef = await login("chef", "chef123");
  const first = await api("POST", "/orders", { table: 23, items: [{ id: 5, qty: 1 }] }, waiter);
  const second = await api("POST", "/orders", { table: 23, items: [{ id: 6, qty: 1 }] }, waiter);
  for (const id of [first.data.id, second.data.id]) {
    await api("PATCH", "/orders/" + id, { status: "cooking" }, chef);
    await api("PATCH", "/orders/" + id, { status: "ready" }, chef);
  }
  const toServe = await api("GET", "/orders/ready", null, waiter);
  const table23 = toServe.data.filter((o) => o.table === "23");
  assert.deepStrictEqual(table23.map((o) => o.orderNo), [1, 2]);
});

test("each role can only make its own step", async () => {
  const waiter = await login("waiter", "waiter123");
  const chef = await login("chef", "chef123");
  const accountant = await login("accountant", "acc123");
  const placed = await api("POST", "/orders", { table: 24, items: [{ id: 2, qty: 1 }] }, waiter);
  const id = placed.data.id;

  const waiterCooking = await api("PATCH", "/orders/" + id, { status: "cooking" }, waiter);
  assert.strictEqual(waiterCooking.status, 403);
  const waiterReady = await api("PATCH", "/orders/" + id, { status: "ready" }, waiter);
  assert.strictEqual(waiterReady.status, 403);
  const chefServed = await api("PATCH", "/orders/" + id, { status: "served" }, chef);
  assert.strictEqual(chefServed.status, 403);
  const accountantServed = await api("PATCH", "/orders/" + id, { status: "served" }, accountant);
  assert.strictEqual(accountantServed.status, 403);
  const anon = await api("PATCH", "/orders/" + id, { status: "served" }, null);
  assert.strictEqual(anon.status, 401);

  const unchanged = await api("GET", "/orders/status?table=24&order=1");
  assert.strictEqual(unchanged.data.status, "placed", "a refused change leaves the order where it was");
});

test("food that is not ready cannot be served, and nothing is served twice", async () => {
  const waiter = await login("waiter", "waiter123");
  const chef = await login("chef", "chef123");
  const placed = await api("POST", "/orders", { table: 25, items: [{ id: 3, qty: 1 }] }, waiter);
  const id = placed.data.id;

  const tooEarly = await api("PATCH", "/orders/" + id, { status: "served" }, waiter);
  assert.strictEqual(tooEarly.status, 400);
  assert.match(tooEarly.data.error, /ready/);

  await api("PATCH", "/orders/" + id, { status: "cooking" }, chef);
  const stillCooking = await api("PATCH", "/orders/" + id, { status: "served" }, waiter);
  assert.strictEqual(stillCooking.status, 400);

  await api("PATCH", "/orders/" + id, { status: "ready" }, chef);
  assert.strictEqual((await api("PATCH", "/orders/" + id, { status: "served" }, waiter)).status, 200);
  const twice = await api("PATCH", "/orders/" + id, { status: "served" }, waiter);
  assert.strictEqual(twice.status, 400);
  assert.match(twice.data.error, /already been served/);

  const readyTwice = await api("PATCH", "/orders/" + id, { status: "ready" }, chef);
  assert.strictEqual(readyTwice.status, 400);
  assert.match(readyTwice.data.error, /already been served/);
});

test("a paid order cannot be moved on, and an unknown order is a plain 404", async () => {
  const waiter = await login("waiter", "waiter123");
  const chef = await login("chef", "chef123");
  const accountant = await login("accountant", "acc123");
  const placed = await api("POST", "/orders", { table: 26, items: [{ id: 4, qty: 1 }] }, waiter);
  await api("POST", "/bills/26/pay", {}, accountant);
  const late = await api("PATCH", "/orders/" + placed.data.id, { status: "cooking" }, chef);
  assert.strictEqual(late.status, 400);
  assert.match(late.data.error, /paid/);

  const missing = await api("PATCH", "/orders/999999", { status: "cooking" }, chef);
  assert.strictEqual(missing.status, 404);
});
