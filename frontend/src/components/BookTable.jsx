import { useState, useEffect } from "react";
import { API, json } from "../api.js";
import { safeJson } from "../net.js";

const RESTAURANT_PHONE = import.meta.env.VITE_RESTAURANT_PHONE || "9000000000";

export default function BookTable({ onBack }) {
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
  const [slotsLoading, setSlotsLoading] = useState(true);
  const findBooking = async () => {
    setFindMsg("");
    setFound(null);
    const { ok, data, error } = await safeJson(API + "/reservations/lookup", {
      method: "POST",
      headers: json,
      body: JSON.stringify({ phone: findPhone }),
    });
    if (!ok) { setFindMsg(error); return; }
    setFound(data);
  };
  const cancelBooking = async () => {
    const { ok, error } = await safeJson(API + "/reservations/" + found.id + "/cancel", {
      method: "POST",
      headers: json,
      body: JSON.stringify({ phone: findPhone }),
    });
    if (!ok) { setFindMsg(error); return; }
    setFound(null);
    setFindMsg("Your booking is cancelled. Thank you for telling us.");
  };
  const loadSlots = async () => {
    const { ok, data } = await safeJson(API + "/reservations/slots?guests=" + guests);
    setInfo(ok ? data : null);
    setSlotsLoading(false);
  };
  useEffect(() => {
    setTime("");
    loadSlots();
  }, [guests]);
  const book = async () => {
    setError("");
    if (!name.trim()) { setError("Please enter your name"); return; }
    if (!time) { setError("Please pick a time"); return; }
    const { ok, data, error } = await safeJson(API + "/reservations", {
      method: "POST",
      headers: json,
      body: JSON.stringify({ name, phone, guests: Number(guests), time }),
    });
    if (!ok) { setError(error); loadSlots(); return; }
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
      {slotsLoading && <p style={{ color: "#777" }}>Loading...</p>}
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
          <input placeholder="Phone (10 digits)" value={phone} onChange={(e) => setPhone(e.target.value)} style={field} /><button onClick={book} style={{ padding: "8px 24px" }}>Book table</button>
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