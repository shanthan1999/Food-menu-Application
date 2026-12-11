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
test("a quantity of zero, a negative quantity or a fractional quantity is refused", async () => {
  const waiter = await login("waiter", "waiter123");
  for (const qty of [0, -5, 1.5, "abc", "", null, undefined]) {
    const r = await api("POST", "/orders", { table: 5, items: [{ id: 1, qty }] }, waiter);
    assert.strictEqual(r.status, 400, "qty " + JSON.stringify(qty) + " should be rejected");
  }
});

test("an empty cart, a missing items list or items that are not a list is refused", async () => {
  const waiter = await login("waiter", "waiter123");
  const bodies = [{ table: 5, items: [] }, { table: 5 }, { table: 5, items: "abc" }, { table: 5, items: {} }];
  for (const body of bodies) {
    const r = await api("POST", "/orders", body, waiter);
    assert.strictEqual(r.status, 400, JSON.stringify(body) + " should be rejected");
  }
});

test("a quantity sent as a numeric string is stored as a number, so sales totals stay numbers", async () => {
  const waiter = await login("waiter", "waiter123");
  const owner = await login("owner", "owner123");
  const r = await api("POST", "/orders", { table: 6, items: [{ id: 1, qty: "3" }] }, waiter);
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.total, 600);
  assert.strictEqual(r.data.items[0].qty, 3);
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  const sales = await api("GET", "/sales/daily?date=" + today, null, owner);
  const dish = sales.data.dishes.find((d) => d.name === "Paneer Tikka");
  assert.strictEqual(dish.qty, 3);
  assert.strictEqual(dish.amount, 600);
});

test("an order status outside placed, cooking and ready is refused", async () => {
  const waiter = await login("waiter", "waiter123");
  const chef = await login("chef", "chef123");
  const order = await api("POST", "/orders", { table: 7, items: [{ id: 2, qty: 1 }] }, waiter);
  const id = order.data.id;
  for (const status of ["banana", "", null, "READY", 5]) {
    const r = await api("PATCH", "/orders/" + id, { status }, chef);
    assert.strictEqual(r.status, 400, "status " + JSON.stringify(status) + " should be rejected");
  }
  const good = await api("PATCH", "/orders/" + id, { status: "cooking" }, chef);
  assert.strictEqual(good.status, 200);
  assert.strictEqual(good.data.status, "cooking");
});

test("five wrong passwords lock that name out, and the sixth try is refused even with the right password", async () => {
  for (let i = 0; i < 5; i++) {
    const r = await api("POST", "/login", { username: "owner", password: "nope" });
    assert.strictEqual(r.status, 401, "attempt " + (i + 1) + " should still be a plain refusal");
    assert.strictEqual(r.data.error, "Wrong username or password");
  }
  const sixth = await api("POST", "/login", { username: "owner", password: "nope" });
  assert.strictEqual(sixth.status, 429);
  assert.match(sixth.data.error, /Too many attempts/);
  const withRightPassword = await api("POST", "/login", { username: "owner", password: "owner123" });
  assert.strictEqual(withRightPassword.status, 429);
});

test("a correct login still works before the limit is reached", async () => {
  const first = await api("POST", "/login", { username: "accountant", password: "nope" });
  assert.strictEqual(first.status, 401);
  const second = await api("POST", "/login", { username: "accountant", password: "nope" });
  assert.strictEqual(second.status, 401);
  const good = await api("POST", "/login", { username: "accountant", password: "acc123" });
  assert.strictEqual(good.status, 200);
  assert.ok(good.data.token);
});

test("a successful login clears the failures counted so far", async () => {
  for (let i = 0; i < 4; i++) {
    const r = await api("POST", "/login", { username: "chef", password: "nope" });
    assert.strictEqual(r.status, 401);
  }
  const good = await api("POST", "/login", { username: "chef", password: "chef123" });
  assert.strictEqual(good.status, 200);
  for (let i = 0; i < 4; i++) {
    const r = await api("POST", "/login", { username: "chef", password: "nope" });
    assert.strictEqual(r.status, 401, "after a success the counter starts again, so attempt " + (i + 1) + " must not be 429");
  }
  const stillOk = await api("POST", "/login", { username: "chef", password: "chef123" });
  assert.strictEqual(stillOk.status, 200);
});

test("a diner can check their order with the table and order number, and sees only what they need", async () => {
  const waiter = await login("waiter", "waiter123");
  await api("POST", "/orders", { table: 9, items: [{ id: 1, qty: 2 }] }, waiter);
  const r = await api("GET", "/orders/status?table=9&order=1");
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.status, "placed");
  assert.strictEqual(r.data.orderNo, 1);
  assert.strictEqual(r.data.table, "9");
  assert.ok(r.data.placedAt);
  assert.deepStrictEqual(r.data.items, [{ name: "Paneer Tikka", qty: 2 }]);
  assert.strictEqual(r.data.total, undefined);
  assert.strictEqual(r.data.id, undefined);
});

test("the status follows the chef from placed to cooking to ready", async () => {
  const waiter = await login("waiter", "waiter123");
  const chef = await login("chef", "chef123");
  const placed = await api("POST", "/orders", { table: 11, items: [{ id: 5, qty: 1 }] }, waiter);
  const cooking = await api("PATCH", "/orders/" + placed.data.id, { status: "cooking" }, chef);
  assert.strictEqual(cooking.status, 200);
  const seen = await api("GET", "/orders/status?table=11&order=1");
  assert.strictEqual(seen.data.status, "cooking");
  await api("PATCH", "/orders/" + placed.data.id, { status: "ready" }, chef);
  const ready = await api("GET", "/orders/status?table=11&order=1");
  assert.strictEqual(ready.data.status, "ready");
});

test("a wrong table, an unknown order number and rubbish input all get the same plain 404", async () => {
  const waiter = await login("waiter", "waiter123");
  await api("POST", "/orders", { table: 12, items: [{ id: 2, qty: 1 }] }, waiter);
  const wrongTable = await api("GET", "/orders/status?table=13&order=1");
  const unknownOrder = await api("GET", "/orders/status?table=12&order=99");
  const noTable = await api("GET", "/orders/status?order=1");
  const noOrder = await api("GET", "/orders/status?table=12");
  const rubbish = await api("GET", "/orders/status?table=abc&order=x");
  for (const r of [wrongTable, unknownOrder, noTable, noOrder, rubbish]) {
    assert.strictEqual(r.status, 404);
    assert.deepStrictEqual(r.data, { error: "No order found for that table and order number" });
  }
});
