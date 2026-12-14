import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type {
  CashReport,
  DebtsReport,
  InventoryReport,
  MonthlyRow,
  SalesReport,
} from "../types";
import { formatDate, formatKg, formatMoney } from "../lib/units";

type ReportKind = "sales" | "inventory" | "debts" | "cash" | "monthly";

const REPORTS: { id: ReportKind; label: string }[] = [
  { id: "sales", label: "📈 المبيعات والربح" },
  { id: "inventory", label: "📦 المخزون وقيمته" },
  { id: "debts", label: "📒 الديون (عملاء وموردين)" },
  { id: "cash", label: "💰 النقدية" },
  { id: "monthly", label: "📅 ملخص شهري" },
];

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}
function monthStartStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

export default function ReportsScreen() {
  const [kind, setKind] = useState<ReportKind>("sales");
  const [from, setFrom] = useState(monthStartStr());
  const [to, setTo] = useState(todayStr());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [sales, setSales] = useState<SalesReport | null>(null);
  const [inventory, setInventory] = useState<InventoryReport | null>(null);
  const [debts, setDebts] = useState<DebtsReport | null>(null);
  const [cash, setCash] = useState<CashReport | null>(null);
  const [monthly, setMonthly] = useState<MonthlyRow[]>([]);

  async function load() {
    setError("");
    setBusy(true);
    try {
      if (kind === "sales") setSales(await api.reportSales(from, to));
      else if (kind === "inventory") setInventory(await api.reportInventory());
      else if (kind === "debts") setDebts(await api.reportDebts());
      else if (kind === "cash") setCash(await api.reportCash(from, to));
      else setMonthly(await api.reportMonthly());
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر تحميل التقرير");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const needsDates = kind === "sales" || kind === "cash";

  return (
    <div>
      <div className="card">
        <h2>📊 التقارير</h2>
        <div className="tabs" style={{ margin: "0 0 12px" }}>
          {REPORTS.map((r) => (
            <button
              key={r.id}
              className={`tab ${kind === r.id ? "active" : ""}`}
              onClick={() => setKind(r.id)}
            >
              {r.label}
            </button>
          ))}
        </div>
        {needsDates && (
          <div className="form-row">
            <div>
              <label>من تاريخ</label>
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <label>إلى تاريخ</label>
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div style={{ flex: 0 }}>
              <button onClick={load} disabled={busy}>
                عرض التقرير
              </button>
            </div>
          </div>
        )}
        {error && <div className="error">{error}</div>}
      </div>

      {kind === "sales" && sales && (
        <div className="card">
          <h2>
            تقرير المبيعات — من {from} إلى {to}
          </h2>
          <table>
            <tbody>
              <tr>
                <td>عدد الفواتير</td>
                <td>
                  <strong>{sales.count}</strong>
                </td>
              </tr>
              <tr>
                <td>إجمالي المبيعات</td>
                <td>
                  <strong>{formatMoney(sales.total)}</strong>
                </td>
              </tr>
              <tr>
                <td>منها كاش</td>
                <td>{formatMoney(sales.cashTotal)}</td>
              </tr>
              <tr>
                <td>منها آجل</td>
                <td>{formatMoney(sales.creditTotal)}</td>
              </tr>
              <tr>
                <td>الربح الإجمالي (المبيعات − تكلفة البضاعة بسعر الشراء)</td>
                <td>
                  <strong style={{ color: "#2e7d32" }}>
                    {formatMoney(sales.profit)}
                  </strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {kind === "inventory" && inventory && (
        <div className="card">
          <h2>تقرير المخزون وقيمته</h2>
          <p>
            قيمة المخزون بسعر الشراء:{" "}
            <strong>{formatMoney(inventory.totalBuyValue)}</strong> — وبسعر البيع:{" "}
            <strong>{formatMoney(inventory.totalSellValue)}</strong>
            {inventory.lowCount > 0 && (
              <span style={{ color: "#b91c1c" }}>
                {" "}
                — ⚠️ {inventory.lowCount} أصناف تحت الحد الأدنى
              </span>
            )}
          </p>
          <table>
            <thead>
              <tr>
                <th>الصنف</th>
                <th>الرصيد</th>
                <th>قيمة الشراء</th>
                <th>قيمة البيع</th>
                <th>الحالة</th>
              </tr>
            </thead>
            <tbody>
              {inventory.items.map((it) => (
                <tr key={it.productId}>
                  <td>{it.name}</td>
                  <td>{formatKg(it.stockKg)}</td>
                  <td>{formatMoney(it.valueBuy)}</td>
                  <td>{formatMoney(it.valueSell)}</td>
                  <td>
                    {it.low ? (
                      <span className="low-stock">⚠️ ناقص</span>
                    ) : (
                      <span className="ok-stock">✓ تمام</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {kind === "debts" && debts && (
        <div className="card">
          <h2>تقرير الديون</h2>
          <h3>
            ديون العملاء (لك):{" "}
            <span style={{ color: "#2e7d32" }}>{formatMoney(debts.totalCustomerDebt)}</span>
          </h3>
          {debts.customers.length === 0 ? (
            <p className="muted">لا توجد ديون على العملاء.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>العميل</th>
                  <th>التليفون</th>
                  <th>الدين</th>
                </tr>
              </thead>
              <tbody>
                {debts.customers.map((c) => (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td>{c.phone || "—"}</td>
                    <td>{formatMoney(c.debt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <h3 style={{ marginTop: 20 }}>
            ديون الموردين (عليك):{" "}
            <span style={{ color: "#b91c1c" }}>{formatMoney(debts.totalSupplierDebt)}</span>
          </h3>
          {debts.suppliers.length === 0 ? (
            <p className="muted">لا توجد ديون للموردين.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>المورد</th>
                  <th>التليفون</th>
                  <th>الدين</th>
                </tr>
              </thead>
              <tbody>
                {debts.suppliers.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{s.phone || "—"}</td>
                    <td>{formatMoney(s.debt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {kind === "cash" && cash && (
        <div className="card">
          <h2>
            تقرير النقدية — من {from} إلى {to}
          </h2>
          <p>
            إجمالي الدخول:{" "}
            <strong style={{ color: "#2e7d32" }}>{formatMoney(cash.totalIn)}</strong> —
            إجمالي الخروج:{" "}
            <strong style={{ color: "#b91c1c" }}>{formatMoney(cash.totalOut)}</strong> —
            الصافي: <strong>{formatMoney(cash.totalIn - cash.totalOut)}</strong>
          </p>
          {cash.movements.length === 0 ? (
            <p className="muted">لا توجد حركات نقدية في هذه الفترة.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>التاريخ</th>
                  <th>الحساب</th>
                  <th>البيان</th>
                  <th>دخول</th>
                  <th>خروج</th>
                </tr>
              </thead>
              <tbody>
                {cash.movements.map((m) => (
                  <tr key={m.id}>
                    <td>{formatDate(m.createdAt)}</td>
                    <td>{m.accountName}</td>
                    <td>
                      {m.category}
                      {m.note ? ` — ${m.note}` : ""}
                    </td>
                    <td>{m.kind === "in" ? formatMoney(m.amount) : "—"}</td>
                    <td>{m.kind === "out" ? formatMoney(m.amount) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {kind === "monthly" && (
        <div className="card">
          <h2>ملخص شهري (آخر 6 شهور)</h2>
          {monthly.length === 0 ? (
            <p className="muted">لا توجد بيانات بعد.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>الشهر</th>
                  <th>المبيعات</th>
                  <th>المشتريات</th>
                  <th>دخول نقدي</th>
                  <th>خروج نقدي</th>
                </tr>
              </thead>
              <tbody>
                {monthly.map((row) => (
                  <tr key={row.month}>
                    <td>{row.month}</td>
                    <td>{formatMoney(row.sales)}</td>
                    <td>{formatMoney(row.purchases)}</td>
                    <td>{formatMoney(row.cashIn)}</td>
                    <td>{formatMoney(row.cashOut)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
