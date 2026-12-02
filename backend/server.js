const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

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

// Orders are kept in memory for now
let orders = [];
let nextOrderId = 1;

app.get("/menu", (req, res) => {
  const { category } = req.query;
  if (category) {
    return res.json(menu.filter((item) => item.category === category));
  }
  res.json(menu);
});

app.listen(5000, () => console.log("Server running on port 5000"));
// Waiter places an order: { table: 3, items: [{ id: 1, qty: 2 }] }
app.post("/orders", (req, res) => {
  const { table, items } = req.body;
  let total = 0;
  const lines = items.map((it) => {
    const dish = menu.find((m) => m.id === it.id);
    total += dish.price * it.qty;
    return { name: dish.name, qty: it.qty, price: dish.price };
  });
  const order = { id: nextOrderId++, table, items: lines, total, status: "placed" };
  orders.push(order);
  res.json(order);
});

// Chef, accountant and owner see orders
app.get("/orders", (req, res) => {
  res.json(orders);
});

// Chef updates status: placed -> cooking -> ready
app.patch("/orders/:id", (req, res) => {
  const order = orders.find((o) => o.id === Number(req.params.id));
  if (!order) return res.status(404).json({ error: "Order not found" });
  order.status = req.body.status;
  res.json(order);
});

// Owner sees the bill for each table
app.get("/bills", (req, res) => {
  const bills = {};
  orders.forEach((o) => {
    bills[o.table] = (bills[o.table] || 0) + o.total;
  });
  res.json(bills);
});