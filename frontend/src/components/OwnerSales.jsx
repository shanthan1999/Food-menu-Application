import { useState } from "react";
import { API } from "../api.js";
import { apiFetch } from "../net.js";
import Loading from "./Loading.jsx";

const todayIST = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const fmt = (t) => (t ? new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

export default function OwnerSales({ token, bills, sales, salesDate, onDateChange, loaded }) {
  const [csvError, setCsvError] = useState("");
  const [csvBusy, setCsvBusy] = useState(false);
  const grandTotal = Object.values(bills).reduce((a, b) => a + b, 0);
  if (!loaded) return <Loading />;
  // The CSV needs the login header, so it is fetched and then handed to the browser as a file
  const downloadCsv = async () => {
    setCsvBusy(true);
    try {
      const res = await apiFetch(API + "/sales/daily.csv?date=" + salesDate, { headers: { Authorization: "Bearer " + token } });
      if (!res.ok) { setCsvError("Could not prepare the CSV. Please try again."); return; }
      const text = await res.text();
      const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "sales-" + salesDate + ".csv";
      link.click();
      URL.revokeObjectURL(url);
      setCsvError("");
    } catch {
      setCsvError("Cannot reach the server. Please check it is running and try again.");
    } finally {
      setCsvBusy(false);
    }
  };
  return (
    <div>
      <h2>Sales per table</h2>
      <div className="grid">
        {Object.entries(bills).map(([t, amount]) => (
          <div className="card" key={t}><b>Table {t}</b><div className="big">Rs {amount}</div></div>
        ))}
      </div>
      <h2>All-time sales: Rs {grandTotal} (all orders, paid and open)</h2>
      <h2>Sales per dish</h2>
      <div className="order">
        Date: <input type="date" value={salesDate} onChange={(e) => onDateChange(e.target.value)} />{" "}
        <button onClick={() => onDateChange(todayIST())}>Today</button>{" "}
        <button disabled={csvBusy} onClick={downloadCsv}>{csvBusy ? "Preparing..." : "Download CSV"}</button>
        {csvError && <p style={{ color: "red" }}>{csvError}</p>}
        {sales && sales.dishes && (
          <div style={{ marginTop: 8 }}>
            {sales.dishes.length === 0 && <p>No sales on this date</p>}
            {sales.dishes.length > 0 && (
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ textAlign: "left" }}><th>Dish</th><th>Qty sold</th><th>Amount (Rs)</th></tr>
                </thead>
                <tbody>
                  {sales.dishes.map((d) => (
                    <tr key={d.name}><td>{d.name}</td><td>{d.qty}</td><td>{d.amount}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="big">Day total: Rs {sales.total} · {sales.orders} orders</p>
            {sales.undated && sales.undated.n > 0 && <p>Undated older orders: Rs {sales.undated.t} · {sales.undated.n} orders (saved before dates were added)</p>}
            <h3>Bills of the day</h3>
            {sales.tables && sales.tables.map((t) => (
              <div key={t.table} style={{ marginTop: 8 }}>
                <b>Table {t.table}</b> · Rs {t.total} · {t.paid ? "PAID" : "OPEN"}
                {t.orders.map((o) => (
                  <div key={o.id}>{fmt(o.createdAt)}: Rs {o.total}{o.paid ? (o.paidAt ? " (paid " + fmt(o.paidAt) + ")" : " (paid)") : ""}</div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}