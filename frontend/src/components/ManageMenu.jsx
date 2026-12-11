import { useState } from "react";
import { API, json } from "../api.js";
import { safeJson } from "../net.js";
import Loading from "./Loading.jsx";

const dot = (c) => (c === "veg" ? "🟢" : "🔴");

export default function ManageMenu({ token, sections, allMenu, onReload, loaded }) {
  const [newSection, setNewSection] = useState("");
  const [dish, setDish] = useState({ name: "", type: "Starters", category: "veg", price: "" });
  const [editing, setEditing] = useState(null);
  const authHeaders = { ...json, Authorization: "Bearer " + token };
  const menuCall = async (path, method, body) => {
    const { ok, error } = await safeJson(API + path, { method, headers: authHeaders, body: body ? JSON.stringify(body) : undefined });
    if (!ok) { alert(error); return; }
    onReload();
  };
  const addSection = async () => {
    if (!newSection.trim()) { alert("Enter a section name"); return; }
    const { ok, error } = await safeJson(API + "/sections", { method: "POST", headers: authHeaders, body: JSON.stringify({ name: newSection.trim() }) });
    if (!ok) { alert(error); return; }
    setNewSection("");
    onReload();
  };
  const addDish = async () => {
    if (!dish.name.trim() || !(Number(dish.price) > 0)) { alert("Enter a dish name and a price above 0"); return; }
    await menuCall("/menu", "POST", ["Desserts", "Drinks"].includes(dish.type) ? { ...dish, category: "veg" } : dish);
    setDish({ ...dish, name: "", price: "" });
  };
  const editDish = (m) => {
    setEditing({ id: m.id, name: m.name, price: String(m.price) });
  };
  const saveEdit = async () => {
    if (!editing) return;
    if (!editing.name.trim() || !(Number(editing.price) > 0)) { alert("Enter a dish name and a price above 0"); return; }
    await menuCall("/menu/" + editing.id, "PATCH", { name: editing.name.trim(), price: Number(editing.price) });
    setEditing(null);
  };
  const removeDish = (m) => {
    if (confirm("Remove " + m.name + " for good? (Use Sold out to hide it for today.)")) menuCall("/menu/" + m.id, "DELETE");
  };
  if (!loaded) return <Loading />;
  return (
    <div>
      <h2>Manage menu</h2>
      <div className="order">
        <b>Add a section</b><br />
        <input placeholder="New section name" value={newSection} onChange={(e) => setNewSection(e.target.value)} />{" "}
        <button onClick={addSection}>Add section</button>
      </div>
      <div className="order">
        <b>Add a dish</b><br />
        <input placeholder="Dish name" value={dish.name} onChange={(e) => setDish({ ...dish, name: e.target.value })} />{" "}
        <select value={dish.type} onChange={(e) => setDish({ ...dish, type: e.target.value })}>
          {sections.map((s) => <option key={s}>{s}</option>)}
        </select>{" "}
        {["Desserts", "Drinks"].includes(dish.type) ? null : (
          <select value={dish.category} onChange={(e) => setDish({ ...dish, category: e.target.value })}>
            <option>veg</option>
            <option>non-veg</option>
          </select>
        )}{" "}
        <input type="number" placeholder="Price" value={dish.price} onChange={(e) => setDish({ ...dish, price: e.target.value })} style={{ width: 80 }} />{" "}
        <button onClick={addDish}>Add dish</button>
      </div>
      {allMenu.length === 0 && <p style={{ color: "#777" }}>No dishes yet. Add the first one above.</p>}
      {allMenu.map((m) => (
        <div key={m.id} className="order">
          {editing && editing.id === m.id ? (
            <div>
              <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} style={{ width: 180 }} />{" "}
              <input type="number" value={editing.price} onChange={(e) => setEditing({ ...editing, price: e.target.value })} style={{ width: 80 }} />{" "}
              <button onClick={saveEdit}>Save</button>
              <button onClick={() => setEditing(null)}>Cancel</button>
            </div>
          ) : (
            <div>
              {dot(m.category)} <b>{m.name}</b> ({m.type}) · Rs {m.price}{m.hidden ? " · SOLD OUT (hidden)" : ""}
            </div>
          )}
          <div className="act" style={{ marginTop: 8 }}>
            <button onClick={() => editDish(m)}>Edit</button><button onClick={() => menuCall("/menu/" + m.id, "PATCH", { hidden: !m.hidden })}>{m.hidden ? "Show again" : "Sold out"}</button>
            <button onClick={() => removeDish(m)}>Remove</button>
          </div>
        </div>
      ))}
    </div>
  );
}