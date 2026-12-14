import { useEffect, useState } from "react";
import { api } from "../lib/api";

export default function SettingsScreen({
  shopName,
  onShopNameChange,
  onDemoCleared,
}: {
  shopName: string;
  onShopNameChange: (name: string) => void;
  onDemoCleared: () => void;
}) {
  const [name, setName] = useState(shopName);
  const [dbPath, setDbPath] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.getDbPath().then(setDbPath).catch(() => undefined);
  }, []);

  async function saveName() {
    setError("");
    setSuccess("");
    try {
      await api.setShopName(name);
      onShopNameChange(name.trim());
      setSuccess("تم حفظ اسم المحل");
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر حفظ اسم المحل");
    }
  }

  async function backup() {
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      const dest = await api.backupDatabase();
      setSuccess(`تم حفظ النسخة الاحتياطية في: ${dest}`);
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذرت النسخة الاحتياطية");
    } finally {
      setBusy(false);
    }
  }

  async function clearDemo() {
    setError("");
    setSuccess("");
    if (
      !window.confirm(
        "سيتم حذف كل الأصناف والعملاء والفواتير والسدادات نهائيًا، والبدء من جديد ببيانات فارغة. هل أنت متأكد؟",
      )
    ) {
      return;
    }
    try {
      await api.clearDemoData();
      onDemoCleared();
      setSuccess("تم حذف كل البيانات — البرنامج الآن فارغ وجاهز لبيانات المحل الحقيقية");
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر حذف البيانات");
    }
  }

  return (
    <div>
      <div className="card">
        <h2>⚙️ الإعدادات</h2>
        <div className="form-row">
          <div style={{ flex: 2 }}>
            <label>اسم المحل</label>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div style={{ flex: 0 }}>
            <button onClick={saveName}>حفظ الاسم</button>
          </div>
        </div>
        {error && <div className="error">{error}</div>}
        {success && <div className="success">{success}</div>}
      </div>

      <div className="card">
        <h2>💾 النسخ الاحتياطي</h2>
        <p className="muted">
          كل بيانات البرنامج محفوظة في ملف واحد على جهاز المحل. اعمل نسخة
          احتياطية بانتظام (مثلاً كل أسبوع) واحتفظ بها على فلاشة، حتى لو تعطل
          الجهاز لا تضيع البيانات.
        </p>
        <p className="muted" style={{ fontSize: 16, wordBreak: "break-all" }}>
          مكان ملف قاعدة البيانات: {dbPath || "…"}
        </p>
        <button onClick={backup} disabled={busy}>
          {busy ? "جاري الحفظ..." : "💾 عمل نسخة احتياطية الآن"}
        </button>
      </div>

      <div className="card">
        <h2>🧹 البيانات التجريبية</h2>
        <p className="muted">
          البرنامج يبدأ ببيانات تجريبية (أصناف وعملاء وديون مثال) للتجربة. بعد
          أن تتأكد من عمل البرنامج، احذفها كلها وابدأ بإدخال بيانات المحل
          الحقيقية.
        </p>
        <button className="danger" onClick={clearDemo}>
          🗑️ حذف كل البيانات والبدء من جديد
        </button>
      </div>

      <div className="card">
        <h2>ℹ️ عن البرنامج</h2>
        <p className="muted">
          برنامج تاجر العلف — إصدار 0.2.0 (مبيعات، مخزون، موردون ومشتريات، عملاء وديون، حسابات وخزينة، تقارير، شؤون عاملين)
          <br />
          مخزون + فواتير بيع كاش وآجل + حسابات عملاء وديون + نسخ احتياطي.
          <br />
          يعمل بدون إنترنت تمامًا. الطباعة والتقارير والمشتريات في المراحل
          القادمة.
        </p>
      </div>
    </div>
  );
}
