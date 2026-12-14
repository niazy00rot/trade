import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { Account, CashMovement } from "../types";
import { formatDate, formatMoney } from "../lib/units";

const EXPENSE_CATEGORIES = ["إيجار", "كهرباء", "نقل", "أجور عمال", "صيانة", "أخرى"];
const REVENUE_CATEGORIES = ["بيع خردة", "خدمة توصيل", "إيراد آخر"];

export default function AccountsScreen() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [movements, setMovements] = useState<CashMovement[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [expAccount, setExpAccount] = useState<string>("");
  const [expCategory, setExpCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [expAmount, setExpAmount] = useState("");
  const [expNote, setExpNote] = useState("");

  const [revAccount, setRevAccount] = useState<string>("");
  const [revCategory, setRevCategory] = useState(REVENUE_CATEGORIES[0]);
  const [revAmount, setRevAmount] = useState("");
  const [revNote, setRevNote] = useState("");

  const [newAccName, setNewAccName] = useState("");
  const [newAccKind, setNewAccKind] = useState<"cash" | "bank">("bank");
  const [newAccBalance, setNewAccBalance] = useState("");

  async function refresh() {
    try {
      const [a, m] = await Promise.all([
        api.listAccounts(),
        api.listCashMovements(null, 30),
      ]);
      setAccounts(a);
      setMovements(m);
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر تحميل الحسابات");
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    if (accounts.length > 0) {
      const cash = accounts.find((a) => a.kind === "cash");
      if (!expAccount && cash) setExpAccount(String(cash.id));
      if (!revAccount && cash) setRevAccount(String(cash.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts]);

  async function submitExpense() {
    setError("");
    setSuccess("");
    const amount = Number(expAmount);
    if (!expAccount || !amount || amount <= 0) {
      setError("اختر الحساب واكتب مبلغًا صحيحًا");
      return;
    }
    try {
      await api.recordExpense(Number(expAccount), expCategory, amount, expNote.trim());
      setExpAmount("");
      setExpNote("");
      setSuccess(`تم تسجيل مصروف ${formatMoney(amount)} (${expCategory})`);
      await refresh();
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر تسجيل المصروف");
    }
  }

  async function submitRevenue() {
    setError("");
    setSuccess("");
    const amount = Number(revAmount);
    if (!revAccount || !amount || amount <= 0) {
      setError("اختر الحساب واكتب مبلغًا صحيحًا");
      return;
    }
    try {
      await api.recordRevenue(Number(revAccount), revCategory, amount, revNote.trim());
      setRevAmount("");
      setRevNote("");
      setSuccess(`تم تسجيل إيراد ${formatMoney(amount)} (${revCategory})`);
      await refresh();
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر تسجيل الإيراد");
    }
  }

  async function addAccount() {
    setError("");
    setSuccess("");
    if (!newAccName.trim()) {
      setError("اكتب اسم الحساب");
      return;
    }
    try {
      await api.addAccount(newAccName.trim(), newAccKind, Number(newAccBalance) || 0);
      setNewAccName("");
      setNewAccBalance("");
      setSuccess("تمت إضافة الحساب");
      await refresh();
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذرت إضافة الحساب");
    }
  }

  const totalBalance = accounts.reduce((s, a) => s + a.balance, 0);

  return (
    <div>
      <div className="card">
        <h2>🏦 الخزائن والبنوك</h2>
        <p>
          إجمالي الأرصدة: <span className="big-total">{formatMoney(totalBalance)}</span>
        </p>
        <table>
          <thead>
            <tr>
              <th>الحساب</th>
              <th>النوع</th>
              <th>الرصيد</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => (
              <tr key={a.id}>
                <td>{a.name}</td>
                <td>{a.kind === "cash" ? "خزينة (نقدية)" : "بنك"}</td>
                <td>
                  <strong>{formatMoney(a.balance)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted">
          المبيعات الكاش والتحصيلات تدخل الخزينة تلقائيًا، والمشتريات الكاش
          وسداد الموردين والمرتبات والسلف تخرج منها تلقائيًا — لا تحتاج تسجيلها
          يدويًا هنا.
        </p>
      </div>

      <div className="card">
        <h2>💸 تسجيل مصروف</h2>
        <div className="form-row">
          <div>
            <label>من حساب</label>
            <select value={expAccount} onChange={(e) => setExpAccount(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatMoney(a.balance)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>بند المصروف</label>
            <select value={expCategory} onChange={(e) => setExpCategory(e.target.value)}>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>المبلغ (جنيه)</label>
            <input
              type="number"
              min="0"
              step="1"
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder="مثال: 500"
            />
          </div>
          <div>
            <label>ملاحظة (اختياري)</label>
            <input
              value={expNote}
              onChange={(e) => setExpNote(e.target.value)}
              placeholder="مثال: إيجار شهر ديسمبر"
            />
          </div>
          <div style={{ flex: 0 }}>
            <button className="danger" onClick={submitExpense}>
              تسجيل المصروف
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <h2>💰 تسجيل إيراد</h2>
        <div className="form-row">
          <div>
            <label>إلى حساب</label>
            <select value={revAccount} onChange={(e) => setRevAccount(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatMoney(a.balance)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>بند الإيراد</label>
            <select value={revCategory} onChange={(e) => setRevCategory(e.target.value)}>
              {REVENUE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>المبلغ (جنيه)</label>
            <input
              type="number"
              min="0"
              step="1"
              value={revAmount}
              onChange={(e) => setRevAmount(e.target.value)}
              placeholder="مثال: 300"
            />
          </div>
          <div>
            <label>ملاحظة (اختياري)</label>
            <input
              value={revNote}
              onChange={(e) => setRevNote(e.target.value)}
            />
          </div>
          <div style={{ flex: 0 }}>
            <button onClick={submitRevenue}>تسجيل الإيراد</button>
          </div>
        </div>
        {error && <div className="error">{error}</div>}
        {success && <div className="success">{success}</div>}
      </div>

      <div className="card">
        <h2>➕ إضافة حساب جديد</h2>
        <div className="form-row">
          <div style={{ flex: 2 }}>
            <label>اسم الحساب</label>
            <input
              value={newAccName}
              onChange={(e) => setNewAccName(e.target.value)}
              placeholder="مثال: حساب بنك مصر"
            />
          </div>
          <div>
            <label>النوع</label>
            <select
              value={newAccKind}
              onChange={(e) => setNewAccKind(e.target.value as "cash" | "bank")}
            >
              <option value="bank">بنك</option>
              <option value="cash">خزينة (نقدية)</option>
            </select>
          </div>
          <div>
            <label>الرصيد الافتتاحي (جنيه)</label>
            <input
              type="number"
              min="0"
              step="1"
              value={newAccBalance}
              onChange={(e) => setNewAccBalance(e.target.value)}
              placeholder="0"
            />
          </div>
          <div style={{ flex: 0 }}>
            <button onClick={addAccount}>إضافة الحساب</button>
          </div>
        </div>
      </div>

      <div className="card">
        <h2>📋 آخر الحركات النقدية</h2>
        {movements.length === 0 ? (
          <p className="muted">لا توجد حركات نقدية بعد.</p>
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
              {movements.map((m) => (
                <tr key={m.id}>
                  <td>{formatDate(m.createdAt)}</td>
                  <td>{m.accountName}</td>
                  <td>
                    {m.category}
                    {m.note ? ` — ${m.note}` : ""}
                  </td>
                  <td style={{ color: "#2e7d32", fontWeight: "bold" }}>
                    {m.kind === "in" ? formatMoney(m.amount) : "—"}
                  </td>
                  <td style={{ color: "#b91c1c", fontWeight: "bold" }}>
                    {m.kind === "out" ? formatMoney(m.amount) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
