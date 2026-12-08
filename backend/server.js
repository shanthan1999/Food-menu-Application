const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync("restaurant.db");

db.exec("CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, tbl TEXT, items TEXT, total INTEGER, status TEXT)");
try { db.exec("ALTER TABLE orders ADD COLUMN paid INTEGER DEFAULT 0"); } catch (e) {}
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
const menu = [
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


app.get("/menu", allow("waiter"), (req, res) => {
  const { category } = req.query;
  if (category) {
    return res.json(menu.filter((item) => item.category === category));
  }
  res.json(menu);
});

app.listen(5000, () => console.log("Server running on port 5000"));
// Waiter places an order: { table: 3, items: [{ id: 1, qty: 2 }] }
app.post("/orders", allow("waiter"), (req, res) => {
  const { table, items } = req.body;
  if (!Number.isInteger(Number(table)) || Number(table) < 1) return res.status(400).json({ error: "Invalid table number" });
  let total = 0;
  const lines = items.map((it) => {
    const dish = menu.find((m) => m.id === it.id);
    total += dish.price * it.qty;
    return { name: dish.name, qty: it.qty, price: dish.price };
  });
  const result = db.prepare("INSERT INTO orders (tbl, items, total, status, created_at) VALUES (?, ?, ?, ?, ?)").run(String(table), JSON.stringify(lines), total, "placed", new Date().toISOString());
res.json({ id: Number(result.lastInsertRowid), table, items: lines, total, status: "placed" });
});

// Chef, accountant and owner see orders
function withNumbers(rows) {
  const count = {};
  return rows.map((r) => {
    count[r.tbl] = (count[r.tbl] || 0) + 1;
    return { id: r.id, table: r.tbl, orderNo: count[r.tbl], createdAt: r.created_at, items: JSON.parse(r.items), total: r.total, status: r.status };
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
  const result = db.prepare("UPDATE orders SET paid = 1 WHERE tbl = ? AND paid = 0").run(req.params.table);
  res.json({ table: req.params.table, closed: result.changes });
});