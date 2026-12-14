import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { Customer, Payment } from "../types";
import { formatDate, formatMoney } from "../lib/units";

export default function CustomersScreen() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [payAmount, setPayAmount] = useState("");

  async function refresh() {
    try {
      const list = await api.listCustomers();
      setCustomers(list);
      if (selected) {
        const fresh = list.find((c) => c.id === selected.id);
        if (fresh) setSelected(fresh);
      }
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر تحميل العملاء");
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function selectCustomer(c: Customer) {
    setSelected(c);
    setPayAmount("");
    setError("");
    setSuccess("");
    try {
      setPayments(await api.listPayments(c.id));
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر تحميل السدادات");
    }
  }

  async function addNew() {
    setError("");
    setSuccess("");
    if (!newName.trim()) {
      setError("اكتب اسم العميل");
      return;
    }
    try {
      await api.addCustomer(newName.trim(), newPhone.trim());
      setNewName("");
      setNewPhone("");
      setSuccess("تمت إضافة العميل");
      await refresh();
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذرت إضافة العميل");
    }
  }

  async function submitPayment() {
    if (!selected) return;
    setError("");
    setSuccess("");
    const amount = Number(payAmount);
    if (!amount || amount <= 0) {
      setError("اكتب مبلغًا صحيحًا أكبر من صفر");
      return;
    }
    try {
      const updated = await api.recordPayment(selected.id, amount);
      setSelected(updated);
      setPayAmount("");
      setSuccess(`تم تسجيل سداد ${formatMoney(amount)} — الدين المتبقي ${formatMoney(updated.debt)}`);
      setPayments(await api.listPayments(selected.id));
      await refresh();
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر تسجيل السداد");
    }
  }

  const totalDebt = customers.reduce((s, c) => s + c.debt, 0);

  return (
    <div>
      <div className="card">
        <h2>👨‍🌾 العملاء والديون</h2>
        <p>
          إجمالي الديون المستحقة:{" "}
          <span className="big-total">{formatMoney(totalDebt)}</span>
        </p>
        {customers.length === 0 ? (
          <p className="muted">لا يوجد عملاء بعد — ضيف أول عميل من النموذج بالأسفل.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>العميل</th>
                <th>التليفون</th>
                <th>الدين</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr
                  key={c.id}
                  style={
                    selected?.id === c.id
                      ? { background: "#f0fdf4", fontWeight: "bold" }
                      : undefined
                  }
                >
                  <td>{c.name}</td>
                  <td>{c.phone || "—"}</td>
                  <td>
                    {c.debt > 0 ? (
                      <span style={{ color: "#b91c1c", fontWeight: "bold" }}>
                        {formatMoney(c.debt)}
                      </span>
                    ) : (
                      <span className="ok-stock">لا يوجد دين</span>
                    )}
                  </td>
                  <td>
                    <button className="small secondary" onClick={() => selectCustomer(c)}>
                      التفاصيل والسداد
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {error && <div className="error">{error}</div>}
        {success && <div className="success">{success}</div>}
      </div>

      {selected && (
        <div className="card">
          <h2>
            {selected.name} — الدين الحالي: {formatMoney(selected.debt)}
          </h2>
          {selected.debt > 0 && (
            <div className="form-row">
              <div>
                <label>مبلغ السداد (جنيه)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder={`حتى ${selected.debt} جنيه`}
                />
              </div>
              <div style={{ flex: 0 }}>
                <button onClick={submitPayment}>💰 تسجيل السداد</button>
              </div>
            </div>
          )}
          <h3>سجل السدادات</h3>
          {payments.length === 0 ? (
            <p className="muted">لا توجد سدادات مسجلة لهذا العميل.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>التاريخ</th>
                  <th>المبلغ</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td>{formatDate(p.createdAt)}</td>
                    <td>{formatMoney(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <div className="card">
        <h2>➕ إضافة عميل جديد</h2>
        <div className="form-row">
          <div style={{ flex: 2 }}>
            <label>اسم العميل</label>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="مثال: الحاج محمد عبد الله"
            />
          </div>
          <div>
            <label>التليفون (اختياري)</label>
            <input
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="01xxxxxxxxx"
            />
          </div>
          <div style={{ flex: 0 }}>
            <button onClick={addNew}>إضافة العميل</button>
          </div>
        </div>
      </div>
    </div>
  );
}
