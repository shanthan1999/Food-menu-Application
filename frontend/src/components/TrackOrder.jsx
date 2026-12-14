import { useState, useEffect } from "react";
import { API } from "../api.js";
import { safeJson } from "../net.js";

const fmt = (t) => (t ? new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
const labels = { placed: "Placed", cooking: "Cooking", ready: "Ready to serve", served: "Served" };
const colours = { placed: "#e53935", cooking: "#fb8c00", ready: "#2e7d32", served: "#1565c0" };

export default function TrackOrder({ onBack }) {
  const [table, setTable] = useState("");
  const [orderNo, setOrderNo] = useState("");
  const [asked, setAsked] = useState(null);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const ask = async (pair) => {
    const url = API + "/orders/status?table=" + encodeURIComponent(pair.table) + "&order=" + encodeURIComponent(pair.orderNo);
    const { ok, data, error } = await safeJson(url);
    return ok ? { ok: true, data } : { ok: false, error };
  };

  const track = async () => {
    setError("");
    if (!table.trim() || !orderNo.trim()) { setError("Please enter your order number and your table number."); return; }
    const pair = { table: table.trim(), orderNo: orderNo.trim() };
    setBusy(true);
    const r = await ask(pair);
    setBusy(false);
    if (!r.ok) { setOrder(null); setAsked(null); setError(r.error); return; }
    setOrder(r.data);
    setAsked(pair);
  };

  useEffect(() => {
    if (!asked || !order || order.status === "served") return;
    const t = setInterval(async () => {
      const r = await ask(asked);
      if (r.ok) setOrder(r.data);
    }, 20000);
    return () => clearInterval(t);
  }, [asked, order]);

  const box = { maxWidth: 360, margin: "40px auto", padding: 12, fontFamily: "system-ui, sans-serif" };
  const field = { display: "block", width: "100%", margin: "8px 0", padding: 8, boxSizing: "border-box" };
  const card = {
    background: "white",
    borderRadius: 10,
    padding: 12,
    marginTop: 16,
    boxShadow: "0 2px 6px #0001",
    borderLeft: "6px solid " + (order ? colours[order.status] || "#999999" : "#999999"),
  };

  return (
    <div style={box}>
      <h1>Track your order</h1>
      <p>Enter the order number and the table number we gave you.</p>
      <input placeholder="Order number" value={orderNo} onChange={(e) => setOrderNo(e.target.value)} style={field} />
      <input placeholder="Table number" value={table} onChange={(e) => setTable(e.target.value)} style={field} />
      <button onClick={track} disabled={busy} style={{ padding: "8px 24px" }}>{busy ? "Loading..." : "Track order"}</button>
      {error && <p style={{ color: "red" }}>{error}</p>}
      {order && (
        <div style={card}>
          <b>Table {order.table} · Order {order.orderNo}</b>
          <p style={{ fontSize: 22, fontWeight: "bold", color: colours[order.status] || "#222", margin: "8px 0" }}>{labels[order.status] || order.status}</p>
          {order.status === "served" ? (
            <p>Served. Enjoy your meal.</p>
          ) : order.status === "ready" ? (
            <p>Your food is ready. The waiter is bringing it to your table.</p>
          ) : (
            <p>This page updates by itself every 20 seconds, so you can leave it open.</p>
          )}
          <p>Placed at {fmt(order.placedAt)}</p>
          {order.items.map((i, k) => <div key={k}>{i.qty} x {i.name}</div>)}
        </div>
      )}
      <p><button onClick={onBack}>Back</button></p>
    </div>
  );
}
