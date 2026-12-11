import Loading from "./Loading.jsx";

const dot = (c) => (c === "veg" ? "🟢" : "🔴");

export default function WaiterScreen({ menu, sections, cart, table, filter, onFilter, onQty, onTable, onPlace, offline, loaded }) {
  const cartItems = menu.filter((m) => cart[m.id] > 0);
  const cartTotal = cartItems.reduce((s, m) => s + m.price * cart[m.id], 0);
  if (!loaded) return <Loading />;
  return (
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
  );
}