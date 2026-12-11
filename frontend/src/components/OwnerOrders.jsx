const fmt = (t) => (t ? new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

export default function OwnerOrders({ orders }) {
  return (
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
    </div>
  );
}