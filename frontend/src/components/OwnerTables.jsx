import { useState, useEffect } from "react";
import { API, json } from "../api.js";
import { safeJson } from "../net.js";
import Loading from "./Loading.jsx";

export default function OwnerTables({ token }) {
  const [tables, setTables] = useState([]);
  const [number, setNumber] = useState("");
  const [seats, setSeats] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const headers = { ...json, Authorization: "Bearer " + token };
  const load = async () => {
    const { ok, data } = await safeJson(API + "/tables", { headers });
    if (ok) setTables(data);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, [token]);
  const add = async () => {
    const { ok, error } = await safeJson(API + "/tables", {
      method: "POST",
      headers,
      body: JSON.stringify({ number: Number(number), seats: Number(seats) }),
    });
    if (!ok) { setError(error); return; }
    setError("");
    setNumber("");
    setSeats("");
    load();
  };
  const remove = async (t) => {
    if (!confirm("Remove table " + t.number + "?")) return;
    const { ok, error } = await safeJson(API + "/tables/" + t.id, { method: "DELETE", headers });
    if (!ok) alert(error);
    load();
  };
  if (loading) return <Loading />;
  return (
    <div>
      <div className="order">
        <b>Add a table</b><br />
        <input type="number" placeholder="Table no" value={number} onChange={(e) => setNumber(e.target.value)} style={{ width: 80 }} />{" "}
        <input type="number" placeholder="Seats (2 to 20)" value={seats} onChange={(e) => setSeats(e.target.value)} style={{ width: 120 }} />{" "}
        <button onClick={add}>Add table</button>
        {error && <p style={{ color: "red" }}>{error}</p>}
      </div>
      {tables.length === 0 && <p style={{ color: "#777" }}>No dining tables yet. Add the first one above.</p>}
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