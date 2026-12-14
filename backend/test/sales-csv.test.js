const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PORT = 6400 + Math.floor(Math.random() * 300);
const DB = path.join(os.tmpdir(), "test-sales-csv-" + Date.now() + ".db");
const BASE = "http://127.0.0.1:" + PORT;
const TODAY = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
let server;

async function api(method, url, body, token) {
  const res = await fetch(BASE + url, {
    method,
    headers: Object.assign({ "Content-Type": "application/json" }, token ? { Authorization: "Bearer " + token } : {}),
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

async function download(url, token) {
  const res = await fetch(BASE + url, { headers: token ? { Authorization: "Bearer " + token } : {} });
  return { status: res.status, type: res.headers.get("content-type"), disposition: res.headers.get("content-disposition"), text: await res.text() };
}

async function login(username, password) {
  return (await api("POST", "/login", { username, password })).data.token;
}

const linesOf = (text) => text.split("\r\n").filter((l) => l !== "");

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

test("the owner downloads the day's sales as a CSV that matches the report on screen", async () => {
  const waiter = await login("waiter", "waiter123");
  const accountant = await login("accountant", "acc123");
  const owner = await login("owner", "owner123");
  await api("POST", "/orders", { table: 1, items: [{ id: 5, qty: 2 }] }, waiter);
  await api("POST", "/orders", { table: 1, items: [{ id: 14, qty: 1 }] }, waiter);
  await api("POST", "/orders", { table: 3, items: [{ id: 18, qty: 2 }] }, waiter);
  await api("POST", "/bills/1/pay", {}, accountant);

  const today = TODAY();
  const r = await download("/sales/daily.csv?date=" + today, owner);
  assert.strictEqual(r.status, 200);
  assert.match(r.type, /^text\/csv/);
  assert.strictEqual(r.disposition, 'attachment; filename="sales-' + today + '.csv"');

  const lines = linesOf(r.text);
  assert.strictEqual(lines[0], "Spice Garden - daily sales");
  assert.strictEqual(lines[1], "Date," + today);
  assert.strictEqual(lines[2], "Orders,3");
  assert.strictEqual(lines[3], "Day total (Rs),430");

  assert.ok(lines.includes("Dish,Qty sold,Amount (Rs)"), "the dish table should have its own heading");
  assert.ok(lines.includes("Chicken Biryani,1,250"));
  assert.ok(lines.includes("Butter Naan,2,100"));
  assert.ok(lines.includes("Masala Chai,2,80"));

  assert.ok(lines.includes("Table,Status,Orders,Amount (Rs)"));
  assert.ok(lines.includes("1,PAID,2,350"));
  assert.ok(lines.includes("3,OPEN,1,80"));

  const report = await api("GET", "/sales/daily?date=" + today, null, owner);
  assert.strictEqual(report.data.total, 430);
  const dishLines = report.data.dishes.map((d) => d.name + "," + d.qty + "," + d.amount);
  dishLines.forEach((line) => assert.ok(lines.includes(line), "the CSV should have " + line));
});

test("each order in the CSV carries its table, its times and whether it is paid", async () => {
  const owner = await login("owner", "owner123");
  const r = await download("/sales/daily.csv?date=" + TODAY(), owner);
  const lines = linesOf(r.text);
  assert.ok(lines.includes("Table,Order time,Paid time,Amount (Rs),Status"));
  const paidRow = lines.find((l) => /^1,"\d+ \w+, \d+:\d\d [ap]m","\d+ \w+, \d+:\d\d [ap]m",250,PAID$/.test(l));
  assert.ok(paidRow, "a paid order should show both times in quotes and PAID");
  const openRow = lines.find((l) => /^3,"\d+ \w+, \d+:\d\d [ap]m",,80,OPEN$/.test(l));
  assert.ok(openRow, "an open order should leave the paid time empty");
});

test("a dish name with a comma and a quote stays in one cell", async () => {
  const owner = await login("owner", "owner123");
  const waiter = await login("waiter", "waiter123");
  const dish = await api("POST", "/menu", { name: 'Chicken, "Special" Biryani', type: "Biryani", category: "non-veg", price: 275 }, owner);
  assert.strictEqual(dish.status, 200);
  await api("POST", "/orders", { table: 4, items: [{ id: dish.data.id, qty: 1 }] }, waiter);
  const r = await download("/sales/daily.csv?date=" + TODAY(), owner);
  assert.ok(linesOf(r.text).includes('"Chicken, ""Special"" Biryani",1,275'));
});

test("a day with no sales still downloads, with the headings and a zero total", async () => {
  const owner = await login("owner", "owner123");
  const r = await download("/sales/daily.csv?date=2020-01-01", owner);
  assert.strictEqual(r.status, 200);
  const lines = linesOf(r.text);
  assert.ok(lines.includes("Date,2020-01-01"));
  assert.ok(lines.includes("Orders,0"));
  assert.ok(lines.includes("Day total (Rs),0"));
  assert.ok(lines.includes("No sales on this date"));
  assert.ok(lines.includes("Bills of the day"));
});

test("only the owner can download the CSV", async () => {
  const waiter = await login("waiter", "waiter123");
  const chef = await login("chef", "chef123");
  const accountant = await login("accountant", "acc123");
  const today = TODAY();
  assert.strictEqual((await download("/sales/daily.csv?date=" + today, waiter)).status, 403);
  assert.strictEqual((await download("/sales/daily.csv?date=" + today, chef)).status, 403);
  assert.strictEqual((await download("/sales/daily.csv?date=" + today, accountant)).status, 403);
  assert.strictEqual((await download("/sales/daily.csv?date=" + today, null)).status, 401);
});

test("a bad date is refused instead of downloading something odd", async () => {
  const owner = await login("owner", "owner123");
  const r = await download("/sales/daily.csv?date=14-12-2026", owner);
  assert.strictEqual(r.status, 400);
  assert.deepStrictEqual(JSON.parse(r.text), { error: "Use date as YYYY-MM-DD" });
});
