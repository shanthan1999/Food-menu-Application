import Loading from "./Loading.jsx";

const dot = (c) => (c === "veg" ? "🟢" : "🔴");
const fmt = (t) => (t ? new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

export default function WaiterScreen({ menu, sections, cart, table, filter, onFilter, onQty, onTable, onPlace, ready, tables, onStatus, onSendBill, onCancelBill, offline, loaded }) {
  const cartItems = menu.filter((m) => cart[m.id] > 0);
  const cartTotal = cartItems.reduce((s, m) => s + m.price * cart[m.id], 0);
  if (!loaded) return <Loading />;
  return (
    <div>
      {ready.length > 0 && (
        <div>
          <h2>Ready to serve</h2>
          <div className="grid">
            {ready.map((o) => (
              <div className="card" key={o.id}>
                <b>Table {o.table}</b> · Order {o.orderNo}
                <div style={{ color: "#777" }}>{fmt(o.createdAt)}</div>
                {o.items.map((i, k) => <div key={k}>{i.qty} x {i.name}</div>)}
                <button className="place" onClick={() => onStatus(o.id, "served")} disabled={offline}>Mark served</button>
              </div>
            ))}
          </div>
        </div>
      )}
      {tables.length > 0 && (
        <div>
          <h2>Your tables</h2>
          <div className="grid">
            {tables.map((t) => (
              <div className="card" key={t.table}>
                <b>Table {t.table}</b> · Rs {t.total}
                <div style={{ color: "#777" }}>{t.orders === 1 ? "1 order" : t.orders + " orders"} · {t.served} served</div>
                {t.billWaiting ? (
                  <div>
                    <p style={{ color: "#2e7d32" }}>Bill sent to the accountant at {fmt(t.billRequestedAt)}</p>
                    <button onClick={() => onCancelBill(t.table)} disabled={offline}>Take the bill back</button>
                  </div>
                ) : (
                  <button className="place" onClick={() => onSendBill(t.table)} disabled={offline}>Send bill to accountant</button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="layout">
        <div className="menu">
          <div className="filters">
            {["all", "veg", "non-veg"].map((f) => (
              <button key={f} className={filter === f ? "on" : ""} onClick={() => onFilter(f)}>{f}</button>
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
                        <button onClick={() => onQty(m.id, -1)}>-</button> {cart[m.id] || 0}{" "}
                        <button onClick={() => onQty(m.id, 1)}>+</button>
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
          Table no: <input type="number" value={table} onChange={(e) => onTable(e.target.value)} style={{ width: 60 }} />
          {cartItems.length === 0 && <p>No items yet</p>}
          {cartItems.map((m) => (
            <div key={m.id}>{cart[m.id]} x {m.name} = Rs {cart[m.id] * m.price}</div>
          ))}
          <p className="big">Total: Rs {cartTotal}</p>
          <button className="place" onClick={onPlace} disabled={offline}>Place order</button>
          {offline && <p style={{ color: "#b5371c" }}>Waiting for the server before this order can be sent. Your cart is kept.</p>}
        </div>
      </div>
    </div>
  );
}
