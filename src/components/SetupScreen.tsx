import { useState } from "react";
import { api } from "../lib/api";

export default function SetupScreen({ onDone }: { onDone: () => void }) {
  const [shopName, setShopName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function start() {
    setError("");
    setBusy(true);
    try {
      await api.completeSetup(shopName);
      onDone();
    } catch (e) {
      setError(typeof e === "string" ? e : "حدث خطأ، حاول مرة أخرى");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="setup">
      <div className="card">
        <h1>🌾 أهلاً بك في برنامج تاجر العلف</h1>
        <p className="muted">
          برنامج مبيعات ومخازن خفيف يعمل بدون إنترنت — كل البيانات على جهاز
          المحل فقط.
        </p>
        <div style={{ textAlign: "right", marginTop: 20 }}>
          <label>اسم المحل</label>
          <input
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            placeholder="مثال: محل الحاج محمد للأعلاف"
            onKeyDown={(e) => {
              if (e.key === "Enter") start();
            }}
          />
        </div>
        {error && <div className="error">{error}</div>}
        <button
          onClick={start}
          disabled={busy}
          style={{ width: "100%", marginTop: 20, padding: 16 }}
        >
          {busy ? "جاري الحفظ..." : "ابدأ البرنامج"}
        </button>
        <p className="muted" style={{ marginTop: 16, fontSize: 16 }}>
          سيتم تحميل بيانات تجريبية (أصناف وعملاء مثال) لتجربة البرنامج، ويمكنك
          حذفها من الإعدادات في أي وقت.
        </p>
      </div>
    </div>
  );
}
