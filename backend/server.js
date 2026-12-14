const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync(process.env.DB_FILE || "restaurant.db");

db.exec("CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, tbl TEXT, items TEXT, total INTEGER, status TEXT)");
try { db.exec("ALTER TABLE orders ADD COLUMN paid INTEGER DEFAULT 0"); } catch (e) {}
try { db.exec("ALTER TABLE orders ADD COLUMN created_at TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE orders ADD COLUMN paid_at TEXT"); } catch (e) {}

const crypto = require("node:crypto");
db.exec("CREATE TABLE IF NOT EXISTS users (username TEXT PRIMARY KEY, password_hash TEXT, salt TEXT, role TEXT, created_at TEXT)");
function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}
function addUser(username, password, role) {
  const salt = crypto.randomBytes(16).toString("hex");
  db.prepare("INSERT OR REPLACE INTO users (username, password_hash, salt, role, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(username, hashPassword(password, salt), salt, role, new Date().toISOString());
}
if (db.prepare("SELECT COUNT(*) AS c FROM users").get().c === 0) {
  addUser("waiter", "waiter123", "waiter");
  addUser("chef", "chef123", "chef");
  addUser("accountant", "acc123", "accountant");
  addUser("owner", "owner123", "owner");
}
function checkPassword(password, salt, expected) {
  const actual = Buffer.from(hashPassword(password, salt), "hex");
  const want = Buffer.from(expected, "hex");
  if (actual.length !== want.length) return false;
  return crypto.timingSafeEqual(actual, want);
}

db.exec("CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, role TEXT, created_at TEXT)");
const SESSION_HOURS = Number(process.env.SESSION_HOURS || 12);
function sessionRole(token) {
  if (!token) return null;
  const row = db.prepare("SELECT role, created_at FROM sessions WHERE token = ?").get(token);
  if (!row) return null;
  const ageMs = Date.now() - Date.parse(row.created_at);
  if (!(ageMs < SESSION_HOURS * 60 * 60 * 1000)) {
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return null;
  }
  return row.role;
}

function allow(...roles) {
  return (req, res, next) => {
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    const role = sessionRole(token);
    if (!role) return res.status(401).json({ error: "Please log in" });
    if (!roles.includes(role)) return res.status(403).json({ error: "Not allowed for your role" });
    req.role = role; // the route can then tell a chef from a waiter
    next();
  };
}

// Menu with a category: "veg" or "non-veg"
const seedMenu = [
  { id: 1, name: "Paneer Tikka", type: "Starters", category: "veg", price: 200 },
  { id: 2, name: "Gobi Manchurian", type: "Starters", category: "veg", price: 160 },
  { id: 3, name: "Chicken 65", type: "Starters", category: "non-veg", price: 220 },
  { id: 4, name: "Fish Fingers", type: "Starters", category: "non-veg", price: 260 },
  { id: 5, name: "Butter Naan", type: "Breads", category: "veg", price: 50 },
  { id: 6, name: "Garlic Naan", type: "Breads", category: "veg", price: 60 },
  { id: 7, name: "Tandoori Roti", type: "Breads", category: "veg", price: 30 },
  { id: 8, name: "Paneer Butter Masala", type: "Curries", category: "veg", price: 220 },
  { id: 9, name: "Mixed Vegetable Curry", type: "Curries", category: "veg", price: 180 },
  { id: 10, name: "Dal Tadka", type: "Curries", category: "veg", price: 150 },
  { id: 11, name: "Butter Chicken", type: "Curries", category: "non-veg", price: 300 },
  { id: 12, name: "Mutton Rogan Josh", type: "Curries", category: "non-veg", price: 380 },
  { id: 13, name: "Veg Biryani", type: "Biryani", category: "veg", price: 180 },
  { id: 14, name: "Chicken Biryani", type: "Biryani", category: "non-veg", price: 250 },
  { id: 15, name: "Mutton Biryani", type: "Biryani", category: "non-veg", price: 330 },
  { id: 16, name: "Gulab Jamun", type: "Desserts", category: "veg", price: 90 },
  { id: 17, name: "Ice Cream", type: "Desserts", category: "veg", price: 100 },
  { id: 18, name: "Masala Chai", type: "Drinks", category: "veg", price: 40 },
  { id: 19, name: "Sweet Lassi", type: "Drinks", category: "veg", price: 80 },
  { id: 20, name: "Fresh Lime Soda", type: "Drinks", category: "veg", price: 70 },
];

db.exec("CREATE TABLE IF NOT EXISTS menu (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, type TEXT, category TEXT, price INTEGER, hidden INTEGER DEFAULT 0)");
if (db.prepare("SELECT COUNT(*) AS c FROM menu").get().c === 0) {
  const ins = db.prepare("INSERT INTO menu (id, name, type, category, price) VALUES (?, ?, ?, ?, ?)");
  seedMenu.forEach((m) => ins.run(m.id, m.name, m.type, m.category, m.price));
}


app.get("/menu", allow("waiter"), (req, res) => {
  res.json(db.prepare("SELECT * FROM menu WHERE hidden = 0 ORDER BY id").all());
});
app.get("/menu/all", allow("owner"), (req, res) => {
  res.json(db.prepare("SELECT * FROM menu ORDER BY id").all());
});

const PORT = Number(process.env.PORT) || 5000;
app.listen(PORT, () => console.log("Server running on port " + PORT));
// Waiter places an order: { table: 3, items: [{ id: 1, qty: 2 }] }
const ORDER_STATUSES = ["placed", "cooking", "ready", "served"];
// The chef cooks, the waiter carries the food. Each role may only make its own step.
const STATUS_STEPS = {
  chef: { placed: ["cooking", "ready"], cooking: ["ready"] },
  waiter: { ready: ["served"] },
};
app.post("/orders", allow("waiter"), (req, res) => {
  const { table, items } = req.body;
  if (!Number.isInteger(Number(table)) || Number(table) < 1) return res.status(400).json({ error: "Invalid table number" });
  if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: "An order needs at least one dish" });
  let total = 0;
  const lines = [];
  for (const it of items) {
    const id = Number(it && it.id);
    const qty = Number(it && it.qty);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid dish in the order" });
    if (!Number.isInteger(qty) || qty < 1) return res.status(400).json({ error: "Quantity must be a whole number, 1 or more" });
    const dish = db.prepare("SELECT * FROM menu WHERE id = ?").get(id);
    if (!dish || dish.hidden) return res.status(400).json({ error: "Dish not available" });
    total += dish.price * qty;
    lines.push({ name: dish.name, qty, price: dish.price });
  }
  const result = db.prepare("INSERT INTO orders (tbl, items, total, status, created_at) VALUES (?, ?, ?, ?, ?)").run(String(table), JSON.stringify(lines), total, "placed", new Date().toISOString());
res.json({ id: Number(result.lastInsertRowid), table, items: lines, total, status: "placed" });
});

// Chef, accountant and owner see orders
function withNumbers(rows) {
  const count = {};
  return rows.map((r) => {
    count[r.tbl] = (count[r.tbl] || 0) + 1;
    return { id: r.id, table: r.tbl, orderNo: count[r.tbl], createdAt: r.created_at, items: JSON.parse(r.items), total: r.total, status: r.status, paidAt: r.paid_at };
  });
}
app.get("/orders", allow("chef", "owner"), (req, res) => {
  const rows = db.prepare("SELECT * FROM orders WHERE paid = 0 ORDER BY id ASC").all();
res.json(withNumbers(rows));
});

// A diner with no account checks one order with the table number and the order number they were given.
// Both are needed, so an id alone cannot be walked through, and a wrong pair gets the same answer as a missing one.
const NO_ORDER = { error: "No order found for that table and order number" };
app.get("/orders/status", (req, res) => {
  const table = String(req.query.table || "").trim();
  const orderNo = Number(req.query.order);
  if (!/^\d+$/.test(table) || !Number.isInteger(orderNo) || orderNo < 1) return res.status(404).json(NO_ORDER);
  const rows = db.prepare("SELECT * FROM orders WHERE tbl = ? AND paid = 0 ORDER BY id ASC").all(table);
  const order = withNumbers(rows).find((o) => o.orderNo === orderNo);
  if (!order) return res.status(404).json(NO_ORDER);
  res.json({
    table: order.table,
    orderNo: order.orderNo,
    status: order.status,
    placedAt: order.createdAt,
    items: order.items.map((i) => ({ name: i.name, qty: i.qty })),
  });
});

// What the waiter has to carry to a table right now, numbered the same way the kitchen numbers them
app.get("/orders/ready", allow("waiter"), (req, res) => {
  const rows = db.prepare("SELECT * FROM orders WHERE paid = 0 ORDER BY id ASC").all();
  res.json(withNumbers(rows).filter((o) => o.status === "ready"));
});

// Chef updates status: placed -> cooking -> ready. The waiter then marks the order served at the table.
app.patch("/orders/:id", allow("chef", "waiter"), (req, res) => {
  const id = Number(req.params.id);
  const status = req.body.status;
  if (!ORDER_STATUSES.includes(status)) return res.status(400).json({ error: "Status must be one of " + ORDER_STATUSES.join(", ") });
  const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
  if (!order) return res.status(404).json({ error: "Order not found" });
  if (order.paid) return res.status(400).json({ error: "This table's bill is already paid" });
  const steps = STATUS_STEPS[req.role] || {};
  if (!Object.values(steps).flat().includes(status)) return res.status(403).json({ error: "The " + req.role + " cannot mark an order " + status });
  if (!(steps[order.status] || []).includes(status)) {
    if (order.status === "served") return res.status(400).json({ error: "This order has already been served" });
    if (status === "served") return res.status(400).json({ error: "Only an order the chef has marked ready can be served" });
    if (order.status === "ready") return res.status(400).json({ error: "This order is already ready" });
    return res.status(400).json({ error: "An order that is " + order.status + " cannot be marked " + status });
  }
  db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(status, id);
  res.json({ id, status });
});

// Owner sees the bill for each table
app.get("/bills", allow("owner"), (req, res) => {
  const bills = {};
  const rows = db.prepare("SELECT tbl, SUM(total) AS t FROM orders GROUP BY tbl").all();
rows.forEach((r) => { bills[r.tbl] = r.t; });
  res.json(bills);
});

// ---------- login rate limit: 5 failures in 15 minutes, keyed on IP plus username ----------
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;
const loginFailures = new Map();

function failureKey(req, username) {
  return (req.ip || "unknown") + "|" + String(username || "");
}

// Drops failures older than the window and forgets keys with nothing left in it
function recentFailures(key, now) {
  const times = (loginFailures.get(key) || []).filter((t) => now - t < LOGIN_WINDOW_MS);
  if (times.length) loginFailures.set(key, times);
  else loginFailures.delete(key);
  return times;
}

// Keeps the map from growing without bound when many names are tried once each
function sweepFailures(now) {
  if (loginFailures.size < 500) return;
  for (const key of loginFailures.keys()) recentFailures(key, now);
}

app.post("/login", (req, res) => {
  const { username, password } = req.body;
  const now = Date.now();
  const key = failureKey(req, username);
  const failures = recentFailures(key, now);
  if (failures.length >= LOGIN_MAX_FAILURES) {
    const minutes = Math.max(1, Math.ceil((LOGIN_WINDOW_MS - (now - failures[0])) / 60000));
    return res.status(429).json({ error: "Too many attempts. Try again in " + minutes + " minutes." });
  }
  const user = db.prepare("SELECT * FROM users WHERE username = ?").get(String(username || ""));
  if (!user || !checkPassword(String(password || ""), user.salt, user.password_hash)) {
    failures.push(now);
    loginFailures.set(key, failures);
    sweepFailures(now);
    return res.status(401).json({ error: "Wrong username or password" });
  }
  loginFailures.delete(key);
  const token = crypto.randomUUID();
  db.prepare("INSERT INTO sessions (token, role, created_at) VALUES (?, ?, ?)").run(token, user.role, new Date().toISOString());
  res.json({ token, role: user.role });
});

app.get("/bills/:table", allow("accountant", "owner"), (req, res) => {
  const rows = db.prepare("SELECT * FROM orders WHERE tbl = ? AND paid = 0 ORDER BY id ASC").all(req.params.table);
  const orders = withNumbers(rows);
  const total = orders.reduce((sum, o) => sum + o.total, 0);
  res.json({ table: req.params.table, orders, total });
});

// ---------- The waiter sends the table bill to the accountant ----------
db.exec("CREATE TABLE IF NOT EXISTS bill_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, tbl TEXT, requested_at TEXT, status TEXT, settled_at TEXT)");
// One waiting bill per table, so a double tap cannot queue the same table twice
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS one_waiting_bill ON bill_requests (tbl) WHERE status = 'waiting'");

const unpaidOrders = (table) => db.prepare("SELECT * FROM orders WHERE tbl = ? AND paid = 0 ORDER BY id ASC").all(table);
const waitingBill = (table) => db.prepare("SELECT * FROM bill_requests WHERE tbl = ? AND status = 'waiting'").get(table);

app.post("/bills/:table/pay", allow("accountant", "owner"), (req, res) => {
  const now = new Date().toISOString();
  const result = db.prepare("UPDATE orders SET paid = 1, paid_at = ? WHERE tbl = ? AND paid = 0").run(now, req.params.table);
  // Paying the bill takes it off the accountant's waiting list too
  db.prepare("UPDATE bill_requests SET status = 'settled', settled_at = ? WHERE tbl = ? AND status = 'waiting'").run(now, req.params.table);
  res.json({ table: req.params.table, closed: result.changes });
});

// The accountant's queue: one row per table whose bill is waiting, with the money on it right now
function waitingBills() {
  return db.prepare("SELECT * FROM bill_requests WHERE status = 'waiting' ORDER BY id ASC").all().map((r) => {
    const orders = withNumbers(unpaidOrders(r.tbl));
    return {
      id: r.id,
      table: r.tbl,
      requestedAt: r.requested_at,
      orders: orders.length,
      total: orders.reduce((sum, o) => sum + o.total, 0),
      allServed: orders.every((o) => o.status === "served"),
    };
  });
}

// The waiter's own tables: what is still open at each one, and whether its bill has gone to the accountant
app.get("/service/tables", allow("waiter"), (req, res) => {
  const byTable = {};
  withNumbers(db.prepare("SELECT * FROM orders WHERE paid = 0 ORDER BY id ASC").all()).forEach((o) => {
    const t = byTable[o.table] || (byTable[o.table] = { table: o.table, orders: 0, served: 0, total: 0, billWaiting: false, billRequestedAt: null });
    t.orders += 1;
    if (o.status === "served") t.served += 1;
    t.total += o.total;
  });
  const tables = Object.values(byTable).sort((a, b) => Number(a.table) - Number(b.table));
  tables.forEach((t) => {
    const waiting = waitingBill(t.table);
    if (waiting) { t.billWaiting = true; t.billRequestedAt = waiting.requested_at; }
  });
  res.json(tables);
});

// The waiter sends the table bill to the accountant
app.post("/bill-requests", allow("waiter"), (req, res) => {
  if (!Number.isInteger(Number(req.body.table)) || Number(req.body.table) < 1) return res.status(400).json({ error: "Invalid table number" });
  const table = String(Number(req.body.table));
  if (unpaidOrders(table).length === 0) return res.status(400).json({ error: "There is nothing to bill at table " + table });
  if (waitingBill(table)) return res.status(409).json({ error: "The bill for table " + table + " is already with the accountant" });
  const at = new Date().toISOString();
  const result = db.prepare("INSERT INTO bill_requests (tbl, requested_at, status) VALUES (?, ?, 'waiting')").run(table, at);
  res.json({ id: Number(result.lastInsertRowid), table, requestedAt: at });
});

// The waiter can take a bill back if they tapped the wrong table
app.delete("/bill-requests/:table", allow("waiter"), (req, res) => {
  const result = db.prepare("DELETE FROM bill_requests WHERE tbl = ? AND status = 'waiting'").run(String(Number(req.params.table)));
  if (result.changes === 0) return res.status(404).json({ error: "No bill is waiting for that table" });
  res.json({ table: req.params.table, cancelled: true });
});

// The accountant's waiting bills, oldest first
app.get("/bill-requests", allow("accountant", "owner"), (req, res) => {
  res.json(waitingBills());
});

const seedSections = ["Starters", "Breads", "Curries", "Biryani", "Desserts", "Drinks"];
db.exec("CREATE TABLE IF NOT EXISTS sections (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE)");
if (db.prepare("SELECT COUNT(*) AS c FROM sections").get().c === 0) {
  const insSection = db.prepare("INSERT INTO sections (name) VALUES (?)");
  seedSections.forEach((s) => insSection.run(s));
}
const sectionNames = () => db.prepare("SELECT name FROM sections ORDER BY id").all().map((r) => r.name);
app.post("/menu", allow("owner"), (req, res) => {
  const { name, type, category, price } = req.body;
  if (!name || !String(name).trim() || !(Number(price) > 0)) return res.status(400).json({ error: "Name and price required" });
  if (!["veg", "non-veg"].includes(category) || !sectionNames().includes(type)) return res.status(400).json({ error: "Bad category or type" });
  const r = db.prepare("INSERT INTO menu (name, type, category, price) VALUES (?, ?, ?, ?)").run(String(name).trim(), type, category, Math.round(Number(price)));
  res.json({ id: Number(r.lastInsertRowid) });
});
app.patch("/menu/:id", allow("owner"), (req, res) => {
  const id = Number(req.params.id);
  const d = db.prepare("SELECT * FROM menu WHERE id = ?").get(id);
  if (!d) return res.status(404).json({ error: "Dish not found" });
  const b = req.body;
  const name = b.name !== undefined ? String(b.name).trim() : d.name;
  const price = b.price !== undefined ? Math.round(Number(b.price)) : d.price;
  const hidden = b.hidden !== undefined ? (b.hidden ? 1 : 0) : d.hidden;
  if (!name || !(price > 0)) return res.status(400).json({ error: "Invalid name or price" });
  db.prepare("UPDATE menu SET name = ?, price = ?, hidden = ? WHERE id = ?").run(name, price, hidden, id);
  res.json({ id });
});
app.get("/sections", allow("waiter", "owner"), (req, res) => {
  res.json(sectionNames());
});
app.post("/sections", allow("owner"), (req, res) => {
  const name = String(req.body.name || "").trim();
  if (!name) return res.status(400).json({ error: "Section name required" });
  if (name.length > 40) return res.status(400).json({ error: "Section name is too long" });
  if (db.prepare("SELECT id FROM sections WHERE name = ?").get(name)) return res.status(400).json({ error: "That section already exists" });
  const r = db.prepare("INSERT INTO sections (name) VALUES (?)").run(name);
  res.json({ id: Number(r.lastInsertRowid), name });
});
app.delete("/menu/:id", allow("owner"), (req, res) => {
  db.prepare("DELETE FROM menu WHERE id = ?").run(Number(req.params.id));
  res.json({ ok: true });
});

const istDate = (iso) => new Date(new Date(iso).getTime() + 330 * 60000).toISOString().slice(0, 10);
// Everything the daily report shows. The screen and the CSV download both use this, so they always agree.
function dailySales(date) {
  const rows = db.prepare("SELECT * FROM orders WHERE created_at IS NOT NULL").all().filter((r) => istDate(r.created_at) === date);
  const byDish = {};
  let total = 0;
  rows.forEach((r) => {
    total += r.total;
    JSON.parse(r.items).forEach((i) => {
      const d = byDish[i.name] || (byDish[i.name] = { name: i.name, qty: 0, amount: 0 });
      d.qty += i.qty;
      d.amount += i.qty * i.price;
    });
  });
  const dishes = Object.values(byDish).sort((a, b) => b.amount - a.amount);
  const byTable = {};
  rows.forEach((r) => {
    const t = byTable[r.tbl] || (byTable[r.tbl] = { table: r.tbl, total: 0, paid: true, orders: [] });
    t.total += r.total;
    if (!r.paid) t.paid = false;
    t.orders.push({ id: r.id, createdAt: r.created_at, paidAt: r.paid_at, total: r.total, paid: !!r.paid });
  });
  const tables = Object.values(byTable).sort((a, b) => Number(a.table) - Number(b.table));
  const undated = db.prepare("SELECT COALESCE(SUM(total), 0) AS t, COUNT(*) AS n FROM orders WHERE created_at IS NULL").get();
  return { date, orders: rows.length, total, dishes, tables, undated };
}

function salesDateOrToday(req, res) {
  const date = req.query.date || istDate(new Date().toISOString());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: "Use date as YYYY-MM-DD" });
    return null;
  }
  return date;
}

app.get("/sales/daily", allow("owner"), (req, res) => {
  const date = salesDateOrToday(req, res);
  if (!date) return;
  res.json(dailySales(date));
});

// A cell Excel reads as one cell: quoted only when it holds a comma, a quote or a line break
function csvCell(value) {
  const s = String(value === null || value === undefined ? "" : value);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
const csvLine = (cells) => cells.map(csvCell).join(",");

// Times in the CSV read the same as on the screens: 9 Dec, 11:41 am (India time)
const istTime = (iso) => (iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

function dailySalesCsv(report) {
  const lines = [];
  const add = (...cells) => lines.push(csvLine(cells));
  add("Spice Garden - daily sales");
  add("Date", report.date);
  add("Orders", report.orders);
  add("Day total (Rs)", report.total);
  if (report.undated && report.undated.n > 0) add("Undated older orders (Rs)", report.undated.t, "saved before dates were added");
  lines.push("");
  add("Dish", "Qty sold", "Amount (Rs)");
  if (report.dishes.length === 0) add("No sales on this date");
  report.dishes.forEach((d) => add(d.name, d.qty, d.amount));
  lines.push("");
  add("Bills of the day");
  add("Table", "Status", "Orders", "Amount (Rs)");
  report.tables.forEach((t) => add(t.table, t.paid ? "PAID" : "OPEN", t.orders.length, t.total));
  lines.push("");
  add("Orders of the day");
  add("Table", "Order time", "Paid time", "Amount (Rs)", "Status");
  report.tables.forEach((t) => t.orders.forEach((o) => add(t.table, istTime(o.createdAt), istTime(o.paidAt), o.total, o.paid ? "PAID" : "OPEN")));
  return lines.join("\r\n") + "\r\n";
}

app.get("/sales/daily.csv", allow("owner"), (req, res) => {
  const date = salesDateOrToday(req, res);
  if (!date) return;
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="sales-' + date + '.csv"');
  res.send(dailySalesCsv(dailySales(date)));
});

// ---------- Reservations v1 ----------
db.exec("CREATE TABLE IF NOT EXISTS dining_tables (id INTEGER PRIMARY KEY AUTOINCREMENT, number INTEGER UNIQUE, seats INTEGER)");
db.exec("CREATE TABLE IF NOT EXISTS reservations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, phone TEXT, guests INTEGER, table_id INTEGER, date TEXT, start_min INTEGER, status TEXT, hold_extra INTEGER DEFAULT 0, created_at TEXT)");

const SLOT_MIN = 90;            // how long a table is blocked for one booking
const HOLD_MIN = 15;            // we wait this long after the booked time, then it shows Overdue
const EVENING_START = 18 * 60;  // first bookable time 18:00
const LAST_START = 22 * 60 + 15; // last start so the 90 min slot ends by closing (23:45)
const STEP = 30;                // a time every 30 minutes
const IGNORE_WINDOW = process.env.IGNORE_WINDOW === "1";    // set true ONLY while testing outside booking hours

const bookingWindow = (dow) => (dow === 0 || dow === 6 ? [10 * 60, 16 * 60] : [11 * 60, 15 * 60]);
const nowIST = () => {
  const d = new Date(Date.now() + 330 * 60000);
  return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes(), dow: d.getUTCDay() };
};
const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
const eveningSlots = () => {
  const s = [];
  for (let m = EVENING_START; m <= LAST_START; m += STEP) s.push(m);
  return s;
};
function windowStatus() {
  const n = nowIST();
  const [a, b] = bookingWindow(n.dow);
  const open = IGNORE_WINDOW || (n.min >= a && n.min < b);
  return { n, open, message: open ? "" : "Booking hours today are " + hhmm(a) + " to " + hhmm(b) + ". Please come back then." };
}

// Smallest table that fits the guests and is free for the whole 90 minutes
function freeTable(date, startMin, guests) {
  const tables = db.prepare("SELECT * FROM dining_tables WHERE seats >= ? ORDER BY seats ASC, number ASC").all(guests);
  const busy = db.prepare("SELECT table_id FROM reservations WHERE date = ? AND status IN ('booked', 'arrived') AND start_min < ? AND start_min + ? > ?").all(date, startMin + SLOT_MIN, SLOT_MIN, startMin);
  const busyIds = busy.map((b) => b.table_id);
  return tables.find((t) => !busyIds.includes(t.id));
}

app.get("/tables", allow("owner"), (req, res) => {
  res.json(db.prepare("SELECT * FROM dining_tables ORDER BY number").all());
});
app.post("/tables", allow("owner"), (req, res) => {
  const number = Number(req.body.number);
  const seats = Number(req.body.seats);
  if (!Number.isInteger(number) || number < 1) return res.status(400).json({ error: "Table number must be 1 or more" });
  if (!Number.isInteger(seats) || seats < 2 || seats > 20) return res.status(400).json({ error: "Seats must be 2 to 20" });
  if (db.prepare("SELECT id FROM dining_tables WHERE number = ?").get(number)) return res.status(400).json({ error: "Table number already exists" });
  const r = db.prepare("INSERT INTO dining_tables (number, seats) VALUES (?, ?)").run(number, seats);
  res.json({ id: Number(r.lastInsertRowid), number, seats });
});
app.delete("/tables/:id", allow("owner"), (req, res) => {
  const id = Number(req.params.id);
  const active = db.prepare("SELECT COUNT(*) AS c FROM reservations WHERE table_id = ? AND status IN ('booked', 'arrived') AND date >= ?").get(id, nowIST().date).c;
  if (active > 0) return res.status(400).json({ error: "This table has active reservations. Cancel them first." });
  db.prepare("DELETE FROM dining_tables WHERE id = ?").run(id);
  res.json({ ok: true });
});

app.get("/reservations/slots", (req, res) => {
  const guests = Number(req.query.guests);
  if (!Number.isInteger(guests) || guests < 1 || guests > 20) return res.status(400).json({ error: "Guests must be 1 to 20" });
  const w = windowStatus();
  if (!w.open) return res.json({ open: false, message: w.message, date: w.n.date, slots: [] });
  const slots = eveningSlots().filter((m) => freeTable(w.n.date, m, guests)).map(hhmm);
  res.json({ open: true, date: w.n.date, slots, message: slots.length ? "" : "No table for " + guests + " is free this evening. Please call us." });
});

app.post("/reservations", (req, res) => {
  const name = String(req.body.name || "").trim();
  const phone = String(req.body.phone || "").replace(/\s+/g, "");
  const guests = Number(req.body.guests);
  const [h, m] = String(req.body.time || "").split(":").map(Number);
  const start = h * 60 + m;
  if (!name) return res.status(400).json({ error: "Please enter your name" });
  if (!/^\d{10}$/.test(phone)) return res.status(400).json({ error: "Please enter a 10 digit phone number" });
  if (!Number.isInteger(guests) || guests < 1 || guests > 20) return res.status(400).json({ error: "Guests must be 1 to 20" });
  if (!eveningSlots().includes(start)) return res.status(400).json({ error: "Please pick a time from the list" });
  const w = windowStatus();
  if (!w.open) return res.status(400).json({ error: w.message });
  const date = w.n.date;
  if (db.prepare("SELECT id FROM reservations WHERE date = ? AND phone = ? AND status IN ('booked', 'arrived')").get(date, phone)) {
    return res.status(400).json({ error: "This phone number already has a booking today. Please call us to change it." });
  }
  const t = freeTable(date, start, guests);
  if (!t) return res.status(409).json({ error: "That time was just taken. Please pick another time." });
  const r = db.prepare("INSERT INTO reservations (name, phone, guests, table_id, date, start_min, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(name, phone, guests, t.id, date, start, "booked", new Date().toISOString());
  res.json({ id: Number(r.lastInsertRowid), table: t.number, seats: t.seats, date, time: hhmm(start), heldUntil: hhmm(start + HOLD_MIN), endsAt: hhmm(start + SLOT_MIN) });
});

app.get("/reservations", allow("owner"), (req, res) => {
  const n = nowIST();
  const date = req.query.date || n.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: "Use date as YYYY-MM-DD" });
  const rows = db.prepare("SELECT r.*, t.number AS table_number, t.seats AS table_seats FROM reservations r LEFT JOIN dining_tables t ON t.id = r.table_id WHERE r.date = ? ORDER BY r.start_min, r.id").all(date);
  res.json(rows.map((r) => {
    const holdUntil = Math.min(r.start_min + HOLD_MIN + r.hold_extra, r.start_min + SLOT_MIN);
    const overdue = r.status === "booked" && (date < n.date || (date === n.date && n.min >= holdUntil));
    return { id: r.id, name: r.name, phone: r.phone, guests: r.guests, table: r.table_number, seats: r.table_seats, date: r.date, time: hhmm(r.start_min), heldUntil: hhmm(holdUntil), endsAt: hhmm(r.start_min + SLOT_MIN), status: overdue ? "overdue" : r.status };
  }));
});

app.patch("/reservations/:id", allow("owner"), (req, res) => {
  const id = Number(req.params.id);
  const r = db.prepare("SELECT * FROM reservations WHERE id = ?").get(id);
  if (!r) return res.status(404).json({ error: "Reservation not found" });
  if (r.status !== "booked") return res.status(400).json({ error: "This reservation is already " + r.status });
  const action = req.body.action;
  if (action === "arrived") db.prepare("UPDATE reservations SET status = 'arrived' WHERE id = ?").run(id);
  else if (action === "hold") {
  if (r.hold_extra + 2 * HOLD_MIN > SLOT_MIN) return res.status(400).json({ error: "Hold cannot go past the end of the slot. Please cancel instead." });
  db.prepare("UPDATE reservations SET hold_extra = hold_extra + ? WHERE id = ?").run(HOLD_MIN, id);
}
  else if (action === "cancel") db.prepare("UPDATE reservations SET status = 'cancelled' WHERE id = ?").run(id);
  else return res.status(400).json({ error: "Unknown action" });
  res.json({ id, action });
});

// A customer can look up their booking with the phone they booked with
app.post("/reservations/lookup", (req, res) => {
  const phone = String(req.body.phone || "").replace(/\s+/g, "");
  if (!/^\d{10}$/.test(phone)) return res.status(400).json({ error: "Please enter a 10 digit phone number" });
  const n = nowIST();
  const r = db.prepare("SELECT r.*, t.number AS table_number FROM reservations r LEFT JOIN dining_tables t ON t.id = r.table_id WHERE r.phone = ? AND r.status IN ('booked', 'arrived') AND r.date >= ? ORDER BY r.date ASC, r.start_min ASC").get(phone, n.date);
  if (!r) return res.status(404).json({ error: "No booking found for this number" });
  res.json({ id: r.id, name: r.name, date: r.date, time: hhmm(r.start_min), guests: r.guests, table: r.table_number, status: r.status, heldUntil: hhmm(Math.min(r.start_min + HOLD_MIN + r.hold_extra, r.start_min + SLOT_MIN)) });
});

// A customer can cancel their own booking, matched on the phone number
app.post("/reservations/:id/cancel", (req, res) => {
  const id = Number(req.params.id);
  const phone = String(req.body.phone || "").replace(/\s+/g, "");
  const r = db.prepare("SELECT * FROM reservations WHERE id = ?").get(id);
  if (!r || r.phone !== phone) return res.status(404).json({ error: "Booking not found" });
  if (r.status !== "booked") return res.status(400).json({ error: "This booking is already " + r.status });
  db.prepare("UPDATE reservations SET status = 'cancelled' WHERE id = ?").run(id);
  res.json({ id, cancelled: true });
});
