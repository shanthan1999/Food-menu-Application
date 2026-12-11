import { useState, useEffect } from "react";
import { API, json } from "../api.js";
import { safeJson } from "../net.js";
import Loading from "./Loading.jsx";

const todayIST = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

export default function OwnerReservations({ token }) {
  const [rows, setRows] = useState([]);
  const [date, setDate] = useState(todayIST());
  const [loading, setLoading] = useState(true);
  const headers = { ...json, Authorization: "Bearer " + token };
  const load = async () => {
    const { ok, data } = await safeJson(API + "/reservations?date=" + date, { headers });
    if (ok) setRows(data);
    setLoading(false);
  };
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [token, date]);
  const act = async (id, action) => {
    const { ok, error } = await safeJson(API + "/reservations/" + id, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ action }),
    });
    if (!ok) alert(error);
    load();
  };
  const colour = { booked: "#fb8c00", overdue: "#e53935", arrived: "#2e7d32", cancelled: "#999999" };
  if (loading) return <Loading />;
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