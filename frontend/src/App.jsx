import { useState, useEffect } from "react";

import WaiterScreen from "./components/WaiterScreen.jsx";
import KitchenScreen from "./components/KitchenScreen.jsx";
import BillScreen from "./components/BillScreen.jsx";
import OwnerOrders from "./components/OwnerOrders.jsx";
import OwnerSales from "./components/OwnerSales.jsx";
import OwnerReservations from "./components/OwnerReservations.jsx";
import OwnerTables from "./components/OwnerTables.jsx";
import ManageMenu from "./components/ManageMenu.jsx";
import BookTable from "./components/BookTable.jsx";
import TrackOrder from "./components/TrackOrder.jsx";
import { API, json } from "./api.js";
import { apiFetch, safeJson, onConnectionChange } from "./net.js";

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
  .order.served { border-color: #1565c0; }
  .badge { float: right; padding: 2px 10px; border-radius: 10px; background: #eee; text-transform: capitalize; }
  .act button { margin-right: 8px; padding: 6px 12px; border: none; border-radius: 6px; cursor: pointer; background: #333; color: white; }
  .big { font-size: 22px; font-weight: bold; }
  .offline { background: #fdecea; border: 1px solid #e53935; color: #8a1c12; padding: 10px 14px; border-radius: 10px; margin-top: 12px; }
`;

export default function App() {
  const [role, setRole] = useState(null);
  const [token, setToken] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [menu, setMenu] = useState([]);
  const [allMenu, setAllMenu] = useState([]);
  const [sections, setSections] = useState(defaultSections);
  const [orders, setOrders] = useState([]);
  const [ready, setReady] = useState([]);
  const [serviceTables, setServiceTables] = useState([]);
  const [billRequests, setBillRequests] = useState([]);
  const [bills, setBills] = useState({});
  const [filter, setFilter] = useState("all");
  const [table, setTable] = useState(1);
  const [carts, setCarts] = useState({});
  const cart = carts[table] || {};
  const [salesDate, setSalesDate] = useState(todayIST());
  const [sales, setSales] = useState(null);
  const [booking, setBooking] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [offline, setOffline] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const login = async () => {
    const { ok, data, error } = await safeJson(API + "/login", { method: "POST", headers: json, body: JSON.stringify({ username, password }) });
    if (!ok) { setLoginError(error); return; }
    setToken(data.token);
    setRole(data.role);
    setLoginError("");
  };const logout = () => {
    setToken("");
    setRole(null);
    setOrders([]);
    setReady([]);
    setServiceTables([]);
    setBillRequests([]);
    setBills({});
    setSales(null);
    setLoaded(false);
  };

  const authHeaders = { ...json, Authorization: "Bearer " + token };
  const load = async () => {
    if (!token) return;
    try {
      const get = async (path) => (await apiFetch(API + path, { headers: authHeaders })).json();
      if (role === "waiter") setMenu(await get("/menu"));
      if (role === "waiter") setReady(await get("/orders/ready"));
      if (role === "waiter") setServiceTables(await get("/service/tables"));
      if (role === "accountant") setBillRequests(await get("/bill-requests"));
      if (role === "waiter" || role === "owner") setSections(await get("/sections"));
      if (role === "chef" || role === "owner") setOrders(await get("/orders"));
      if (role === "owner") setBills(await get("/bills"));
      if (role === "owner") setAllMenu(await get("/menu/all"));
      if (role === "owner") setSales(await get("/sales/daily?date=" + salesDate));
      setLoaded(true);
    } catch {
      // The banner already says the server is unreachable, and the last good data stays on screen.
    }
  };

  useEffect(() => {
    onConnectionChange((connected) => setOffline(!connected));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [role, token, salesDate]);

  const change = (id, d) => setCarts({ ...carts, [table]: { ...cart, [id]: Math.max(0, (cart[id] || 0) + d) } });

  const placeOrder = async () => {
    const cartItems = menu.filter((m) => cart[m.id] > 0);
    const items = cartItems.map((m) => ({ id: m.id, qty: cart[m.id] }));
    if (items.length === 0) return;
    if (!Number.isInteger(Number(table)) || Number(table) < 1) { alert("Enter a valid table number (1 or more)"); return; }
    const { ok, error } = await safeJson(API + "/orders", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ table: Number(table), items }),
    });
    if (!ok) { alert(error === "Dish not available" ? "A dish in this order is no longer available. Remove it and try again." : error); return; }
    setCarts({ ...carts, [table]: {} });
    load();
  };

  const setStatus = async (id, status) => {
    const { ok, error } = await safeJson(API + "/orders/" + id, { method: "PATCH", headers: authHeaders, body: JSON.stringify({ status }) });
    if (!ok) alert(error);
    load();
  };

  // The guests have finished: hand the table's bill to the accountant
  const sendBill = async (t) => {
    const { ok, error } = await safeJson(API + "/bill-requests", { method: "POST", headers: authHeaders, body: JSON.stringify({ table: Number(t) }) });
    if (!ok) alert(error);
    load();
  };

  const cancelBill = async (t) => {
    const { ok, error } = await safeJson(API + "/bill-requests/" + t, { method: "DELETE", headers: authHeaders });
    if (!ok) alert(error);
    load();
  };

  if (!role && booking) return <BookTable onBack={() => setBooking(false)} />;
  if (!role && tracking) return <TrackOrder onBack={() => setTracking(false)} />;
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
        <div style={{ marginTop: 8 }}><button onClick={() => setTracking(true)}>Track your order</button></div>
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

      {offline && <div className="offline">Cannot reach the server. Showing the last data it sent, and retrying every few seconds.</div>}

      {role === "waiter" && (
        <WaiterScreen
          menu={menu}
          sections={sections}
          cart={cart}
          ready={ready}
          tables={serviceTables}
          onStatus={setStatus}
          onSendBill={sendBill}
          onCancelBill={cancelBill}
          table={table}
          filter={filter}
          onFilter={setFilter}
          onQty={change}
          onTable={setTable}
          onPlace={placeOrder}
          offline={offline}
          loaded={loaded}
        />
      )}

      {role === "chef" && <KitchenScreen orders={orders} onStatus={setStatus} loaded={loaded} />}

      {role === "accountant" && <BillScreen token={token} waiting={billRequests} onReload={load} offline={offline} />}{role === "owner" && (
        <div>
          <OwnerOrders orders={orders} loaded={loaded} />
          <OwnerSales token={token} bills={bills} sales={sales} salesDate={salesDate} onDateChange={setSalesDate} loaded={loaded} />
          <h2>Table reservations</h2>
          <OwnerReservations token={token} />
          <h2>Dining tables</h2>
          <OwnerTables token={token} />
          <ManageMenu token={token} sections={sections} allMenu={allMenu} onReload={load} loaded={loaded} />
        </div>
      )}
    </div>
  );
}