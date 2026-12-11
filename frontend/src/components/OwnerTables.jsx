import { useState, useEffect } from "react";
import { API, json } from "../api.js";

export default function OwnerTables({ token }) {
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