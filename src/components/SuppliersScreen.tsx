import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { Product, Purchase, SaleItemInput, Supplier, Unit } from "../types";
import {
  UNITS,
  UNIT_LABEL,
  formatDate,
  formatMoney,
  formatQty,
  pricePerUnit,
} from "../lib/units";

interface Line {
  key: number;
  productId: number;
  productName: string;
  unit: Unit;
  qty: number;
  pricePerUnit: number;
}

export default function SuppliersScreen() {
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [recentPurchases, setRecentPurchases] = useState<Purchase[]>([]);
  const [selected, setSelected] = useState<Supplier | null>(null);
  const [supplierPayments, setSupplierPayments] = useState<
    { id: number; amount: number; createdAt: string }[]
  >([]);
  const [supplierId, setSupplierId] = useState<string>("");
  const [paymentType, setPaymentType] = useState<"cash" | "credit">("cash");
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  const [selProduct, setSelProduct] = useState<string>("");
  const [selUnit, setSelUnit] = useState<Unit>("sack");
  const [selQty, setSelQty] = useState<string>("");
  const [selPrice, setSelPrice] = useState<string>("");

  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [payAmount, setPayAmount] = useState("");

  async function refresh() {
    try {
      const [p, s, pu] = await Promise.all([
        api.listProducts(),
        api.listSuppliers(),
        api.listPurchases(10),
      ]);
      setProducts(p);
      setSuppliers(s);
      setRecentPurchases(pu);
      if (selected) {
        const fresh = s.find((x) => x.id === selected.id);
        if (fresh) setSelected(fresh);
      }
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر تحميل البيانات");
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedProduct = products.find((p) => p.id === Number(selProduct));

  function onProductChange(id: string) {
    setSelProduct(id);
    const p = products.find((x) => x.id === Number(id));
    if (p) {
      // سعر الشراء الافتراضي من سعر شراء الكيلو
      setSelPrice(String(p.buyPriceKg * (selUnit === "ton" ? 1000 : selUnit === "sack" ? 50 : 1)));
    }
  }

  function onUnitChange(unit: Unit) {
    setSelUnit(unit);
    if (selectedProduct) {
      setSelPrice(String(pricePerUnit(selectedProduct.buyPriceKg, unit)));
    }
  }

  function addLine() {
    setError("");
    const qty = Number(selQty);
    const price = Number(selPrice);
    if (!selectedProduct) {
      setError("اختر الصنف الأول");
      return;
    }
    if (!qty || qty <= 0) {
      setError("اكتب كمية صحيحة أكبر من صفر");
      return;
    }
    if (Number.isNaN(price) || price < 0) {
      setError("اكتب سعرًا صحيحًا");
      return;
    }
    setLines((prev) => [
      ...prev,
      {
        key: Date.now(),
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        unit: selUnit,
        qty,
        pricePerUnit: price,
      },
    ]);
    setSelProduct("");
    setSelQty("");
    setSelPrice("");
  }

  const total = lines.reduce((s, l) => s + l.qty * l.pricePerUnit, 0);

  async function submitPurchase() {
    setError("");
    setSuccess("");
    if (lines.length === 0) {
      setError("ضيف صنف واحد على الأقل للفاتورة");
      return;
    }
    if (paymentType === "credit" && !supplierId) {
      setError("الشراء الآجل يحتاج اختيار مورد");
      return;
    }
    setBusy(true);
    try {
      const items: SaleItemInput[] = lines.map((l) => ({
        productId: l.productId,
        unit: l.unit,
        qty: l.qty,
        pricePerUnit: l.pricePerUnit,
      }));
      const pur = await api.createPurchase(
        supplierId ? Number(supplierId) : null,
        paymentType,
        items,
      );
      setSuccess(
        `تم حفظ فاتورة الشراء رقم ${pur.id} — الإجمالي ${formatMoney(pur.total)} (${paymentType === "cash" ? "كاش" : "آجل"}) — وزاد المخزون`,
      );
      setLines([]);
      setSupplierId("");
      setPaymentType("cash");
      await refresh();
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر حفظ فاتورة الشراء");
    } finally {
      setBusy(false);
    }
  }

  async function selectSupplier(s: Supplier) {
    setSelected(s);
    setPayAmount("");
    setError("");
    setSuccess("");
    try {
      setSupplierPayments(await api.listSupplierPayments(s.id));
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر تحميل السدادات");
    }
  }

  async function addNewSupplier() {
    setError("");
    setSuccess("");
    if (!newName.trim()) {
      setError("اكتب اسم المورد");
      return;
    }
    try {
      await api.addSupplier(newName.trim(), newPhone.trim());
      setNewName("");
      setNewPhone("");
      setSuccess("تمت إضافة المورد");
      await refresh();
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذرت إضافة المورد");
    }
  }

  async function submitSupplierPayment() {
    if (!selected) return;
    setError("");
    setSuccess("");
    const amount = Number(payAmount);
    if (!amount || amount <= 0) {
      setError("اكتب مبلغًا صحيحًا أكبر من صفر");
      return;
    }
    try {
      const updated = await api.recordSupplierPayment(selected.id, amount);
      setSelected(updated);
      setPayAmount("");
      setSuccess(`تم تسجيل سداد ${formatMoney(amount)} — الدين المتبقي ${formatMoney(updated.debt)}`);
      setSupplierPayments(await api.listSupplierPayments(selected.id));
      await refresh();
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر تسجيل السداد");
    }
  }

  const totalDebt = suppliers.reduce((s, x) => s + x.debt, 0);

  return (
    <div>
      <div className="card">
        <h2>🚚 فاتورة شراء جديدة</h2>
        <p className="muted">
          فاتورة الشراء تزوّد المخزون تلقائيًا. الكاش يخرج من الخزينة، والآجل
          يزيد دين المورد.
        </p>
        <div className="form-row">
          <div>
            <label>المورد</label>
            <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">— بدون مورد (شراء نقدي) —</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.debt > 0 ? ` (عليه ${formatMoney(s.debt)})` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>طريقة الدفع</label>
            <div className="toggle">
              <button
                className={paymentType === "cash" ? "active-cash" : ""}
                onClick={() => setPaymentType("cash")}
              >
                💵 كاش
              </button>
              <button
                className={paymentType === "credit" ? "active-credit" : ""}
                onClick={() => setPaymentType("credit")}
              >
                📒 آجل
              </button>
            </div>
          </div>
        </div>

        <h3>إضافة صنف للفاتورة</h3>
        <div className="form-row">
          <div style={{ flex: 2 }}>
            <label>الصنف</label>
            <select value={selProduct} onChange={(e) => onProductChange(e.target.value)}>
              <option value="">— اختر الصنف —</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (المتوفر: {p.stockKg.toLocaleString("en-US")} كجم)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>الوحدة</label>
            <select value={selUnit} onChange={(e) => onUnitChange(e.target.value as Unit)}>
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {UNIT_LABEL[u]}
                  {u === "sack" ? " (50 كجم)" : u === "ton" ? " (1000 كجم)" : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>الكمية</label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={selQty}
              onChange={(e) => setSelQty(e.target.value)}
              placeholder="مثال: 20"
            />
          </div>
          <div>
            <label>سعر الشراء للوحدة (جنيه)</label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={selPrice}
              onChange={(e) => setSelPrice(e.target.value)}
            />
          </div>
          <div style={{ flex: 0 }}>
            <button onClick={addLine} className="secondary">
              ➕ ضيف
            </button>
          </div>
        </div>

        {lines.length > 0 && (
          <div>
            {lines.map((l) => (
              <div key={l.key} className="line-item">
                <span>{l.productName}</span>
                <span>
                  {formatQty(l.qty, l.unit)} × {formatMoney(l.pricePerUnit)}
                </span>
                <span>= {formatMoney(l.qty * l.pricePerUnit)}</span>
                <button
                  className="small danger"
                  onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}
                >
                  ✕ حذف
                </button>
              </div>
            ))}
            <p>
              الإجمالي: <span className="big-total">{formatMoney(total)}</span>
            </p>
          </div>
        )}

        {error && <div className="error">{error}</div>}
        {success && <div className="success">{success}</div>}

        <button onClick={submitPurchase} disabled={busy || lines.length === 0}>
          {busy ? "جاري الحفظ..." : "✅ حفظ فاتورة الشراء"}
        </button>
      </div>

      <div className="card">
        <h2>🏭 الموردون والديون</h2>
        <p>
          إجمالي الديون للموردين:{" "}
          <span className="big-total">{formatMoney(totalDebt)}</span>
        </p>
        {suppliers.length === 0 ? (
          <p className="muted">لا يوجد موردون بعد.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>المورد</th>
                <th>التليفون</th>
                <th>الدين</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {suppliers.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td>{s.phone || "—"}</td>
                  <td>
                    {s.debt > 0 ? (
                      <span style={{ color: "#b91c1c", fontWeight: "bold" }}>
                        {formatMoney(s.debt)}
                      </span>
                    ) : (
                      <span className="ok-stock">لا يوجد دين</span>
                    )}
                  </td>
                  <td>
                    <button className="small secondary" onClick={() => selectSupplier(s)}>
                      التفاصيل والسداد
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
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
                <button onClick={submitSupplierPayment}>💰 تسجيل السداد</button>
              </div>
            </div>
          )}
          <h3>سجل السدادات للمورد</h3>
          {supplierPayments.length === 0 ? (
            <p className="muted">لا توجد سدادات مسجلة لهذا المورد.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>التاريخ</th>
                  <th>المبلغ</th>
                </tr>
              </thead>
              <tbody>
                {supplierPayments.map((p) => (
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
        <h2>➕ إضافة مورد جديد</h2>
        <div className="form-row">
          <div style={{ flex: 2 }}>
            <label>اسم المورد</label>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="مثال: شركة النيل للأعلاف"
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
            <button onClick={addNewSupplier}>إضافة المورد</button>
          </div>
        </div>
      </div>

      <div className="card">
        <h2>آخر فواتير الشراء</h2>
        {recentPurchases.length === 0 ? (
          <p className="muted">لا توجد فواتير شراء بعد.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>رقم</th>
                <th>التاريخ</th>
                <th>المورد</th>
                <th>الأصناف</th>
                <th>الدفع</th>
                <th>الإجمالي</th>
              </tr>
            </thead>
            <tbody>
              {recentPurchases.map((p) => (
                <tr key={p.id}>
                  <td>{p.id}</td>
                  <td>{formatDate(p.createdAt)}</td>
                  <td>{p.supplierName ?? "—"}</td>
                  <td>
                    {p.items
                      .map((it) => `${it.productName} ${formatQty(it.qty, it.unit)}`)
                      .join("، ")}
                  </td>
                  <td>{p.paymentType === "cash" ? "كاش" : "آجل"}</td>
                  <td>{formatMoney(p.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
