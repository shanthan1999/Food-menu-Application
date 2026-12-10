const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PORT = 7000 + Math.floor(Math.random() * 300);
const DB = path.join(os.tmpdir(), "test-menu-" + Date.now() + ".db");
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

test("the owner can change a dish name and price", async () => {
  const owner = await login("owner", "owner123");
  const waiter = await login("waiter", "waiter123");
  const before = await api("GET", "/menu/all", null, owner);
  const dish = before.data.find((d) => d.name === "Butter Naan");

  const edit = await api("PATCH", "/menu/" + dish.id, { name: "Butter Naan (2 pcs)", price: 60 }, owner);
  assert.strictEqual(edit.status, 200);

  const afterEdit = await api("GET", "/menu/all", null, owner);
  const changed = afterEdit.data.find((d) => d.id === dish.id);
  assert.strictEqual(changed.name, "Butter Naan (2 pcs)");
  assert.strictEqual(changed.price, 60);

  const waiterMenu = await api("GET", "/menu", null, waiter);
  const seen = waiterMenu.data.find((d) => d.id === dish.id);
  assert.strictEqual(seen.price, 60);
});

test("an edit with a bad price or empty name is refused", async () => {
  const owner = await login("owner", "owner123");
  const all = await api("GET", "/menu/all", null, owner);
  const dish = all.data[0];
  assert.strictEqual((await api("PATCH", "/menu/" + dish.id, { price: 0 }, owner)).status, 400);
  assert.strictEqual((await api("PATCH", "/menu/" + dish.id, { name: "   " }, owner)).status, 400);
  assert.strictEqual((await api("PATCH", "/menu/999999", { price: 50 }, owner)).status, 404);
});

test("only the owner can edit the menu", async () => {
  const waiter = await login("waiter", "waiter123");
  const chef = await login("chef", "chef123");
  const owner = await login("owner", "owner123");
  const all = await api("GET", "/menu/all", null, owner);
  const dish = all.data[0];
  assert.strictEqual((await api("PATCH", "/menu/" + dish.id, { price: 99 }, waiter)).status, 403);
  assert.strictEqual((await api("PATCH", "/menu/" + dish.id, { price: 99 }, chef)).status, 403);
});

test("a sold out dish disappears from the waiter menu but stays for the owner", async () => {
  const owner = await login("owner", "owner123");
  const waiter = await login("waiter", "waiter123");
  const all = await api("GET", "/menu/all", null, owner);
  const dish = all.data[1];

  assert.strictEqual((await api("PATCH", "/menu/" + dish.id, { hidden: true }, owner)).status, 200);
  const waiterMenu = await api("GET", "/menu", null, waiter);
  assert.ok(!waiterMenu.data.some((d) => d.id === dish.id), "sold out dish should be hidden from waiters");
  const ownerMenu = await api("GET", "/menu/all", null, owner);
  assert.ok(ownerMenu.data.some((d) => d.id === dish.id && d.hidden === 1));
  await api("PATCH", "/menu/" + dish.id, { hidden: false }, owner);
  const back = await api("GET", "/menu", null, waiter);
  assert.ok(back.data.some((d) => d.id === dish.id), "dish should come back when shown again");
});