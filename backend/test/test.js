const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PORT = 7300 + Math.floor(Math.random() * 300);
const DB = path.join(os.tmpdir(), "test-sections-" + Date.now() + ".db");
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

test("the six sections are there from the start, in order", async () => {
  const waiter = await login("waiter", "waiter123");
  const r = await api("GET", "/sections", null, waiter);
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.data, ["Starters", "Breads", "Curries", "Biryani", "Desserts", "Drinks"]);
});

test("the owner can add a section and the waiter can see it", async () => {
  const owner = await login("owner", "owner123");
  const waiter = await login("waiter", "waiter123");
  const added = await api("POST", "/sections", { name: "Combos" }, owner);
  assert.strictEqual(added.status, 200);
  assert.strictEqual(added.data.name, "Combos");

  const list = await api("GET", "/sections", null, waiter);
  assert.ok(list.data.includes("Combos"));
  assert.strictEqual(list.data[list.data.length - 1], "Combos", "a new section should come last");

  const dish = await api("POST", "/menu", { name: "Thali Combo", type: "Combos", category: "veg", price: 320 }, owner);
  assert.strictEqual(dish.status, 200);

  const waiterMenu = await api("GET", "/menu", null, waiter);
  const made = waiterMenu.data.find((d) => d.name === "Thali Combo");
  assert.ok(made, "the new dish should show for the waiter");
  assert.strictEqual(made.type, "Combos");
});

test("bad section input is refused", async () => {
  const owner = await login("owner", "owner123");
  assert.strictEqual((await api("POST", "/sections", { name: "" }, owner)).status, 400);
  assert.strictEqual((await api("POST", "/sections", { name: "   " }, owner)).status, 400);
  assert.strictEqual((await api("POST", "/sections", { name: "x".repeat(41) }, owner)).status, 400);
  assert.strictEqual((await api("POST", "/sections", { name: "Combos" }, owner)).status, 400, "duplicate section");
  assert.strictEqual((await api("POST", "/menu", { name: "Mystery", type: "No Such Section", category: "veg", price: 100 }, owner)).status, 400);
});

test("only the owner can add a section", async () => {
  const waiter = await login("waiter", "waiter123");
  const chef = await login("chef", "chef123");
  const accountant = await login("accountant", "acc123");
  assert.strictEqual((await api("POST", "/sections", { name: "Drinks 2" }, waiter)).status, 403);
  assert.strictEqual((await api("POST", "/sections", { name: "Drinks 2" }, chef)).status, 403);
  assert.strictEqual((await api("POST", "/sections", { name: "Drinks 2" }, accountant)).status, 403);
  const anon = await api("POST", "/sections", { name: "Drinks 2" }, null);
  assert.strictEqual(anon.status, 401);
});