import { useEffect, useState } from "react";
import { api } from "./lib/api";
import AccountsScreen from "./components/AccountsScreen";
import HRScreen from "./components/HRScreen";
import ReportsScreen from "./components/ReportsScreen";
import SuppliersScreen from "./components/SuppliersScreen";
import SetupScreen from "./components/SetupScreen";
import SalesScreen from "./components/SalesScreen";
import InventoryScreen from "./components/InventoryScreen";
import CustomersScreen from "./components/CustomersScreen";
import SettingsScreen from "./components/SettingsScreen";

type Tab =
  | "sale"
  | "inventory"
  | "customers"
  | "suppliers"
  | "accounts"
  | "reports"
  | "hr"
  | "settings";

const TABS: { id: Tab; label: string }[] = [
  { id: "sale", label: "🧾 فاتورة بيع" },
  { id: "inventory", label: "📦 المخزون" },
  { id: "customers", label: "👨‍🌾 العملاء والديون" },
  { id: "suppliers", label: "🚚 الموردين والمشتريات" },
  { id: "accounts", label: "🏦 الحسابات والخزينة" },
  { id: "reports", label: "📊 التقارير" },
  { id: "hr", label: "👷 شؤون العاملين" },
  { id: "settings", label: "⚙️ الإعدادات" },
];

export default function App() {
  const [loading, setLoading] = useState(true);
  const [setupDone, setSetupDone] = useState(false);
  const [shopName, setShopName] = useState("");
  const [tab, setTab] = useState<Tab>("sale");
  const [demoNotice, setDemoNotice] = useState(true);

  async function load() {
    try {
      const [done, name] = await Promise.all([
        api.isSetupDone(),
        api.getShopName(),
      ]);
      setSetupDone(done);
      setShopName(name);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return (
      <div className="app">
        <p>جاري التحميل...</p>
      </div>
    );
  }

  if (!setupDone) {
    return <SetupScreen onDone={load} />;
  }

  return (
    <div className="app">
      <header>
        <h1>
          🌾 برنامج تاجر العلف —{" "}
          <span className="shop-name">{shopName || "المحل"}</span>
        </h1>
      </header>

      {demoNotice && (
        <div className="demo-banner">
          ⚠️ البيانات المعروضة الآن بيانات تجريبية للتجربة (أصناف وعملاء وديون
          مثال). لحذفها والبدء ببيانات المحل الحقيقية، اذهب إلى الإعدادات ←
          "حذف البيانات التجريبية".
        </div>
      )}

      <nav className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab ${tab === t.id ? "active" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === "sale" && <SalesScreen />}
      {tab === "inventory" && <InventoryScreen />}
      {tab === "customers" && <CustomersScreen />}
      {tab === "suppliers" && <SuppliersScreen />}
      {tab === "accounts" && <AccountsScreen />}
      {tab === "reports" && <ReportsScreen />}
      {tab === "hr" && <HRScreen />}
      {tab === "settings" && (
        <SettingsScreen
          shopName={shopName}
          onShopNameChange={setShopName}
          onDemoCleared={() => setDemoNotice(false)}
        />
      )}

      <footer>يعمل بدون إنترنت — كل البيانات محفوظة على جهاز المحل فقط</footer>
    </div>
  );
}
