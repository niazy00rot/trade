import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { Product } from "../types";
import { formatKg, formatMoney } from "../lib/units";

export default function InventoryScreen() {
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // نموذج إضافة صنف
  const [newName, setNewName] = useState("");
  const [newBuy, setNewBuy] = useState("");
  const [newSell, setNewSell] = useState("");
  const [newStock, setNewStock] = useState("");
  const [newMin, setNewMin] = useState("");

  // تعديل صنف
  const [editing, setEditing] = useState<Product | null>(null);
  const [editName, setEditName] = useState("");
  const [editBuy, setEditBuy] = useState("");
  const [editSell, setEditSell] = useState("");
  const [editMin, setEditMin] = useState("");

  // استلام بضاعة
  const [receiving, setReceiving] = useState<Product | null>(null);
  const [receiveKg, setReceiveKg] = useState("");

  async function refresh() {
    try {
      setProducts(await api.listProducts());
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر تحميل المخزون");
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  function clearMsg() {
    setError("");
    setSuccess("");
  }

  async function addNew() {
    clearMsg();
    if (!newName.trim()) {
      setError("اكتب اسم الصنف");
      return;
    }
    try {
      await api.addProduct({
        name: newName.trim(),
        buyPriceKg: Number(newBuy) || 0,
        sellPriceKg: Number(newSell) || 0,
        stockKg: Number(newStock) || 0,
        minStockKg: Number(newMin) || 0,
      });
      setNewName("");
      setNewBuy("");
      setNewSell("");
      setNewStock("");
      setNewMin("");
      setSuccess("تمت إضافة الصنف");
      await refresh();
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذرت إضافة الصنف");
    }
  }

  function startEdit(p: Product) {
    setEditing(p);
    setEditName(p.name);
    setEditBuy(String(p.buyPriceKg));
    setEditSell(String(p.sellPriceKg));
    setEditMin(String(p.minStockKg));
    setReceiving(null);
  }

  async function saveEdit() {
    if (!editing) return;
    clearMsg();
    try {
      await api.updateProduct({
        id: editing.id,
        name: editName.trim(),
        buyPriceKg: Number(editBuy) || 0,
        sellPriceKg: Number(editSell) || 0,
        minStockKg: Number(editMin) || 0,
      });
      setEditing(null);
      setSuccess("تم حفظ التعديل");
      await refresh();
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر حفظ التعديل");
    }
  }

  async function remove(p: Product) {
    clearMsg();
    if (!window.confirm(`هل أنت متأكد من حذف صنف "${p.name}"؟`)) return;
    try {
      await api.deleteProduct(p.id);
      setSuccess("تم حذف الصنف");
      await refresh();
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر حذف الصنف");
    }
  }

  async function receive() {
    if (!receiving) return;
    clearMsg();
    const kg = Number(receiveKg);
    if (!kg || kg <= 0) {
      setError("اكتب كمية صحيحة بالكيلوجرام");
      return;
    }
    try {
      await api.addStock(receiving.id, kg);
      setReceiving(null);
      setReceiveKg("");
      setSuccess(`تمت إضافة ${formatKg(kg)} إلى مخزون ${receiving.name}`);
      await refresh();
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذرت إضافة الكمية");
    }
  }

  const lowCount = products.filter((p) => p.stockKg < p.minStockKg).length;

  return (
    <div>
      <div className="card">
        <h2>📦 المخزون</h2>
        {lowCount > 0 && (
          <div className="error">
            ⚠️ تنبيه: {lowCount} {lowCount === 1 ? "صنف" : "أصناف"} تحت الحد الأدنى
            للمخزون — راجع الجدول بالأسفل.
          </div>
        )}
        {products.length === 0 ? (
          <p className="muted">لا توجد أصناف بعد — ضيف أول صنف من النموذج بالأسفل.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>الصنف</th>
                <th>الرصيد</th>
                <th>الحد الأدنى</th>
                <th>سعر الشراء / كجم</th>
                <th>سعر البيع / كجم</th>
                <th>الحالة</th>
                <th>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const low = p.stockKg < p.minStockKg;
                return (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>{formatKg(p.stockKg)}</td>
                    <td>{formatKg(p.minStockKg)}</td>
                    <td>{formatMoney(p.buyPriceKg)}</td>
                    <td>{formatMoney(p.sellPriceKg)}</td>
                    <td>
                      {low ? (
                        <span className="low-stock">⚠️ ناقص — اطلب بضاعة</span>
                      ) : (
                        <span className="ok-stock">✓ تمام</span>
                      )}
                    </td>
                    <td>
                      <button
                        className="small secondary"
                        onClick={() => {
                          setReceiving(p);
                          setEditing(null);
                          setReceiveKg("");
                        }}
                      >
                        📥 استلام
                      </button>{" "}
                      <button className="small secondary" onClick={() => startEdit(p)}>
                        ✏️ تعديل
                      </button>{" "}
                      <button className="small danger" onClick={() => remove(p)}>
                        🗑️ حذف
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {receiving && (
          <div className="card" style={{ marginTop: 16, background: "#f0fdf4" }}>
            <h3>📥 استلام بضاعة — {receiving.name}</h3>
            <div className="form-row">
              <div>
                <label>الكمية المستلمة (كيلوجرام)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={receiveKg}
                  onChange={(e) => setReceiveKg(e.target.value)}
                  placeholder="مثال: 500"
                />
              </div>
              <div style={{ flex: 0 }}>
                <button onClick={receive}>حفظ</button>{" "}
                <button className="secondary" onClick={() => setReceiving(null)}>
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        )}

        {editing && (
          <div className="card" style={{ marginTop: 16, background: "#eff6ff" }}>
            <h3>✏️ تعديل صنف — {editing.name}</h3>
            <div className="form-row">
              <div>
                <label>اسم الصنف</label>
                <input value={editName} onChange={(e) => setEditName(e.target.value)} />
              </div>
              <div>
                <label>سعر الشراء / كجم</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={editBuy}
                  onChange={(e) => setEditBuy(e.target.value)}
                />
              </div>
              <div>
                <label>سعر البيع / كجم</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={editSell}
                  onChange={(e) => setEditSell(e.target.value)}
                />
              </div>
              <div>
                <label>الحد الأدنى (كجم)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={editMin}
                  onChange={(e) => setEditMin(e.target.value)}
                />
              </div>
              <div style={{ flex: 0 }}>
                <button onClick={saveEdit}>حفظ</button>{" "}
                <button className="secondary" onClick={() => setEditing(null)}>
                  إلغاء
                </button>
              </div>
            </div>
            <p className="muted">
              الرصيد لا يُعدَّل من هنا — استخدم زر "استلام" لإضافة بضاعة، والبيع
              ينقّص الرصيد تلقائيًا.
            </p>
          </div>
        )}

        {error && <div className="error">{error}</div>}
        {success && <div className="success">{success}</div>}
      </div>

      <div className="card">
        <h2>➕ إضافة صنف جديد</h2>
        <div className="form-row">
          <div style={{ flex: 2 }}>
            <label>اسم الصنف</label>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="مثال: ذرة صفراء"
            />
          </div>
          <div>
            <label>سعر الشراء / كجم</label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={newBuy}
              onChange={(e) => setNewBuy(e.target.value)}
              placeholder="15.5"
            />
          </div>
          <div>
            <label>سعر البيع / كجم</label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={newSell}
              onChange={(e) => setNewSell(e.target.value)}
              placeholder="17"
            />
          </div>
          <div>
            <label>الرصيد الحالي (كجم)</label>
            <input
              type="number"
              min="0"
              step="1"
              value={newStock}
              onChange={(e) => setNewStock(e.target.value)}
              placeholder="0"
            />
          </div>
          <div>
            <label>الحد الأدنى (كجم)</label>
            <input
              type="number"
              min="0"
              step="1"
              value={newMin}
              onChange={(e) => setNewMin(e.target.value)}
              placeholder="100"
            />
          </div>
          <div style={{ flex: 0 }}>
            <button onClick={addNew}>إضافة الصنف</button>
          </div>
        </div>
      </div>
    </div>
  );
}
