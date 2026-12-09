const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync("restaurant.db");

db.exec("CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, tbl TEXT, items TEXT, total INTEGER, status TEXT)");
try { db.exec("ALTER TABLE orders ADD COLUMN paid INTEGER DEFAULT 0"); } catch (e) {}
try { db.exec("ALTER TABLE orders ADD COLUMN created_at TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE orders ADD COLUMN paid_at TEXT"); } catch (e) {}
const users = {
  waiter: { password: "waiter123", role: "waiter" },
  chef: { password: "chef123", role: "chef" },
  accountant: { password: "acc123", role: "accountant" },
  owner: { password: "owner123", role: "owner" },
};
const sessions = {};

function allow(...roles) {
  return (req, res, next) => {
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    const role = sessions[token];
    if (!role) return res.status(401).json({ error: "Please log in" });
    if (!roles.includes(role)) return res.status(403).json({ error: "Not allowed for your role" });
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

app.listen(5000, () => console.log("Server running on port 5000"));
// Waiter places an order: { table: 3, items: [{ id: 1, qty: 2 }] }
app.post("/orders", allow("waiter"), (req, res) => {
  const { table, items } = req.body;
  if (!Number.isInteger(Number(table)) || Number(table) < 1) return res.status(400).json({ error: "Invalid table number" });
  let total = 0;
  const lines = [];
  for (const it of items) {
    const dish = db.prepare("SELECT * FROM menu WHERE id = ?").get(it.id);
    if (!dish || dish.hidden) return res.status(400).json({ error: "Dish not available" });
    total += dish.price * it.qty;
    lines.push({ name: dish.name, qty: it.qty, price: dish.price });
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

// Chef updates status: placed -> cooking -> ready
app.patch("/orders/:id", allow("chef"), (req, res) => {
  const id = Number(req.params.id);
const result = db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(req.body.status, id);
if (result.changes === 0) return res.status(404).json({ error: "Order not found" });
res.json({ id, status: req.body.status });
});

// Owner sees the bill for each table
app.get("/bills", allow("owner"), (req, res) => {
  const bills = {};
  const rows = db.prepare("SELECT tbl, SUM(total) AS t FROM orders GROUP BY tbl").all();
rows.forEach((r) => { bills[r.tbl] = r.t; });
  res.json(bills);
});

app.post("/login", (req, res) => {
  const { username, password } = req.body;
  const user = users[username];
  if (!user || user.password !== password) {
    return res.status(401).json({ error: "Wrong username or password" });
  }
  const token = crypto.randomUUID();
  sessions[token] = user.role;
  res.json({ token, role: user.role });
});

app.get("/bills/:table", allow("accountant", "owner"), (req, res) => {
  const rows = db.prepare("SELECT * FROM orders WHERE tbl = ? AND paid = 0 ORDER BY id ASC").all(req.params.table);
  const orders = withNumbers(rows);
  const total = orders.reduce((sum, o) => sum + o.total, 0);
  res.json({ table: req.params.table, orders, total });
});

app.post("/bills/:table/pay", allow("accountant", "owner"), (req, res) => {
  const result = db.prepare("UPDATE orders SET paid = 1, paid_at = ? WHERE tbl = ? AND paid = 0").run(new Date().toISOString(), req.params.table);
  res.json({ table: req.params.table, closed: result.changes });
});

const dishTypes = ["Starters", "Breads", "Curries", "Biryani", "Desserts", "Drinks"];
app.post("/menu", allow("owner"), (req, res) => {
  const { name, type, category, price } = req.body;
  if (!name || !String(name).trim() || !(Number(price) > 0)) return res.status(400).json({ error: "Name and price required" });
  if (!["veg", "non-veg"].includes(category) || !dishTypes.includes(type)) return res.status(400).json({ error: "Bad category or type" });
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
app.delete("/menu/:id", allow("owner"), (req, res) => {
  db.prepare("DELETE FROM menu WHERE id = ?").run(Number(req.params.id));
  res.json({ ok: true });
});

const istDate = (iso) => new Date(new Date(iso).getTime() + 330 * 60000).toISOString().slice(0, 10);
app.get("/sales/daily", allow("owner"), (req, res) => {
  const date = req.query.date || istDate(new Date().toISOString());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: "Use date as YYYY-MM-DD" });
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
res.json({ date, orders: rows.length, total, dishes, tables, undated });
});

