import Loading from "./Loading.jsx";

const fmt = (t) => (t ? new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

export default function KitchenScreen({ orders, onStatus, loaded }) {
  // Once an order is ready the kitchen is done with it: it moves to the waiter's Ready to serve list
  const pending = orders.filter((o) => o.status === "placed" || o.status === "cooking");
  if (!loaded) return <Loading />;
  return (
    <div>
      <h2>Kitchen orders</h2>
      {pending.length === 0 && <p>No pending orders</p>}
      {pending.map((o) => (
        <div key={o.id} className={"order " + o.status}>
          <span className="badge">{o.status}</span>
          <b>Table {o.table}</b> · Order {o.orderNo} · {fmt(o.createdAt)}
          {o.items.map((i, k) => <div key={k}>{i.qty} x {i.name}</div>)}
          <div className="act" style={{ marginTop: 8 }}>
            <button onClick={() => onStatus(o.id, "cooking")}>Start cooking</button>
            <button onClick={() => onStatus(o.id, "ready")}>Mark ready</button>
          </div>
        </div>
      ))}
    </div>
  );
}