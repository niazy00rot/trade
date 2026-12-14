# برنامج تاجر العلف — Feed Trader

برنامج ديسكتوب عربي خفيف لإدارة مبيعات ومخازن تجار العلف، يعمل **بدون إنترنت** تمامًا —
كل البيانات محفوظة على جهاز المحل فقط.

> A lightweight Arabic desktop app for animal-feed traders: sales, inventory, and customer debts.
> Fully offline — all data stays on the shop's computer.

## المميزات — Features

- **فاتورة بيع (Sales invoice):** اختيار عميل، إضافة أصناف بالكيلو / الطن / الشيكارة
  (الشيكارة = 50 كجم) مع تحويل تلقائي، كاش أو آجل، وإجمالي مباشر.
  إتمام البيع ينقّص المخزون، والبيع الآجل يزيد دين العميل.
- **المخزون (Inventory):** قائمة الأصناف مع الرصيد وسعري الشراء والبيع،
  وتنبيه واضح عندما ينزل صنف تحت الحد الأدنى، مع إضافة صنف وتعديله واستلام بضاعة.
- **العملاء والديون (Customers & debts):** حساب كل مزارع ودينه الحالي،
  وتسجيل سداد ينقّص الدين مع سجل سدادات.
- **الموردون والمشتريات (Suppliers & purchases):** فاتورة شراء تزوّد المخزون
  تلقائيًا (كاش من الخزينة أو آجل يزيد دين المورد)، وسداد للموردين مع سجل سدادات.
- **الحسابات والخزينة (Accounts & treasury):** خزينة وبنوك مع أرصدة،
  وحركة نقدية تلقائية لكل عملية (مبيعات كاش، تحصيل، مشتريات، سدادات، مرتبات، سلف)،
  مع تسجيل مصروفات وإيرادات يدوية.
- **التقارير (Reports):** مبيعات وربح بفترة، مخزون وقيمته بسعري الشراء والبيع،
  ديون العملاء والموردين، حركة نقدية بفترة، وملخص شهري (آخر 6 شهور).
- **شؤون العاملين (HR):** موظفون مع مرتبات شهرية، تسجيل حضور وانصراف وإجازات،
  سلف (تخرج من الخزينة)، وصرف مرتبات (يخرج من الخزينة).
- **إعداد أول مرة (First-run setup):** اسم المحل عند أول تشغيل.
- **نسخ احتياطي (Backup):** زر واحد يصدّر ملف قاعدة البيانات إلى مكان يختاره المستخدم
  (فلاشة مثلاً).
- **بيانات تجريبية (Sample data):** أصناف وعملاء وموردون وحسابات وموظفون مثال عند أول تشغيل،
  مع لافتة واضحة في الواجهة، ويمكن حذفها كلها من الإعدادات.

ما زال غير مبني (مراحل قادمة): مخازن متعددة وتحويل بين المخازن، مرتجع بيع/شراء، طباعة
الفاتورة والباركود، تصدير Excel، رسائل SMS/بريد، صلاحيات مستخدمين، شيكات، قوائم أسعار
خاصة بعميل/مورد، أصول ثابتة وإهلاك، فتح الدرج، نسخ احتياطي دوري تلقائي.

## التقنية — Stack

- **Tauri v2** (خفيف على الأجهزة القديمة — أخف بكثير من Electron)
- **React + TypeScript + Vite** (الواجهة، عربي RTL، أزرار كبيرة وخط واضح)
- **Rust + SQLite (rusqlite)** — الباك إند؛ الواجهة لا تصل لقاعدة البيانات مباشرة،
  كل شيء يمر من أوامر Tauri في `src-tauri/src/main.rs`

## المتطلبات — Prerequisites

- **Node.js 18+** و npm
- **Rust** (stable) — ثبّته من https://rustup.rs
  - على Linux تحتاج مكتبات النظام لـ Tauri، مثلاً على Ubuntu/Debian:
    ```bash
    sudo apt install libgtk-3-dev libwebkit2gtk-4.1-dev \
      libayatana-appindicator3-dev librsvg2-dev libsoup-3.0-dev
    ```
  - على Windows: ثبّت [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/)
    (موجود افتراضيًا في Windows 10/11 الحديث) و
    [Visual Studio C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/).

## التشغيل للتطوير — Run in dev

```bash
npm install
npm run tauri dev
```

## بناء نسخة Windows — Build the Windows exe

على جهاز Windows:

```bash
npm install
npm run tauri build
```

يخرج المثبّت (`Feed Trader_0.2.0_x64-setup.exe`) وملف `.msi` في
`src-tauri/target/release/bundle/`. ملف `.exe` المحمول (NSIS) هو الأنسب للتوزيع
على المحلات — انسخه على فلاشة وشغّله على جهاز المحل.

> ملاحظة: هذا المشروع طُوّر وتم التحقق منه على Linux. بناء نسخة Windows يجب أن يتم
> على Windows (أو عبر CI) لأن Tauri يبني لمِنصة التشغيل نفسها.
>
> Note: this project was developed and verified on Linux. The Windows build must run
> on Windows (or CI), since Tauri builds for the host platform.

## أين ملف قاعدة البيانات؟ — Where is the database?

ملف SQLite واحد اسمه `feed_trader.db` في مجلد بيانات التطبيق:

- **Windows:** `%APPDATA%\com.feedtrader.app\feed_trader.db`
  (مثال: `C:\Users\<اسم المستخدم>\AppData\Roaming\com.feedtrader.app\feed_trader.db`)
- **Linux:** `~/.local/share/com.feedtrader.app/feed_trader.db`

ويمكن رؤية المسار الكامل داخل البرنامج من صفحة **الإعدادات**.

## هيكل المشروع — Project structure

```
feed-trader/
├── src/                          # واجهة React + TypeScript
│   ├── App.tsx                   # التبويبات + شاشة الإعداد الأولى
│   ├── lib/
│   │   ├── api.ts                # استدعاء أوامر Tauri
│   │   └── units.ts              # تحويل الوحدات وتنسيق الأرقام
│   └── components/
│       ├── SetupScreen.tsx       # إعداد أول مرة (اسم المحل)
│       ├── SalesScreen.tsx       # فاتورة بيع
│       ├── InventoryScreen.tsx   # المخزون
│       ├── CustomersScreen.tsx   # العملاء والديون
│       ├── SuppliersScreen.tsx   # الموردون + فاتورة شراء
│       ├── AccountsScreen.tsx    # الخزائن والبنوك والحركة النقدية
│       ├── ReportsScreen.tsx     # التقارير
│       ├── HRScreen.tsx          # شؤون العاملين
│       └── SettingsScreen.tsx    # الإعدادات + النسخ الاحتياطي
├── src-tauri/
│   ├── src/main.rs               # باك إند Rust: SQLite + كل أوامر Tauri
│   ├── tauri.conf.json           # إعدادات Tauri
│   └── capabilities/default.json # صلاحيات التطبيق
└── README.md
```

## أوامر Tauri (الباك إند) — Tauri commands

الإعداد: `get_shop_name` ، `is_setup_done` ، `complete_setup` ، `set_shop_name`
المنتجات: `list_products` ، `add_product` ، `update_product` ، `delete_product` ، `add_stock`
العملاء: `list_customers` ، `add_customer` ، `list_payments` ، `record_payment`
المبيعات: `create_sale` ، `list_sales`
الموردون: `list_suppliers` ، `add_supplier` ، `list_supplier_payments` ، `record_supplier_payment`
المشتريات: `create_purchase` ، `list_purchases`
الحسابات: `list_accounts` ، `add_account` ، `list_cash_movements` ، `record_expense` ، `record_revenue`
التقارير: `report_sales` ، `report_inventory` ، `report_debts` ، `report_cash` ، `report_monthly`
شؤون العاملين: `list_employees` ، `add_employee` ، `list_attendance` ، `record_attendance` ،
`list_advances` ، `record_advance` ، `list_salary_payments` ، `record_salary_payment`
أخرى: `get_db_path` ، `backup_database` ، `clear_demo_data`

## الترخيص — License

مشروع خاص — يُباع للتجار كنسخة مستقلة لكل محل (كل نسخة لها قاعدة بياناتها المحلية).
