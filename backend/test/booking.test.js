const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PORT = 6700 + Math.floor(Math.random() * 300);
const DB = path.join(os.tmpdir(), "test-booking-" + Date.now() + ".db");
const BASE = "http://127.0.0.1:" + PORT;
const PHONE = "9876500011";
let server;

async function api(method, url, body, token) {
  const res = await fetch(BASE + url, {
    method,
    headers: Object.assign({ "Content-Type": "application/json" }, token ? { Authorization: "Bearer " + token } : {}),
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

before(async () => {
  server = spawn(process.execPath, ["server.js"], {
    cwd: path.join(__dirname, ".."),
    env: Object.assign({}, process.env, { PORT: String(PORT), DB_FILE: DB, IGNORE_WINDOW: "1" }),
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

async function ownerToken() {
  const r = await api("POST", "/login", { username: "owner", password: "owner123" });
  return r.data.token;
}

test("a customer can book, find the booking and cancel it", async () => {
  const owner = await ownerToken();
  const table = await api("POST", "/tables", { number: 1, seats: 4 }, owner);
  assert.strictEqual(table.status, 200);

  const booked = await api("POST", "/reservations", { name: "Test Guest", phone: PHONE, guests: 2, time: "18:00" });
  assert.strictEqual(booked.status, 200);
  assert.strictEqual(booked.data.time, "18:00");
  assert.strictEqual(booked.data.table, 1);

  const found = await api("POST", "/reservations/lookup", { phone: PHONE });
  assert.strictEqual(found.status, 200);
  assert.strictEqual(found.data.time, "18:00");
  assert.strictEqual(found.data.guests, 2);
  assert.strictEqual(found.data.status, "booked");
  assert.ok(found.data.heldUntil);

  const slotsBefore = await api("GET", "/reservations/slots?guests=2");
  assert.ok(!slotsBefore.data.slots.includes("18:00"), "18:00 should be taken before cancelling");

  const wrongPhone = await api("POST", "/reservations/" + booked.data.id + "/cancel", { phone: "9999999999" });
  assert.strictEqual(wrongPhone.status, 404);

  const cancelled = await api("POST", "/reservations/" + booked.data.id + "/cancel", { phone: PHONE });
  assert.strictEqual(cancelled.status, 200);
  assert.strictEqual(cancelled.data.cancelled, true);

  const again = await api("POST", "/reservations/" + booked.data.id + "/cancel", { phone: PHONE });
  assert.strictEqual(again.status, 400);

  const gone = await api("POST", "/reservations/lookup", { phone: PHONE });
  assert.strictEqual(gone.status, 404);

  const slotsAfter = await api("GET", "/reservations/slots?guests=2");
  assert.ok(slotsAfter.data.slots.includes("18:00"), "18:00 should be free again after cancelling");
});

test("lookup rejects a phone number that is not 10 digits", async () => {
  assert.strictEqual((await api("POST", "/reservations/lookup", { phone: "12345" })).status, 400);
  assert.strictEqual((await api("POST", "/reservations/lookup", {})).status, 400);
});

test("an unknown number finds nothing", async () => {
  assert.strictEqual((await api("POST", "/reservations/lookup", { phone: "9123456780" })).status, 404);
});