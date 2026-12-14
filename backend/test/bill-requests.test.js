const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PORT = 7800 + Math.floor(Math.random() * 90);
const DB = path.join(os.tmpdir(), "test-bill-requests-" + Date.now() + ".db");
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

const waitingFor = (queue, table) => queue.find((b) => b.table === table);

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

test("the waiter's tables show what is open at each one and that no bill has gone yet", async () => {
  const waiter = await login("waiter", "waiter123");
  await api("POST", "/orders", { table: 31, items: [{ id: 5, qty: 2 }] }, waiter);
  await api("POST", "/orders", { table: 31, items: [{ id: 14, qty: 1 }] }, waiter);
  const tables = await api("GET", "/service/tables", null, waiter);
  assert.strictEqual(tables.status, 200);
  const t = tables.data.find((x) => x.table === "31");
  assert.ok(t, "table 31 should be on the waiter's list");
  assert.strictEqual(t.orders, 2);
  assert.strictEqual(t.served, 0);
  assert.strictEqual(t.total, 350);
  assert.strictEqual(t.billWaiting, false);
  assert.strictEqual(t.billRequestedAt, null);
});

test("the waiter sends the bill and the accountant sees it waiting", async () => {
  const waiter = await login("waiter", "waiter123");
  const accountant = await login("accountant", "acc123");
  const sent = await api("POST", "/bill-requests", { table: 31 }, waiter);
  assert.strictEqual(sent.status, 200);
  assert.strictEqual(sent.data.table, "31");
  assert.ok(sent.data.requestedAt);

  const queue = await api("GET", "/bill-requests", null, accountant);
  assert.strictEqual(queue.status, 200);
  const bill = waitingFor(queue.data, "31");
  assert.ok(bill, "the accountant should see table 31 waiting");
  assert.strictEqual(bill.orders, 2);
  assert.strictEqual(bill.total, 350, "the accountant sees the money without typing a table number");
  assert.strictEqual(bill.allServed, false, "nothing has been served yet, and the screen says so");
  assert.ok(bill.requestedAt);

  const tables = await api("GET", "/service/tables", null, waiter);
  const t = tables.data.find((x) => x.table === "31");
  assert.strictEqual(t.billWaiting, true);
  assert.strictEqual(t.billRequestedAt, sent.data.requestedAt);
});

test("the same table cannot be sent twice", async () => {
  const waiter = await login("waiter", "waiter123");
  const again = await api("POST", "/bill-requests", { table: 31 }, waiter);
  assert.strictEqual(again.status, 409);
  assert.match(again.data.error, /already with the accountant/);
});

test("a table with nothing open, or a bad table number, is refused", async () => {
  const waiter = await login("waiter", "waiter123");
  const empty = await api("POST", "/bill-requests", { table: 33 }, waiter);
  assert.strictEqual(empty.status, 400);
  assert.match(empty.data.error, /nothing to bill/);
  for (const table of [0, -1, "abc", "", null, undefined]) {
    const r = await api("POST", "/bill-requests", { table }, waiter);
    assert.strictEqual(r.status, 400, "table " + JSON.stringify(table) + " should be refused");
  }
});

test("only the waiter sends a bill, and only the accountant and owner read the queue", async () => {
  const waiter = await login("waiter", "waiter123");
  const chef = await login("chef", "chef123");
  const accountant = await login("accountant", "acc123");
  const owner = await login("owner", "owner123");
  assert.strictEqual((await api("POST", "/bill-requests", { table: 31 }, chef)).status, 403);
  assert.strictEqual((await api("POST", "/bill-requests", { table: 31 }, accountant)).status, 403);
  assert.strictEqual((await api("GET", "/bill-requests", null, waiter)).status, 403);
  assert.strictEqual((await api("GET", "/bill-requests", null, chef)).status, 403);
  assert.strictEqual((await api("GET", "/bill-requests", null, owner)).status, 200);
  assert.strictEqual((await api("GET", "/bill-requests", null, null)).status, 401);
  assert.strictEqual((await api("GET", "/service/tables", null, accountant)).status, 403);
});

test("paying the bill clears it from the accountant's waiting list", async () => {
  const accountant = await login("accountant", "acc123");
  const pay = await api("POST", "/bills/31/pay", {}, accountant);
  assert.strictEqual(pay.status, 200);
  assert.strictEqual(pay.data.closed, 2);
  const queue = await api("GET", "/bill-requests", null, accountant);
  assert.strictEqual(waitingFor(queue.data, "31"), undefined, "a paid table is not waiting any more");
  const bill = await api("GET", "/bills/31", null, accountant);
  assert.strictEqual(bill.data.total, 0);
});

test("the waiter can take a bill back if they tapped the wrong table", async () => {
  const waiter = await login("waiter", "waiter123");
  const accountant = await login("accountant", "acc123");
  await api("POST", "/orders", { table: 34, items: [{ id: 18, qty: 1 }] }, waiter);
  assert.strictEqual((await api("POST", "/bill-requests", { table: 34 }, waiter)).status, 200);
  const taken = await api("DELETE", "/bill-requests/34", null, waiter);
  assert.strictEqual(taken.status, 200);
  assert.strictEqual(taken.data.cancelled, true);
  const queue = await api("GET", "/bill-requests", null, accountant);
  assert.strictEqual(waitingFor(queue.data, "34"), undefined);
  assert.strictEqual((await api("DELETE", "/bill-requests/34", null, waiter)).status, 404, "there is nothing left to take back");
  const tables = await api("GET", "/service/tables", null, waiter);
  assert.strictEqual(tables.data.find((x) => x.table === "34").billWaiting, false);
});

test("a bill sent after the food is served says every order is served", async () => {
  const waiter = await login("waiter", "waiter123");
  const chef = await login("chef", "chef123");
  const accountant = await login("accountant", "acc123");
  const placed = await api("POST", "/orders", { table: 35, items: [{ id: 6, qty: 1 }] }, waiter);
  await api("PATCH", "/orders/" + placed.data.id, { status: "cooking" }, chef);
  await api("PATCH", "/orders/" + placed.data.id, { status: "ready" }, chef);
  await api("PATCH", "/orders/" + placed.data.id, { status: "served" }, waiter);
  await api("POST", "/bill-requests", { table: 35 }, waiter);
  const queue = await api("GET", "/bill-requests", null, accountant);
  const bill = waitingFor(queue.data, "35");
  assert.strictEqual(bill.allServed, true);
  assert.strictEqual(bill.total, 60);
});

test("an order placed after the bill was sent lands on the same bill", async () => {
  const waiter = await login("waiter", "waiter123");
  const accountant = await login("accountant", "acc123");
  await api("POST", "/orders", { table: 36, items: [{ id: 7, qty: 1 }] }, waiter);
  await api("POST", "/bill-requests", { table: 36 }, waiter);
  await api("POST", "/orders", { table: 36, items: [{ id: 16, qty: 1 }] }, waiter);
  const queue = await api("GET", "/bill-requests", null, accountant);
  const bill = waitingFor(queue.data, "36");
  assert.strictEqual(bill.orders, 2);
  assert.strictEqual(bill.total, 120, "the accountant always bills what is open on the table");
});

test("paying a table that never sent a bill still works", async () => {
  const waiter = await login("waiter", "waiter123");
  const accountant = await login("accountant", "acc123");
  await api("POST", "/orders", { table: 37, items: [{ id: 19, qty: 1 }] }, waiter);
  const pay = await api("POST", "/bills/37/pay", {}, accountant);
  assert.strictEqual(pay.status, 200);
  assert.strictEqual(pay.data.closed, 1);
  const queue = await api("GET", "/bill-requests", null, accountant);
  assert.strictEqual(waitingFor(queue.data, "37"), undefined);
});
