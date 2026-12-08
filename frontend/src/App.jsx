import { useState, useEffect } from "react";

const API = "https://didactic-doodle-69wj7x75rqw7hq7j-5000.app.github.dev";
const json = { "Content-Type": "application/json" };
const sections = ["Starters", "Breads", "Curries", "Biryani", "Desserts", "Drinks"];

const css = `
  body { background: #fff8f0; }
  .app { max-width: 1000px; margin: 0 auto; padding: 16px; text-align: left; font-family: system-ui, sans-serif; color: #222; }
  .top { background: #b5371c; color: white; padding: 14px 20px; border-radius: 12px; display: flex; justify-content: space-between; align-items: center; }
  .top h1 { margin: 0; font-size: 26px; }
  .tabs button { margin-left: 8px; padding: 8px 14px; border: none; border-radius: 20px; cursor: pointer; background: #f3c9bd; color: #5a1a0c; text-transform: capitalize; }
  .tabs button.on { background: white; font-weight: bold; }
  .layout { display: flex; gap: 16px; margin-top: 16px; flex-wrap: wrap; }
  .menu { flex: 2; min-width: 300px; }
  .cart { flex: 1; min-width: 240px; background: white; border-radius: 12px; padding: 14px; height: fit-content; box-shadow: 0 2px 8px #0001; }
  .filters button { margin-right: 8px; padding: 6px 14px; border-radius: 16px; border: 1px solid #b5371c; background: white; cursor: pointer; }
  .filters button.on { background: #b5371c; color: white; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; }
  .card { background: white; border-radius: 10px; padding: 12px; box-shadow: 0 2px 6px #0001; }
  .qty button { width: 28px; height: 28px; border-radius: 50%; border: none; background: #b5371c; color: white; cursor: pointer; }
  .place { width: 100%; padding: 10px; margin-top: 10px; border: none; border-radius: 8px; background: #2e7d32; color: white; font-size: 16px; cursor: pointer; }
  .order { background: white; border-radius: 10px; padding: 12px; margin: 10px 0; box-shadow: 0 2px 6px #0001; border-left: 6px solid gray; }
  .order.placed { border-color: #e53935; }
  .order.cooking { border-color: #fb8c00; }
  .order.ready { border-color: #2e7d32; }
  .badge { float: right; padding: 2px 10px; border-radius: 10px; background: #eee; text-transform: capitalize; }
  .act button { margin-right: 8px; padding: 6px 12px; border: none; border-radius: 6px; cursor: pointer; background: #333; color: white; }
  .big { font-size: 22px; font-weight: bold; }
`;

export default function App() {
  const [role, setRole] = useState(null);
  const [token, setToken] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [menu, setMenu] = useState([]);
  const [orders, setOrders] = useState([]);
  const [bills, setBills] = useState({});
  const [filter, setFilter] = useState("all");
  const [table, setTable] = useState(1);
  const [carts, setCarts] = useState({});
  const cart = carts[table] || {};
  const [billTable, setBillTable] = useState("");
  const [tableBill, setTableBill] = useState(null);
const login = async () => {
  const res = await fetch(API + "/login", { method: "POST", headers: json, body: JSON.stringify({ username, password }) });
  const data = await res.json();
  if (!res.ok) { setLoginError(data.error); return; }
  setToken(data.token);
  setRole(data.role);
  setLoginError("");
};

const logout = () => {
  setToken("");
  setRole(null);
  setOrders([]);
  setBills({});
};

const authHeaders = { ...json, Authorization: "Bearer " + token };
  const load = async () => {
    if (!token) return;
    const get = async (path) => (await fetch(API + path, { headers: authHeaders })).json();
    if (role === "waiter") setMenu(await get("/menu"));
    if (role === "chef" || role === "owner") setOrders(await get("/orders"));
    if (role === "owner") setBills(await get("/bills"));
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [role, token]);

  const change = (id, d) => setCarts({ ...carts, [table]: { ...cart, [id]: Math.max(0, (cart[id] || 0) + d) } });

  const cartItems = menu.filter((m) => cart[m.id] > 0);
  const cartTotal = cartItems.reduce((s, m) => s + m.price * cart[m.id], 0);

  const placeOrder = async () => {
    const items = cartItems.map((m) => ({ id: m.id, qty: cart[m.id] }));
    if (items.length === 0) return;
    if (!Number.isInteger(Number(table)) || Number(table) < 1) { alert("Enter a valid table number (1 or more)"); return; }
    await fetch(API + "/orders", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ table: Number(table), items }),
    });
    setCarts({ ...carts, [table]: {} });
    load();
  };

  const setStatus = async (id, status) => {
    await fetch(API + "/orders/" + id, { method: "PATCH", headers: authHeaders, body: JSON.stringify({ status }) });
    load();
  };

  const grandTotal = Object.values(bills).reduce((a, b) => a + b, 0);
  const dot = (c) => (c === "veg" ? "🟢" : "🔴");
  const fmt = (t) => (t ? new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "");
if (!role) {
    return (
      <div style={{ maxWidth: 320, margin: "80px auto", textAlign: "center" }}>
        <h1>🍽️ Spice Garden</h1>
        <input
          placeholder="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          style={{ display: "block", width: "100%", margin: "8px 0", padding: 8 }}
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ display: "block", width: "100%", margin: "8px 0", padding: 8 }}
        />
        <div style={{ marginBottom: 12 }}>
          {[["waiter", "waiter123"], ["chef", "chef123"], ["accountant", "acc123"], ["owner", "owner123"]].map(([u, p]) => (
            <button key={u} onClick={() => { setUsername(u); setPassword(p); }} style={{ margin: 2 }}>
              {u}
            </button>
          ))}
        </div>
        <button onClick={login} style={{ padding: "8px 24px" }}>Login</button>
        {loginError && <p style={{ color: "red" }}>{loginError}</p>}
      </div>
    );
  }
  return (
    <div className="app">
      <style>{css}</style>
      <div className="top">
        <h1>🍽️ Spice Garden</h1>
        <div className="tabs">
          <span style={{ marginRight: 12 }}>Logged in as: {role}</span>
          <button onClick={logout}>Logout</button>
        </div>
      </div>

      {role === "waiter" && (
        <div className="layout">
          <div className="menu">
            <div className="filters">
              {["all", "veg", "non-veg"].map((f) => (
                <button key={f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>{f}</button>
              ))}
            </div>
            {sections.map((s) => {
              const items = menu.filter((m) => m.type === s && (filter === "all" || m.category === filter));
              if (items.length === 0) return null;
              return (
                <div key={s}>
                  <h2>{s}</h2>
                  <div className="grid">
                    {items.map((m) => (
                      <div className="card" key={m.id}>
                        <div>{dot(m.category)} <b>{m.name}</b></div>
                        <div>Rs {m.price}</div>
                        <div className="qty">
                          <button onClick={() => change(m.id, -1)}>-</button> {cart[m.id] || 0}{" "}
                          <button onClick={() => change(m.id, 1)}>+</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="cart">
            <h2 style={{ marginTop: 0 }}>Current order</h2>
            Table no: <input type="number" value={table} onChange={(e) => setTable(e.target.value)} style={{ width: 60 }} />
            {cartItems.length === 0 && <p>No items yet</p>}
            {cartItems.map((m) => (
              <div key={m.id}>{cart[m.id]} x {m.name} = Rs {cart[m.id] * m.price}</div>
            ))}
            <p className="big">Total: Rs {cartTotal}</p>
            <button className="place" onClick={placeOrder}>Place order</button>
          </div>
        </div>
      )}

      {role === "chef" && (
        <div>
          <h2>Kitchen orders</h2>
          {orders.filter((o) => o.status !== "ready").length === 0 && <p>No pending orders</p>}
          {orders.filter((o) => o.status !== "ready").map((o) => (
            <div key={o.id} className={"order " + o.status}>
              <span className="badge">{o.status}</span>
              <b>Table {o.table}</b> · Order {o.orderNo} · {fmt(o.createdAt)}
              {o.items.map((i, k) => <div key={k}>{i.qty} x {i.name}</div>)}
              <div className="act" style={{ marginTop: 8 }}>
                <button onClick={() => setStatus(o.id, "cooking")}>Start cooking</button>
                <button onClick={() => setStatus(o.id, "ready")}>Mark ready</button>
              </div>
            </div>
          ))}
        </div>
      )}

    {role === "accountant" && (
          <div>
            <h2>Table bill</h2>
            <input
              type="number"
              placeholder="Table number"
              value={billTable}
              onChange={(e) => setBillTable(e.target.value)}
            />
            <button
              onClick={async () => {
                const res = await fetch(API + "/bills/" + billTable, { headers: authHeaders });
                setTableBill(res.ok ? await res.json() : null);
              }}
            >
              Get bill
            </button>
            {tableBill && (
              <div className="order">
                <b>Table {tableBill.table}</b>
                {tableBill.orders.map((o) => (
                  <div key={o.id}>
                    Order {o.orderNo} ({fmt(o.createdAt)}): Rs {o.total}
                  </div>
                ))}
                <b>Total: Rs {tableBill.total}</b>
                {tableBill.orders.length > 0 && (
  <div>
    <button
      onClick={async () => {
        await fetch(API + "/bills/" + tableBill.table + "/pay", { method: "POST", headers: authHeaders });
        setTableBill(null);
      }}
    >
      Mark bill paid
    </button>
  </div>
)}
              </div>
            )}
          </div>
        )}

      {role === "owner" && (
        <div>
          <h2>Open orders</h2>
            {orders.map((o) => (
              <div key={o.id} className={"order " + o.status}>
                <span className="badge">{o.status}</span>
                <b>Table {o.table}</b> · Order {o.orderNo} · {fmt(o.createdAt)}
                {o.items.map((i, k) => (
                  <div key={k}>{i.qty} x {i.name}</div>
                ))}
                <b>Total: Rs {o.total}</b>
              </div>
            ))}
          <h2>Sales per table</h2>
          <div className="grid">
            {Object.entries(bills).map(([t, amount]) => (
              <div className="card" key={t}><b>Table {t}</b><div className="big">Rs {amount}</div></div>
            ))}
          </div>
          <h2>Total sales: Rs {grandTotal}</h2>
        </div>
      )}
    </div>
  );
}