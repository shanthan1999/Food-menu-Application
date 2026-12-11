import { useState } from "react";
import { API, json } from "../api.js";
import { safeJson } from "../net.js";

const fmt = (t) => (t ? new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

export default function BillScreen({ token, offline }) {
  const [billTable, setBillTable] = useState("");
  const [tableBill, setTableBill] = useState(null);
  const [busy, setBusy] = useState(false);
  const authHeaders = { ...json, Authorization: "Bearer " + token };
  const printBill = () => {
    if (!tableBill) return;
    const rows = tableBill.orders.map((o) => o.items.map((i) =>
      "<tr><td>" + i.qty + " x " + i.name + "</td><td style=\"text-align:right\">Rs " + (i.price * i.qty) + "</td></tr>"
    ).join("")).join("");
    const html = "<html><head><title>Bill table " + tableBill.table + "</title>" +
      "<style>body{font-family:system-ui,sans-serif;padding:24px;max-width:360px;margin:0 auto}" +
      "h2{margin:0 0 4px}td{padding:2px 0}hr{border:none;border-top:1px dashed #999;margin:8px 0}</style></head><body>" +
      "<h2>Spice Garden</h2>" +
      "<div>Table " + tableBill.table + "</div>" +
      "<div>" + new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + "</div><hr />" +
      "<table style=\"width:100%\">" + rows + "</table><hr />" +
      "<div style=\"display:flex;justify-content:space-between\"><b>Total</b><b>Rs " + tableBill.total + "</b></div>" +
      "<p style=\"text-align:center;margin-top:16px\">Thank you. Please visit again.</p>" +
      "<script>window.print()</script></body></html>";
    const w = window.open("", "_blank", "width=420,height=640");
    if (!w) { alert("Please allow pop-ups for this site to print the bill"); return; }
    w.document.write(html);
    w.document.close();
  };
  return (
    <div>
      <h2>Table bill</h2>
      <input
        type="number"
        placeholder="Table number"
        value={billTable}
        onChange={(e) => setBillTable(e.target.value)}
      />
      <button
        disabled={offline || busy}
        onClick={async () => {
          setBusy(true);
          const { ok, data, error } = await safeJson(API + "/bills/" + billTable, { headers: authHeaders });
          setBusy(false);
          if (ok) setTableBill(data);
          else alert(error);
        }}
      >
        {busy ? "Loading..." : "Get bill"}
      </button>
      {tableBill && (
        <div className="order">
          <b>Table {tableBill.table}</b>{tableBill.orders[0] && " · first order " + fmt(tableBill.orders[0].createdAt)}
          {tableBill.orders.map((o) => (
            <div key={o.id}>
              Order {o.orderNo} ({fmt(o.createdAt)}): Rs {o.total}
            </div>
          ))}
          <b>Total: Rs {tableBill.total}</b>
          <div style={{ marginTop: 8 }}>
            <button onClick={printBill}>Print bill</button>
          </div>
          {tableBill.orders.length > 0 && (
            <div>
              <button
                disabled={offline}
                onClick={async () => {
                  const { ok, error } = await safeJson(API + "/bills/" + tableBill.table + "/pay", { method: "POST", headers: authHeaders });
                  if (!ok) { alert(error); return; }
                  setTableBill(null);
                }}
              >
                Mark bill paid
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}