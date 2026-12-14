import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { Customer, Product, Sale, SaleItemInput, Unit } from "../types";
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

export default function SalesScreen() {
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [customerId, setCustomerId] = useState<string>("");
  const [paymentType, setPaymentType] = useState<"cash" | "credit">("cash");
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  // سطر جديد
  const [selProduct, setSelProduct] = useState<string>("");
  const [selUnit, setSelUnit] = useState<Unit>("sack");
  const [selQty, setSelQty] = useState<string>("");
  const [selPrice, setSelPrice] = useState<string>("");

  async function refresh() {
    try {
      const [p, c, s] = await Promise.all([
        api.listProducts(),
        api.listCustomers(),
        api.listSales(10),
      ]);
      setProducts(p);
      setCustomers(c);
      setRecentSales(s);
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر تحميل البيانات");
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  const selectedProduct = products.find((p) => p.id === Number(selProduct));

  // عند اختيار صنف: سعر الوحدة الافتراضي من سعر البيع
  function onProductChange(id: string) {
    setSelProduct(id);
    const p = products.find((x) => x.id === Number(id));
    if (p) {
      setSelPrice(String(pricePerUnit(p.sellPriceKg, selUnit)));
    }
  }

  function onUnitChange(unit: Unit) {
    setSelUnit(unit);
    if (selectedProduct) {
      setSelPrice(String(pricePerUnit(selectedProduct.sellPriceKg, unit)));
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

  async function submitSale() {
    setError("");
    setSuccess("");
    if (lines.length === 0) {
      setError("ضيف صنف واحد على الأقل للفاتورة");
      return;
    }
    if (paymentType === "credit" && !customerId) {
      setError("البيع الآجل يحتاج اختيار عميل");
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
      const sale = await api.createSale(
        customerId ? Number(customerId) : null,
        paymentType,
        items,
      );
      setSuccess(
        `تم حفظ الفاتورة رقم ${sale.id} — الإجمالي ${formatMoney(sale.total)} (${paymentType === "cash" ? "كاش" : "آجل"})`,
      );
      setLines([]);
      setCustomerId("");
      setPaymentType("cash");
      await refresh();
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر حفظ الفاتورة");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="card">
        <h2>🧾 فاتورة بيع جديدة</h2>

        <div className="form-row">
          <div>
            <label>العميل</label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
            >
              <option value="">— بدون عميل (بيع نقدي) —</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.debt > 0 ? ` (عليه ${formatMoney(c.debt)})` : ""}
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
            <select
              value={selUnit}
              onChange={(e) => onUnitChange(e.target.value as Unit)}
            >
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
              placeholder="مثال: 10"
            />
          </div>
          <div>
            <label>سعر الوحدة (جنيه)</label>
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
                  onClick={() =>
                    setLines((prev) => prev.filter((x) => x.key !== l.key))
                  }
                >
                  ✕ حذف
                </button>
              </div>
            ))}
            <p>
              الإجمالي: <span className="big-total">{formatMoney(total)}</span>
              {paymentType === "credit" && customerId && (
                <span className="muted">
                  {" "}
                  — سيضاف هذا المبلغ لدين العميل
                </span>
              )}
            </p>
          </div>
        )}

        {error && <div className="error">{error}</div>}
        {success && <div className="success">{success}</div>}

        <button onClick={submitSale} disabled={busy || lines.length === 0}>
          {busy ? "جاري الحفظ..." : "✅ حفظ الفاتورة"}
        </button>
      </div>

      <div className="card">
        <h2>آخر الفواتير</h2>
        {recentSales.length === 0 ? (
          <p className="muted">لا توجد فواتير بعد.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>رقم</th>
                <th>التاريخ</th>
                <th>العميل</th>
                <th>الأصناف</th>
                <th>الدفع</th>
                <th>الإجمالي</th>
              </tr>
            </thead>
            <tbody>
              {recentSales.map((s) => (
                <tr key={s.id}>
                  <td>{s.id}</td>
                  <td>{formatDate(s.createdAt)}</td>
                  <td>{s.customerName ?? "—"}</td>
                  <td>
                    {s.items
                      .map((it) => `${it.productName} ${formatQty(it.qty, it.unit)}`)
                      .join("، ")}
                  </td>
                  <td>{s.paymentType === "cash" ? "كاش" : "آجل"}</td>
                  <td>{formatMoney(s.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
