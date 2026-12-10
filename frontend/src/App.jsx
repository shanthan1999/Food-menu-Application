import { useState, useEffect } from "react";

const API = import.meta.env.VITE_API_URL || "https://didactic-doodle-69wj7x75rqw7hq7j-5000.app.github.dev";
const json = { "Content-Type": "application/json" };
const RESTAURANT_PHONE = import.meta.env.VITE_RESTAURANT_PHONE || "9000000000";
const defaultSections = ["Starters", "Breads", "Curries", "Biryani", "Desserts", "Drinks"];
const todayIST = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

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

function OwnerTables({ token }) {
  const [tables, setTables] = useState([]);
  const [number, setNumber] = useState("");
  const [seats, setSeats] = useState("");
  const [error, setError] = useState("");
  const headers = { ...json, Authorization: "Bearer " + token };
  const load = async () => {
    const res = await fetch(API + "/tables", { headers });
    if (res.ok) setTables(await res.json());
  };
  useEffect(() => {
    load();
  }, [token]);
  const add = async () => {
    const res = await fetch(API + "/tables", {
      method: "POST",
      headers,
      body: JSON.stringify({ number: Number(number), seats: Number(seats) }),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.error); return; }
    setError("");
    setNumber("");
    setSeats("");
    load();
  };
  const remove = async (t) => {
    if (!confirm("Remove table " + t.number + "?")) return;
    const res = await fetch(API + "/tables/" + t.id, { method: "DELETE", headers });
    const data = await res.json();
    if (!res.ok) alert(data.error);
    load();
  };
  return (
    <div>
      <div className="order">
        <b>Add a table</b><br />
        <input type="number" placeholder="Table no" value={number} onChange={(e) => setNumber(e.target.value)} style={{ width: 80 }} />{" "}
        <input type="number" placeholder="Seats (2 to 20)" value={seats} onChange={(e) => setSeats(e.target.value)} style={{ width: 120 }} />{" "}
        <button onClick={add}>Add table</button>
        {error && <p style={{ color: "red" }}>{error}</p>}
      </div>
      {tables.map((t) => (
        <div key={t.id} className="order">
          <b>Table {t.number}</b> · {t.seats} seats
          <div className="act" style={{ marginTop: 8 }}>
            <button onClick={() => remove(t)}>Remove</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function OwnerReservations({ token }) {
  const [rows, setRows] = useState([]);
  const [date, setDate] = useState(todayIST());
  const headers = { ...json, Authorization: "Bearer " + token };
  const load = async () => {
    const res = await fetch(API + "/reservations?date=" + date, { headers });
    if (res.ok) setRows(await res.json());
  };
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [token, date]);
  const act = async (id, action) => {
    const res = await fetch(API + "/reservations/" + id, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ action }),
    });
    if (!res.ok) alert((await res.json()).error);
    load();
  };
  const colour = { booked: "#fb8c00", overdue: "#e53935", arrived: "#2e7d32", cancelled: "#999999" };
  return (
    <div>
      <div className="order">
        Date: <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />{" "}
        <button onClick={() => setDate(todayIST())}>Today</button>
      </div>
      {rows.length === 0 && <p>No reservations on this date</p>}
      {rows.map((r) => (
        <div key={r.id} className="order" style={{ borderLeftColor: colour[r.status] }}>
          <span className="badge">{r.status}</span>
          <b>{r.time}</b> · {r.name} · {r.guests} guests
          <div>Table {r.table || "-"} ({r.seats || "-"} seats) · held until {r.heldUntil} · slot ends {r.endsAt}</div>
          <div><a href={"tel:" + r.phone}>Call {r.phone}</a></div>
          {(r.status === "booked" || r.status === "overdue") && (
            <div className="act" style={{ marginTop: 8 }}>
              <button onClick={() => act(r.id, "arrived")}>Arrived</button>
              <button onClick={() => act(r.id, "hold")}>Hold 15 more min</button>
              <button onClick={() => { if (confirm("Cancel the booking for " + r.name + "?")) act(r.id, "cancel"); }}>Cancel</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function BookTable({ onBack }) {
  const [guests, setGuests] = useState(2);
  const [info, setInfo] = useState(null);
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);
  const [findPhone, setFindPhone] = useState("");
  const [found, setFound] = useState(null);
  const [findMsg, setFindMsg] = useState("");
  const findBooking = async () => {
    setFindMsg("");
    setFound(null);
    const res = await fetch(API + "/reservations/lookup", {
      method: "POST",
      headers: json,
      body: JSON.stringify({ phone: findPhone }),
    });
    const data = await res.json();
    if (!res.ok) { setFindMsg(data.error); return; }
    setFound(data);
  };
  const cancelBooking = async () => {
    const res = await fetch(API + "/reservations/" + found.id + "/cancel", {
      method: "POST",
      headers: json,
      body: JSON.stringify({ phone: findPhone }),
    });
    const data = await res.json();
    if (!res.ok) { setFindMsg(data.error); return; }
    setFound(null);
    setFindMsg("Your booking is cancelled. Thank you for telling us.");
  };
  const loadSlots = async () => {
    const res = await fetch(API + "/reservations/slots?guests=" + guests);
    const data = await res.json();
    setInfo(res.ok ? data : null);
  };
  useEffect(() => {
    setTime("");
    loadSlots();
  }, [guests]);
  const book = async () => {
    setError("");
    if (!name.trim()) { setError("Please enter your name"); return; }
    if (!time) { setError("Please pick a time"); return; }
    const res = await fetch(API + "/reservations", {
      method: "POST",
      headers: json,
      body: JSON.stringify({ name, phone, guests: Number(guests), time }),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.error); loadSlots(); return; }
    setDone(data);
  };
  const box = { maxWidth: 360, margin: "40px auto", padding: 12, fontFamily: "system-ui, sans-serif" };
  const field = { display: "block", width: "100%", margin: "8px 0", padding: 8, boxSizing: "border-box" };
  if (done) {
    return (
      <div style={box}>
        <h1>Table booked</h1>
        <p>
          <b>{name}</b>, table {done.table} for {guests} guests on {done.date} at {done.time}.
        </p>
        <p>Your table is held until {done.heldUntil} and is yours until {done.endsAt}.</p>
        <p>If you will be late, please call us on {RESTAURANT_PHONE}.</p>
        <button onClick={onBack}>Back</button>
      </div>
    );
  }
  return (
    <div style={box}>
      <h1>Book a table</h1>
      {info && !info.open && <p style={{ color: "red" }}>{info.message}</p>}
      {info && info.open && (
        <div>
          <p>Booking for this evening, {info.date}. We hold your table for 15 minutes after your time. Please call us if you are late.</p>
          Guests:{" "}
          <select value={guests} onChange={(e) => setGuests(Number(e.target.value))}>
            {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <p>Pick a time:</p>
          {info.slots.length === 0 && <p style={{ color: "red" }}>{info.message}</p>}
          {info.slots.map((s) => (
            <button
              key={s}
              onClick={() => setTime(s)}
              style={{ margin: 4, padding: "6px 12px", border: "1px solid #b5371c", borderRadius: 16, cursor: "pointer", background: time === s ? "#b5371c" : "white", color: time === s ? "white" : "#222" }}
            >
              {s}
            </button>
          ))}
          <input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} style={field} />
          <input placeholder="Phone (10 digits)" value={phone} onChange={(e) => setPhone(e.target.value)} style={field} />
          <button onClick={book} style={{ padding: "8px 24px" }}>Book table</button>
          <hr />
      <h3>Already booked?</h3>
      <p>Enter the phone number you booked with to see or cancel your booking.</p>
      <input placeholder="Phone (10 digits)" value={findPhone} onChange={(e) => setFindPhone(e.target.value)} style={field} />
      <button onClick={findBooking} style={{ padding: "8px 24px" }}>Find my booking</button>
      {findMsg && <p>{findMsg}</p>}
      {found && (
        <div>
          <p><b>{found.name}</b>, table {found.table} for {found.guests} guests on {found.date} at {found.time}.</p>
          <p>Status: {found.status}. Your table is held until {found.heldUntil}.</p>
          <button onClick={() => { if (confirm("Cancel your booking for " + found.time + "?")) cancelBooking(); }} style={{ padding: "8px 24px" }}>Cancel my booking</button>
        </div>
      )}
      <p><button onClick={onBack}>Back</button></p>
        </div>
      )}
      {error && <p style={{ color: "red" }}>{error}</p>}
      
    </div>
  );
}

export default function App() {
  const [role, setRole] = useState(null);
  const [token, setToken] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [menu, setMenu] = useState([]);
  const [allMenu, setAllMenu] = useState([]);
  const [sections, setSections] = useState(defaultSections);
  const [newSection, setNewSection] = useState("");
  const [dish, setDish] = useState({ name: "", type: "Starters", category: "veg", price: "" });
  const [editing, setEditing] = useState(null);
  const [orders, setOrders] = useState([]);
  const [bills, setBills] = useState({});
  const [filter, setFilter] = useState("all");
  const [table, setTable] = useState(1);
  const [carts, setCarts] = useState({});
  const cart = carts[table] || {};
  const [billTable, setBillTable] = useState("");
  const [tableBill, setTableBill] = useState(null);
  const [salesDate, setSalesDate] = useState(todayIST());
  const [sales, setSales] = useState(null);
  const [booking, setBooking] = useState(false);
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
  setSales(null);
};

const authHeaders = { ...json, Authorization: "Bearer " + token };
  const load = async () => {
    if (!token) return;
    const get = async (path) => (await fetch(API + path, { headers: authHeaders })).json();
    if (role === "waiter") setMenu(await get("/menu"));
    if (role === "waiter" || role === "owner") setSections(await get("/sections"));
    if (role === "chef" || role === "owner") setOrders(await get("/orders"));
    if (role === "owner") setBills(await get("/bills"));
    if (role === "owner") setAllMenu(await get("/menu/all"));
    if (role === "owner") setSales(await get("/sales/daily?date=" + salesDate));
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [role, token, salesDate]);

  const change = (id, d) => setCarts({ ...carts, [table]: { ...cart, [id]: Math.max(0, (cart[id] || 0) + d) } });

  const cartItems = menu.filter((m) => cart[m.id] > 0);
  const cartTotal = cartItems.reduce((s, m) => s + m.price * cart[m.id], 0);

  const placeOrder = async () => {
    const items = cartItems.map((m) => ({ id: m.id, qty: cart[m.id] }));
    if (items.length === 0) return;
    if (!Number.isInteger(Number(table)) || Number(table) < 1) { alert("Enter a valid table number (1 or more)"); return; }
    const res = await fetch(API + "/orders", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ table: Number(table), items }),
    });
    if (!res.ok) { alert("A dish in this order is no longer available. Remove it and try again."); return; }
    setCarts({ ...carts, [table]: {} });
    load();
  };

  const setStatus = async (id, status) => {
    await fetch(API + "/orders/" + id, { method: "PATCH", headers: authHeaders, body: JSON.stringify({ status }) });
    load();
  };

  const menuCall = async (path, method, body) => {
  await fetch(API + path, { method, headers: authHeaders, body: body ? JSON.stringify(body) : undefined });
  load();
};
const addSection = async () => {
  if (!newSection.trim()) { alert("Enter a section name"); return; }
  const res = await fetch(API + "/sections", { method: "POST", headers: authHeaders, body: JSON.stringify({ name: newSection.trim() }) });
  const data = await res.json();
  if (!res.ok) { alert(data.error); return; }
  setNewSection("");
  load();
};
const addDish = async () => {
  if (!dish.name.trim() || !(Number(dish.price) > 0)) { alert("Enter a dish name and a price above 0"); return; }
  await menuCall("/menu", "POST", ["Desserts", "Drinks"].includes(dish.type) ? { ...dish, category: "veg" } : dish);
  setDish({ ...dish, name: "", price: "" });
};
const editDish = (m) => {
  setEditing({ id: m.id, name: m.name, price: String(m.price) });
};
const saveEdit = async () => {
  if (!editing) return;
  if (!editing.name.trim() || !(Number(editing.price) > 0)) { alert("Enter a dish name and a price above 0"); return; }
  await menuCall("/menu/" + editing.id, "PATCH", { name: editing.name.trim(), price: Number(editing.price) });
  setEditing(null);
};
const removeDish = (m) => {
  if (confirm("Remove " + m.name + " for good? (Use Sold out to hide it for today.)")) menuCall("/menu/" + m.id, "DELETE");
};

  const grandTotal = Object.values(bills).reduce((a, b) => a + b, 0);
  const printBill = () => {
    if (!tableBill) return;
    const rows = tableBill.orders.map((o) => o.items.map((i) =>
      "<tr><td>" + i.qty + " x " + i.name + "</td><td style=\"text-align:right\">Rs " + (i.price * i.qty) + "</td></tr>"
    ).join("")).join("");
    const html = "<html><head><title>Bill table " + tableBill.table + "</title>" +
      "<style>body{font-family:system-ui,sans-serif;padding:24px;max-width:360px;margin:0 auto}" +
      "h2{margin:0 0 4px}td{padding:2px 0}hr{border:none;border-top:1px dashed #999;margin:8px 0}</style></head><body>" +
      "<h2>Spice Garden</h2>" +
      "<div>Table " + tableBill.table + "</div>" +
      "<div>" + new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + "</div><hr />" +
      "<table style=\"width:100%\">" + rows + "</table><hr />" +
      "<div style=\"display:flex;justify-content:space-between\"><b>Total</b><b>Rs " + tableBill.total + "</b></div>" +
      "<p style=\"text-align:center;margin-top:16px\">Thank you. Please visit again.</p>" +
      "<script>window.print()</script></body></html>";
    const w = window.open("", "_blank", "width=420,height=640");
    if (!w) { alert("Please allow pop-ups for this site to print the bill"); return; }
    w.document.write(html);
    w.document.close();
  };
  const dot = (c) => (c === "veg" ? "🟢" : "🔴");
  const fmt = (t) => (t ? new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
if (!role && booking) return <BookTable onBack={() => setBooking(false)} />;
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
        <div style={{ marginTop: 16 }}><button onClick={() => setBooking(true)}>Book a table</button></div>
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
                <b>Table {tableBill.table}</b>{tableBill.orders[0] && " · first order " + fmt(tableBill.orders[0].createdAt)}
                {tableBill.orders.map((o) => (
                  <div key={o.id}>
                    Order {o.orderNo} ({fmt(o.createdAt)}): Rs {o.total}
                  </div>
                ))}
                <b>Total: Rs {tableBill.total}</b>
                <div style={{ marginTop: 8 }}>
                  <button onClick={printBill}>Print bill</button>
                </div>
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
          <h2>All-time sales: Rs {grandTotal} (all orders, paid and open)</h2>
          <h2>Sales per dish</h2>
<div className="order">
  Date: <input type="date" value={salesDate} onChange={(e) => setSalesDate(e.target.value)} />{" "}
  <button onClick={() => setSalesDate(todayIST())}>Today</button>
  {sales && sales.dishes && (
    <div style={{ marginTop: 8 }}>
      {sales.dishes.length === 0 && <p>No sales on this date</p>}
      {sales.dishes.length > 0 && (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left" }}><th>Dish</th><th>Qty sold</th><th>Amount (Rs)</th></tr>
          </thead>
          <tbody>
            {sales.dishes.map((d) => (
              <tr key={d.name}><td>{d.name}</td><td>{d.qty}</td><td>{d.amount}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="big">Day total: Rs {sales.total} · {sales.orders} orders</p>
      {sales.undated && sales.undated.n > 0 && <p>Undated older orders: Rs {sales.undated.t} · {sales.undated.n} orders (saved before dates were added)</p>}
      <h3>Bills of the day</h3>
      {sales.tables && sales.tables.map((t) => (
        <div key={t.table} style={{ marginTop: 8 }}>
          <b>Table {t.table}</b> · Rs {t.total} · {t.paid ? "PAID" : "OPEN"}
          {t.orders.map((o) => (
            <div key={o.id}>{fmt(o.createdAt)}: Rs {o.total}{o.paid ? (o.paidAt ? " (paid " + fmt(o.paidAt) + ")" : " (paid)") : ""}</div>
          ))}
        </div>
      ))}
    </div>
  )}
</div>
          <h2>Table reservations</h2>
          <OwnerReservations token={token} />
          <h2>Dining tables</h2>
          <OwnerTables token={token} />
          <h2>Manage menu</h2>
          <div className="order">
            <b>Add a section</b><br />
            <input placeholder="New section name" value={newSection} onChange={(e) => setNewSection(e.target.value)} />{" "}
            <button onClick={addSection}>Add section</button>
          </div>
<div className="order">
  <b>Add a dish</b><br />
  <input placeholder="Dish name" value={dish.name} onChange={(e) => setDish({ ...dish, name: e.target.value })} />{" "}
  <select value={dish.type} onChange={(e) => setDish({ ...dish, type: e.target.value })}>
    {sections.map((s) => <option key={s}>{s}</option>)}
  </select>{" "}
  {["Desserts", "Drinks"].includes(dish.type) ? null : (
    <select value={dish.category} onChange={(e) => setDish({ ...dish, category: e.target.value })}>
      <option>veg</option>
      <option>non-veg</option>
    </select>
  )}{" "}
  <input type="number" placeholder="Price" value={dish.price} onChange={(e) => setDish({ ...dish, price: e.target.value })} style={{ width: 80 }} />{" "}
  <button onClick={addDish}>Add dish</button>
</div>
{allMenu.map((m) => (
  <div key={m.id} className="order">
    {editing && editing.id === m.id ? (
          <div>
            <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} style={{ width: 180 }} />{" "}
            <input type="number" value={editing.price} onChange={(e) => setEditing({ ...editing, price: e.target.value })} style={{ width: 80 }} />{" "}
            <button onClick={saveEdit}>Save</button>
            <button onClick={() => setEditing(null)}>Cancel</button>
          </div>
        ) : (
          <div>
            {dot(m.category)} <b>{m.name}</b> ({m.type}) · Rs {m.price}{m.hidden ? " · SOLD OUT (hidden)" : ""}
          </div>
        )}
    <div className="act" style={{ marginTop: 8 }}>
      <button onClick={() => editDish(m)}>Edit</button>
      <button onClick={() => menuCall("/menu/" + m.id, "PATCH", { hidden: !m.hidden })}>{m.hidden ? "Show again" : "Sold out"}</button>
      <button onClick={() => removeDish(m)}>Remove</button>
    </div>
  </div>
))}
        </div>
      )}
    </div>
  );
}