// برنامج تاجر العلف — الباك إند (Tauri v2 + Rust + SQLite)
// كل البيانات محلية على جهاز المحل، والبرنامج يشتغل بدون إنترنت.
// الواجهة (React) لا تصل لقاعدة البيانات مباشرة؛ كل شيء يمر من أوامر Tauri هنا.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{Manager, State};
use tauri_plugin_dialog::DialogExt;

// ---------- وحدات البيع ----------
// المخزون يتخزن بالكيلوجرام دائمًا، والتحويل يتم عند الإدخال والعرض.
fn unit_factor(unit: &str) -> f64 {
    match unit {
        "ton" => 1000.0,
        "sack" => 50.0, // الشيكارة = 50 كجم
        _ => 1.0,       // kg
    }
}

// ---------- حالة قاعدة البيانات ----------
struct DbState {
    conn: Mutex<Connection>,
    path: PathBuf,
}

// ---------- الأنواع المرسلة للواجهة ----------
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Product {
    id: i64,
    name: String,
    buy_price_kg: f64,
    sell_price_kg: f64,
    stock_kg: f64,
    min_stock_kg: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Customer {
    id: i64,
    name: String,
    phone: String,
    debt: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Payment {
    id: i64,
    customer_id: i64,
    amount: f64,
    created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct SaleItem {
    id: i64,
    sale_id: i64,
    product_id: i64,
    product_name: String,
    unit: String,
    qty: f64,
    qty_kg: f64,
    price_per_unit: f64,
    line_total: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Sale {
    id: i64,
    customer_id: Option<i64>,
    customer_name: Option<String>,
    total: f64,
    payment_type: String, // "cash" | "credit"
    created_at: String,
    items: Vec<SaleItem>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SaleItemInput {
    product_id: i64,
    unit: String,
    qty: f64,
    price_per_unit: f64,
}

// ---------- إنشاء الجداول + البيانات التجريبية ----------
const SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    buy_price_kg REAL NOT NULL DEFAULT 0,
    sell_price_kg REAL NOT NULL DEFAULT 0,
    stock_kg REAL NOT NULL DEFAULT 0,
    min_stock_kg REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    debt REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER,
    total REAL NOT NULL,
    payment_type TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (customer_id) REFERENCES customers(id)
);
CREATE TABLE IF NOT EXISTS sale_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    unit TEXT NOT NULL,
    qty REAL NOT NULL,
    qty_kg REAL NOT NULL,
    price_per_unit REAL NOT NULL,
    line_total REAL NOT NULL,
    FOREIGN KEY (sale_id) REFERENCES sales(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
);
CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (customer_id) REFERENCES customers(id)
);
CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    debt REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS purchases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    supplier_id INTEGER,
    total REAL NOT NULL,
    payment_type TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
);
CREATE TABLE IF NOT EXISTS purchase_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    unit TEXT NOT NULL,
    qty REAL NOT NULL,
    qty_kg REAL NOT NULL,
    price_per_unit REAL NOT NULL,
    line_total REAL NOT NULL,
    FOREIGN KEY (purchase_id) REFERENCES purchases(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
);
CREATE TABLE IF NOT EXISTS supplier_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    supplier_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
);
CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    kind TEXT NOT NULL, -- 'cash' (خزينة) | 'bank' (بنك)
    balance REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS cash_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL,
    kind TEXT NOT NULL, -- 'in' | 'out'
    category TEXT NOT NULL,
    amount REAL NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    ref_type TEXT NOT NULL DEFAULT '',
    ref_id INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (account_id) REFERENCES accounts(id)
);
CREATE TABLE IF NOT EXISTS employees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    job TEXT NOT NULL DEFAULT '',
    salary REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    status TEXT NOT NULL, -- 'present' | 'absent' | 'leave'
    check_in TEXT NOT NULL DEFAULT '',
    check_out TEXT NOT NULL DEFAULT '',
    UNIQUE (employee_id, date),
    FOREIGN KEY (employee_id) REFERENCES employees(id)
);
CREATE TABLE IF NOT EXISTS advances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    date TEXT NOT NULL DEFAULT (date('now','localtime')),
    note TEXT NOT NULL DEFAULT '',
    repaid INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (employee_id) REFERENCES employees(id)
);
CREATE TABLE IF NOT EXISTS salary_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    month TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (employee_id) REFERENCES employees(id)
);
";

fn seed_if_empty(conn: &Connection) -> rusqlite::Result<()> {
    // بعد حذف البيانات التجريبية من الإعدادات لا نعيد زرعها أبدًا
    let cleared: bool = conn
        .query_row(
            "SELECT COUNT(*) FROM settings WHERE key = 'demo_cleared'",
            [],
            |r| r.get::<_, i64>(0),
        )
        .map(|c| c > 0)
        .unwrap_or(false);
    if cleared {
        return Ok(());
    }
    // كل جدول يُزرع مستقلًا إذا كان فارغًا، حتى يستفيد من يحدّث من إصدار قديم
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM products", [], |r| r.get(0))?;
    if count == 0 {
        conn.execute_batch(
            "
            INSERT INTO products (name, buy_price_kg, sell_price_kg, stock_kg, min_stock_kg) VALUES
                ('ذرة صفراء', 15.5, 17.0, 2400, 500),
                ('كسب صويا', 24.0, 26.5, 1200, 300),
                ('نخالة قمح', 8.5, 10.0, 1800, 400),
                ('علف مركز 21%', 19.0, 21.5, 900, 200);
            ",
        )?;
    }
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM customers", [], |r| r.get(0))?;
    if count == 0 {
        conn.execute_batch(
            "
            INSERT INTO customers (name, phone, debt) VALUES
                ('الحاج محمد عبد الله', '01012345678', 4500),
                ('أحمد السيد علي', '01098765432', 2300),
                ('محمود حسن إبراهيم', '01055554444', 0);
            ",
        )?;
    }
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM payments", [], |r| r.get(0))?;
    let customers: i64 =
        conn.query_row("SELECT COUNT(*) FROM customers", [], |r| r.get(0))?;
    if count == 0 && customers >= 2 {
        conn.execute_batch(
            "
            INSERT INTO payments (customer_id, amount, created_at) VALUES
                (1, 1500, datetime('now','localtime','-5 days')),
                (2, 700, datetime('now','localtime','-2 days'));
            ",
        )?;
    }
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM suppliers", [], |r| r.get(0))?;
    if count == 0 {
        conn.execute_batch(
            "
            INSERT INTO suppliers (name, phone, debt) VALUES
                ('شركة النيل للأعلاف', '01011112222', 8000),
                ('مؤسسة الدلتا للتجارة', '01033334444', 0);
            ",
        )?;
    }
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM accounts", [], |r| r.get(0))?;
    if count == 0 {
        conn.execute_batch(
            "
            INSERT INTO accounts (name, kind, balance) VALUES
                ('الخزينة الرئيسية', 'cash', 25000),
                ('حساب البنك الأهلي', 'bank', 50000);
            ",
        )?;
    }
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM employees", [], |r| r.get(0))?;
    if count == 0 {
        conn.execute_batch(
            "
            INSERT INTO employees (name, phone, job, salary) VALUES
                ('علي محمود', '01077778888', 'عامل مخزن', 6000),
                ('سيد أحمد', '01099990000', 'مندوب مبيعات', 7000);
            ",
        )?;
    }
    Ok(())
}

fn open_db(path: &PathBuf) -> Result<Connection, String> {
    let conn = Connection::open(path).map_err(|e| format!("تعذر فتح قاعدة البيانات: {e}"))?;
    conn.execute_batch("PRAGMA foreign_keys = ON;")
        .map_err(|e| e.to_string())?;
    conn.execute_batch(SCHEMA).map_err(|e| e.to_string())?;
    seed_if_empty(&conn).map_err(|e| e.to_string())?;
    Ok(conn)
}

fn setting_get(conn: &Connection, key: &str) -> Option<String> {
    conn.query_row("SELECT value FROM settings WHERE key = ?1", params![key], |r| {
        r.get(0)
    })
    .ok()
}

fn setting_set(conn: &Connection, key: &str, value: &str) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )?;
    Ok(())
}

// ---------- أوامر الإعداد ----------
#[tauri::command]
fn get_shop_name(state: State<DbState>) -> String {
    let conn = state.conn.lock().unwrap();
    setting_get(&conn, "shop_name").unwrap_or_default()
}

#[tauri::command]
fn is_setup_done(state: State<DbState>) -> bool {
    let conn = state.conn.lock().unwrap();
    setting_get(&conn, "setup_done").as_deref() == Some("1")
}

#[tauri::command]
fn complete_setup(state: State<DbState>, shop_name: String) -> Result<(), String> {
    let name = shop_name.trim();
    if name.is_empty() {
        return Err("اكتب اسم المحل الأول".to_string());
    }
    let conn = state.conn.lock().unwrap();
    setting_set(&conn, "shop_name", name).map_err(|e| e.to_string())?;
    setting_set(&conn, "setup_done", "1").map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn set_shop_name(state: State<DbState>, shop_name: String) -> Result<(), String> {
    let name = shop_name.trim();
    if name.is_empty() {
        return Err("اكتب اسم المحل الأول".to_string());
    }
    let conn = state.conn.lock().unwrap();
    setting_set(&conn, "shop_name", name).map_err(|e| e.to_string())?;
    Ok(())
}

// ---------- أوامر المنتجات / المخزون ----------
#[tauri::command]
fn list_products(state: State<DbState>) -> Result<Vec<Product>, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, name, buy_price_kg, sell_price_kg, stock_kg, min_stock_kg FROM products ORDER BY name")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(Product {
                id: r.get(0)?,
                name: r.get(1)?,
                buy_price_kg: r.get(2)?,
                sell_price_kg: r.get(3)?,
                stock_kg: r.get(4)?,
                min_stock_kg: r.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
fn add_product(
    state: State<DbState>,
    name: String,
    buy_price_kg: f64,
    sell_price_kg: f64,
    stock_kg: f64,
    min_stock_kg: f64,
) -> Result<Product, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("اكتب اسم الصنف".to_string());
    }
    if buy_price_kg < 0.0 || sell_price_kg < 0.0 || stock_kg < 0.0 || min_stock_kg < 0.0 {
        return Err("الأسعار والكميات لا تكون بالسالب".to_string());
    }
    let conn = state.conn.lock().unwrap();
    conn.execute(
        "INSERT INTO products (name, buy_price_kg, sell_price_kg, stock_kg, min_stock_kg) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![name, buy_price_kg, sell_price_kg, stock_kg, min_stock_kg],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    Ok(Product {
        id,
        name: name.to_string(),
        buy_price_kg,
        sell_price_kg,
        stock_kg,
        min_stock_kg,
    })
}

#[tauri::command]
fn update_product(
    state: State<DbState>,
    id: i64,
    name: String,
    buy_price_kg: f64,
    sell_price_kg: f64,
    min_stock_kg: f64,
) -> Result<Product, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("اكتب اسم الصنف".to_string());
    }
    if buy_price_kg < 0.0 || sell_price_kg < 0.0 || min_stock_kg < 0.0 {
        return Err("الأسعار والحد الأدنى لا تكون بالسالب".to_string());
    }
    let conn = state.conn.lock().unwrap();
    let stock_kg: f64 = conn
        .query_row("SELECT stock_kg FROM products WHERE id = ?1", params![id], |r| r.get(0))
        .map_err(|_| "الصنف غير موجود".to_string())?;
    conn.execute(
        "UPDATE products SET name = ?1, buy_price_kg = ?2, sell_price_kg = ?3, min_stock_kg = ?4 WHERE id = ?5",
        params![name, buy_price_kg, sell_price_kg, min_stock_kg, id],
    )
    .map_err(|e| e.to_string())?;
    Ok(Product {
        id,
        name: name.to_string(),
        buy_price_kg,
        sell_price_kg,
        stock_kg,
        min_stock_kg,
    })
}

#[tauri::command]
fn delete_product(state: State<DbState>, id: i64) -> Result<(), String> {
    let conn = state.conn.lock().unwrap();
    // لا نمسح صنفًا له فواتير مسجلة (حفاظًا على سجل المبيعات)
    let used: i64 = conn
        .query_row("SELECT COUNT(*) FROM sale_items WHERE product_id = ?1", params![id], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if used > 0 {
        return Err("لا يمكن حذف صنف له فواتير مسجلة".to_string());
    }
    conn.execute("DELETE FROM products WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// استلام بضاعة: زيادة رصيد صنف بالكيلوجرام (دخول مخزون).
#[tauri::command]
fn add_stock(state: State<DbState>, product_id: i64, qty_kg: f64) -> Result<Product, String> {
    if qty_kg <= 0.0 {
        return Err("اكتب كمية أكبر من صفر".to_string());
    }
    let conn = state.conn.lock().unwrap();
    conn.execute(
        "UPDATE products SET stock_kg = stock_kg + ?1 WHERE id = ?2",
        params![qty_kg, product_id],
    )
    .map_err(|e| e.to_string())?;
    conn.query_row(
        "SELECT id, name, buy_price_kg, sell_price_kg, stock_kg, min_stock_kg FROM products WHERE id = ?1",
        params![product_id],
        |r| {
            Ok(Product {
                id: r.get(0)?,
                name: r.get(1)?,
                buy_price_kg: r.get(2)?,
                sell_price_kg: r.get(3)?,
                stock_kg: r.get(4)?,
                min_stock_kg: r.get(5)?,
            })
        },
    )
    .map_err(|_| "الصنف غير موجود".to_string())
}

// ---------- أوامر العملاء والديون ----------
#[tauri::command]
fn list_customers(state: State<DbState>) -> Result<Vec<Customer>, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, name, phone, debt FROM customers ORDER BY name")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(Customer {
                id: r.get(0)?,
                name: r.get(1)?,
                phone: r.get(2)?,
                debt: r.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
fn add_customer(state: State<DbState>, name: String, phone: String) -> Result<Customer, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("اكتب اسم العميل".to_string());
    }
    let conn = state.conn.lock().unwrap();
    conn.execute(
        "INSERT INTO customers (name, phone, debt) VALUES (?1, ?2, 0)",
        params![name, phone.trim()],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    Ok(Customer {
        id,
        name: name.to_string(),
        phone: phone.trim().to_string(),
        debt: 0.0,
    })
}

#[tauri::command]
fn list_payments(state: State<DbState>, customer_id: i64) -> Result<Vec<Payment>, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, customer_id, amount, created_at FROM payments WHERE customer_id = ?1 ORDER BY created_at DESC, id DESC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![customer_id], |r| {
            Ok(Payment {
                id: r.get(0)?,
                customer_id: r.get(1)?,
                amount: r.get(2)?,
                created_at: r.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
fn record_payment(state: State<DbState>, customer_id: i64, amount: f64) -> Result<Customer, String> {
    if amount <= 0.0 {
        return Err("اكتب مبلغ أكبر من صفر".to_string());
    }
    let mut conn = state.conn.lock().unwrap();
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let (name, phone, debt): (String, String, f64) = tx
        .query_row(
            "SELECT name, phone, debt FROM customers WHERE id = ?1",
            params![customer_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map_err(|_| "العميل غير موجود".to_string())?;
    if amount > debt {
        return Err(format!("المبلغ أكبر من الدين ({debt} جنيه)"));
    }
    tx.execute(
        "INSERT INTO payments (customer_id, amount) VALUES (?1, ?2)",
        params![customer_id, amount],
    )
    .map_err(|e| e.to_string())?;
    let pay_id = tx.last_insert_rowid();
    tx.execute(
        "UPDATE customers SET debt = debt - ?1 WHERE id = ?2",
        params![amount, customer_id],
    )
    .map_err(|e| e.to_string())?;
    // التحصيل يدخل الخزينة تلقائيًا
    if let Some(acc) = default_cash_account_id(&tx) {
        post_cash(&tx, acc, "in", "تحصيل من عميل", amount, &name, "payment", pay_id)?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(Customer {
        id: customer_id,
        name,
        phone,
        debt: debt - amount,
    })
}

// ---------- أوامر المبيعات ----------
#[tauri::command]
fn create_sale(
    state: State<DbState>,
    customer_id: Option<i64>,
    payment_type: String,
    items: Vec<SaleItemInput>,
) -> Result<Sale, String> {
    if payment_type != "cash" && payment_type != "credit" {
        return Err("نوع الدفع غير صحيح".to_string());
    }
    if payment_type == "credit" && customer_id.is_none() {
        return Err("البيع الآجل يحتاج اختيار عميل".to_string());
    }
    if items.is_empty() {
        return Err("ضيف صنف واحد على الأقل للفاتورة".to_string());
    }

    let mut conn = state.conn.lock().unwrap();
    let tx = conn.transaction().map_err(|e| e.to_string())?;

    // تحقق من المخزون وجهّز سطور الفاتورة
    let mut total = 0.0f64;
    let mut prepared: Vec<(i64, String, String, f64, f64, f64, f64)> = Vec::new(); // product_id, name, unit, qty, qty_kg, price, line_total
    for it in &items {
        if it.qty <= 0.0 {
            return Err("الكمية يجب أن تكون أكبر من صفر".to_string());
        }
        if it.price_per_unit < 0.0 {
            return Err("السعر لا يكون بالسالب".to_string());
        }
        if !matches!(it.unit.as_str(), "kg" | "ton" | "sack") {
            return Err("وحدة غير صحيحة".to_string());
        }
        let (name, stock_kg): (String, f64) = tx
            .query_row(
                "SELECT name, stock_kg FROM products WHERE id = ?1",
                params![it.product_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .map_err(|_| "صنف غير موجود في الفاتورة".to_string())?;
        let qty_kg = it.qty * unit_factor(&it.unit);
        if qty_kg > stock_kg {
            return Err(format!("الكمية المطلوبة من {name} أكبر من المتوفر في المخزون"));
        }
        let line_total = it.qty * it.price_per_unit;
        total += line_total;
        prepared.push((
            it.product_id,
            name,
            it.unit.clone(),
            it.qty,
            qty_kg,
            it.price_per_unit,
            line_total,
        ));
    }
    if total <= 0.0 {
        return Err("إجمالي الفاتورة يجب أن يكون أكبر من صفر".to_string());
    }

    // اسم العميل (لو موجود)
    let customer_name: Option<String> = match customer_id {
        Some(cid) => Some(
            tx.query_row("SELECT name FROM customers WHERE id = ?1", params![cid], |r| r.get(0))
                .map_err(|_| "العميل غير موجود".to_string())?,
        ),
        None => None,
    };

    tx.execute(
        "INSERT INTO sales (customer_id, total, payment_type) VALUES (?1, ?2, ?3)",
        params![customer_id, total, payment_type],
    )
    .map_err(|e| e.to_string())?;
    let sale_id = tx.last_insert_rowid();

    let mut sale_items: Vec<SaleItem> = Vec::new();
    for (product_id, name, unit, qty, qty_kg, price, line_total) in &prepared {
        tx.execute(
            "INSERT INTO sale_items (sale_id, product_id, unit, qty, qty_kg, price_per_unit, line_total) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![sale_id, product_id, unit, qty, qty_kg, price, line_total],
        )
        .map_err(|e| e.to_string())?;
        let item_id = tx.last_insert_rowid();
        tx.execute(
            "UPDATE products SET stock_kg = stock_kg - ?1 WHERE id = ?2",
            params![qty_kg, product_id],
        )
        .map_err(|e| e.to_string())?;
        sale_items.push(SaleItem {
            id: item_id,
            sale_id,
            product_id: *product_id,
            product_name: name.clone(),
            unit: unit.clone(),
            qty: *qty,
            qty_kg: *qty_kg,
            price_per_unit: *price,
            line_total: *line_total,
        });
    }

    // البيع الآجل يزيد دين العميل
    if payment_type == "credit" {
        if let Some(cid) = customer_id {
            tx.execute(
                "UPDATE customers SET debt = debt + ?1 WHERE id = ?2",
                params![total, cid],
            )
            .map_err(|e| e.to_string())?;
        }
    }

    // البيع الكاش يدخل الخزينة تلقائيًا
    if payment_type == "cash" {
        if let Some(acc) = default_cash_account_id(&tx) {
            post_cash(&tx, acc, "in", "مبيعات كاش", total, "فاتورة بيع", "sale", sale_id)?;
        }
    }

    tx.commit().map_err(|e| e.to_string())?;

    // ملاحظة: لا نعيد قفل الـ Mutex هنا — الـ guard الخارجي ما زال ممسوكًا.
    let created_at: String = conn
        .query_row(
            "SELECT created_at FROM sales WHERE id = ?1",
            params![sale_id],
            |r| r.get(0),
        )
        .unwrap_or_default();

    Ok(Sale {
        id: sale_id,
        customer_id,
        customer_name,
        total,
        payment_type,
        created_at,
        items: sale_items,
    })
}

#[tauri::command]
fn list_sales(state: State<DbState>, limit: i64) -> Result<Vec<Sale>, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare(
            "SELECT s.id, s.customer_id, c.name, s.total, s.payment_type, s.created_at
             FROM sales s LEFT JOIN customers c ON c.id = s.customer_id
             ORDER BY s.created_at DESC, s.id DESC LIMIT ?1",
        )
        .map_err(|e| e.to_string())?;
    let sale_rows = stmt
        .query_map(params![limit], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, Option<i64>>(1)?,
                r.get::<_, Option<String>>(2)?,
                r.get::<_, f64>(3)?,
                r.get::<_, String>(4)?,
                r.get::<_, String>(5)?,
            ))
        })
        .map_err(|e| e.to_string())?;
    let mut sales: Vec<Sale> = Vec::new();
    for row in sale_rows {
        let (id, customer_id, customer_name, total, payment_type, created_at) =
            row.map_err(|e| e.to_string())?;
        let mut istmt = conn
            .prepare(
                "SELECT si.id, si.sale_id, si.product_id, p.name, si.unit, si.qty, si.qty_kg, si.price_per_unit, si.line_total
                 FROM sale_items si JOIN products p ON p.id = si.product_id
                 WHERE si.sale_id = ?1 ORDER BY si.id",
            )
            .map_err(|e| e.to_string())?;
        let items = istmt
            .query_map(params![id], |r| {
                Ok(SaleItem {
                    id: r.get(0)?,
                    sale_id: r.get(1)?,
                    product_id: r.get(2)?,
                    product_name: r.get(3)?,
                    unit: r.get(4)?,
                    qty: r.get(5)?,
                    qty_kg: r.get(6)?,
                    price_per_unit: r.get(7)?,
                    line_total: r.get(8)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        sales.push(Sale {
            id,
            customer_id,
            customer_name,
            total,
            payment_type,
            created_at,
            items,
        });
    }
    Ok(sales)
}

// ---------- الخزينة: تسجيل حركة نقدية داخل معاملة ----------
// kind: 'in' (دخول) | 'out' (خروج). الخروج يرفض لو رصيد الحساب لا يكفي.
fn default_cash_account_id(tx: &rusqlite::Transaction) -> Option<i64> {
    tx.query_row(
        "SELECT id FROM accounts WHERE kind = 'cash' ORDER BY id LIMIT 1",
        [],
        |r| r.get(0),
    )
    .ok()
}

fn post_cash(
    tx: &rusqlite::Transaction,
    account_id: i64,
    kind: &str,
    category: &str,
    amount: f64,
    note: &str,
    ref_type: &str,
    ref_id: i64,
) -> Result<(), String> {
    if kind == "out" {
        let balance: f64 = tx
            .query_row(
                "SELECT balance FROM accounts WHERE id = ?1",
                params![account_id],
                |r| r.get(0),
            )
            .map_err(|_| "حساب الخزينة غير موجود".to_string())?;
        if amount > balance {
            return Err(format!("رصيد الخزينة لا يكفي (المتاح {balance} جنيه)"));
        }
    }
    tx.execute(
        "INSERT INTO cash_movements (account_id, kind, category, amount, note, ref_type, ref_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![account_id, kind, category, amount, note, ref_type, ref_id],
    )
    .map_err(|e| e.to_string())?;
    let delta = if kind == "in" { amount } else { -amount };
    tx.execute(
        "UPDATE accounts SET balance = balance + ?1 WHERE id = ?2",
        params![delta, account_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

// ---------- أنواع الوحدات الجديدة ----------
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Supplier {
    id: i64,
    name: String,
    phone: String,
    debt: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct PurchaseItem {
    id: i64,
    purchase_id: i64,
    product_id: i64,
    product_name: String,
    unit: String,
    qty: f64,
    qty_kg: f64,
    price_per_unit: f64,
    line_total: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Purchase {
    id: i64,
    supplier_id: Option<i64>,
    supplier_name: Option<String>,
    total: f64,
    payment_type: String,
    created_at: String,
    items: Vec<PurchaseItem>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct SupplierPayment {
    id: i64,
    supplier_id: i64,
    amount: f64,
    created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Account {
    id: i64,
    name: String,
    kind: String,
    balance: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CashMovement {
    id: i64,
    account_id: i64,
    account_name: String,
    kind: String,
    category: String,
    amount: f64,
    note: String,
    created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Employee {
    id: i64,
    name: String,
    phone: String,
    job: String,
    salary: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct AttendanceRecord {
    id: i64,
    employee_id: i64,
    date: String,
    status: String,
    check_in: String,
    check_out: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Advance {
    id: i64,
    employee_id: i64,
    amount: f64,
    date: String,
    note: String,
    repaid: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct SalaryPayment {
    id: i64,
    employee_id: i64,
    amount: f64,
    month: String,
    created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct SalesReport {
    count: i64,
    total: f64,
    cash_total: f64,
    credit_total: f64,
    profit: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct InventoryReportItem {
    product_id: i64,
    name: String,
    stock_kg: f64,
    value_buy: f64,
    value_sell: f64,
    low: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct InventoryReport {
    items: Vec<InventoryReportItem>,
    total_buy_value: f64,
    total_sell_value: f64,
    low_count: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct DebtsReport {
    customers: Vec<Customer>,
    total_customer_debt: f64,
    suppliers: Vec<Supplier>,
    total_supplier_debt: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CashReport {
    movements: Vec<CashMovement>,
    total_in: f64,
    total_out: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct MonthlyRow {
    month: String,
    sales: f64,
    purchases: f64,
    cash_in: f64,
    cash_out: f64,
}

// ---------- أوامر الموردين والمشتريات ----------
#[tauri::command]
fn list_suppliers(state: State<DbState>) -> Result<Vec<Supplier>, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, name, phone, debt FROM suppliers ORDER BY name")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(Supplier {
                id: r.get(0)?,
                name: r.get(1)?,
                phone: r.get(2)?,
                debt: r.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
fn add_supplier(state: State<DbState>, name: String, phone: String) -> Result<Supplier, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("اكتب اسم المورد".to_string());
    }
    let conn = state.conn.lock().unwrap();
    conn.execute(
        "INSERT INTO suppliers (name, phone, debt) VALUES (?1, ?2, 0)",
        params![name, phone.trim()],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    Ok(Supplier {
        id,
        name: name.to_string(),
        phone: phone.trim().to_string(),
        debt: 0.0,
    })
}

#[tauri::command]
fn list_supplier_payments(
    state: State<DbState>,
    supplier_id: i64,
) -> Result<Vec<SupplierPayment>, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, supplier_id, amount, created_at FROM supplier_payments WHERE supplier_id = ?1 ORDER BY created_at DESC, id DESC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![supplier_id], |r| {
            Ok(SupplierPayment {
                id: r.get(0)?,
                supplier_id: r.get(1)?,
                amount: r.get(2)?,
                created_at: r.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
fn record_supplier_payment(
    state: State<DbState>,
    supplier_id: i64,
    amount: f64,
) -> Result<Supplier, String> {
    if amount <= 0.0 {
        return Err("اكتب مبلغ أكبر من صفر".to_string());
    }
    let mut conn = state.conn.lock().unwrap();
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let (name, phone, debt): (String, String, f64) = tx
        .query_row(
            "SELECT name, phone, debt FROM suppliers WHERE id = ?1",
            params![supplier_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map_err(|_| "المورد غير موجود".to_string())?;
    if amount > debt {
        return Err(format!("المبلغ أكبر من الدين ({debt} جنيه)"));
    }
    tx.execute(
        "INSERT INTO supplier_payments (supplier_id, amount) VALUES (?1, ?2)",
        params![supplier_id, amount],
    )
    .map_err(|e| e.to_string())?;
    let pay_id = tx.last_insert_rowid();
    tx.execute(
        "UPDATE suppliers SET debt = debt - ?1 WHERE id = ?2",
        params![amount, supplier_id],
    )
    .map_err(|e| e.to_string())?;
    // السداد يخرج من الخزينة
    if let Some(acc) = default_cash_account_id(&tx) {
        post_cash(&tx, acc, "out", "سداد لمورد", amount, &name, "supplier_payment", pay_id)?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(Supplier {
        id: supplier_id,
        name,
        phone,
        debt: debt - amount,
    })
}

#[tauri::command]
fn create_purchase(
    state: State<DbState>,
    supplier_id: Option<i64>,
    payment_type: String,
    items: Vec<SaleItemInput>,
) -> Result<Purchase, String> {
    if payment_type != "cash" && payment_type != "credit" {
        return Err("نوع الدفع غير صحيح".to_string());
    }
    if payment_type == "credit" && supplier_id.is_none() {
        return Err("الشراء الآجل يحتاج اختيار مورد".to_string());
    }
    if items.is_empty() {
        return Err("ضيف صنف واحد على الأقل للفاتورة".to_string());
    }

    let mut conn = state.conn.lock().unwrap();
    let tx = conn.transaction().map_err(|e| e.to_string())?;

    let mut total = 0.0f64;
    let mut prepared: Vec<(i64, String, String, f64, f64, f64, f64)> = Vec::new();
    for it in &items {
        if it.qty <= 0.0 {
            return Err("الكمية يجب أن تكون أكبر من صفر".to_string());
        }
        if it.price_per_unit < 0.0 {
            return Err("السعر لا يكون بالسالب".to_string());
        }
        if !matches!(it.unit.as_str(), "kg" | "ton" | "sack") {
            return Err("وحدة غير صحيحة".to_string());
        }
        let name: String = tx
            .query_row(
                "SELECT name FROM products WHERE id = ?1",
                params![it.product_id],
                |r| r.get(0),
            )
            .map_err(|_| "صنف غير موجود في الفاتورة".to_string())?;
        let qty_kg = it.qty * unit_factor(&it.unit);
        let line_total = it.qty * it.price_per_unit;
        total += line_total;
        prepared.push((
            it.product_id,
            name,
            it.unit.clone(),
            it.qty,
            qty_kg,
            it.price_per_unit,
            line_total,
        ));
    }
    if total <= 0.0 {
        return Err("إجمالي الفاتورة يجب أن يكون أكبر من صفر".to_string());
    }

    let supplier_name: Option<String> = match supplier_id {
        Some(sid) => Some(
            tx.query_row("SELECT name FROM suppliers WHERE id = ?1", params![sid], |r| r.get(0))
                .map_err(|_| "المورد غير موجود".to_string())?,
        ),
        None => None,
    };

    tx.execute(
        "INSERT INTO purchases (supplier_id, total, payment_type) VALUES (?1, ?2, ?3)",
        params![supplier_id, total, payment_type],
    )
    .map_err(|e| e.to_string())?;
    let purchase_id = tx.last_insert_rowid();

    let mut purchase_items: Vec<PurchaseItem> = Vec::new();
    for (product_id, name, unit, qty, qty_kg, price, line_total) in &prepared {
        tx.execute(
            "INSERT INTO purchase_items (purchase_id, product_id, unit, qty, qty_kg, price_per_unit, line_total) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![purchase_id, product_id, unit, qty, qty_kg, price, line_total],
        )
        .map_err(|e| e.to_string())?;
        let item_id = tx.last_insert_rowid();
        // الشراء يزوّد المخزون
        tx.execute(
            "UPDATE products SET stock_kg = stock_kg + ?1 WHERE id = ?2",
            params![qty_kg, product_id],
        )
        .map_err(|e| e.to_string())?;
        purchase_items.push(PurchaseItem {
            id: item_id,
            purchase_id,
            product_id: *product_id,
            product_name: name.clone(),
            unit: unit.clone(),
            qty: *qty,
            qty_kg: *qty_kg,
            price_per_unit: *price,
            line_total: *line_total,
        });
    }

    if payment_type == "credit" {
        if let Some(sid) = supplier_id {
            tx.execute(
                "UPDATE suppliers SET debt = debt + ?1 WHERE id = ?2",
                params![total, sid],
            )
            .map_err(|e| e.to_string())?;
        }
    } else if let Some(acc) = default_cash_account_id(&tx) {
        // الشراء الكاش يخرج من الخزينة
        post_cash(&tx, acc, "out", "مشتريات كاش", total, "فاتورة شراء", "purchase", purchase_id)?;
    }

    tx.commit().map_err(|e| e.to_string())?;

    let created_at: String = {
        let conn = state.conn.lock().unwrap();
        conn.query_row(
            "SELECT created_at FROM purchases WHERE id = ?1",
            params![purchase_id],
            |r| r.get(0),
        )
        .unwrap_or_default()
    };

    Ok(Purchase {
        id: purchase_id,
        supplier_id,
        supplier_name,
        total,
        payment_type,
        created_at,
        items: purchase_items,
    })
}

#[tauri::command]
fn list_purchases(state: State<DbState>, limit: i64) -> Result<Vec<Purchase>, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare(
            "SELECT pu.id, pu.supplier_id, s.name, pu.total, pu.payment_type, pu.created_at
             FROM purchases pu LEFT JOIN suppliers s ON s.id = pu.supplier_id
             ORDER BY pu.created_at DESC, pu.id DESC LIMIT ?1",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![limit], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, Option<i64>>(1)?,
                r.get::<_, Option<String>>(2)?,
                r.get::<_, f64>(3)?,
                r.get::<_, String>(4)?,
                r.get::<_, String>(5)?,
            ))
        })
        .map_err(|e| e.to_string())?;
    let mut purchases: Vec<Purchase> = Vec::new();
    for row in rows {
        let (id, supplier_id, supplier_name, total, payment_type, created_at) =
            row.map_err(|e| e.to_string())?;
        let mut istmt = conn
            .prepare(
                "SELECT pi.id, pi.purchase_id, pi.product_id, p.name, pi.unit, pi.qty, pi.qty_kg, pi.price_per_unit, pi.line_total
                 FROM purchase_items pi JOIN products p ON p.id = pi.product_id
                 WHERE pi.purchase_id = ?1 ORDER BY pi.id",
            )
            .map_err(|e| e.to_string())?;
        let items = istmt
            .query_map(params![id], |r| {
                Ok(PurchaseItem {
                    id: r.get(0)?,
                    purchase_id: r.get(1)?,
                    product_id: r.get(2)?,
                    product_name: r.get(3)?,
                    unit: r.get(4)?,
                    qty: r.get(5)?,
                    qty_kg: r.get(6)?,
                    price_per_unit: r.get(7)?,
                    line_total: r.get(8)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        purchases.push(Purchase {
            id,
            supplier_id,
            supplier_name,
            total,
            payment_type,
            created_at,
            items,
        });
    }
    Ok(purchases)
}

// ---------- أوامر الحسابات / الخزينة ----------
#[tauri::command]
fn list_accounts(state: State<DbState>) -> Result<Vec<Account>, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, name, kind, balance FROM accounts ORDER BY id")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(Account {
                id: r.get(0)?,
                name: r.get(1)?,
                kind: r.get(2)?,
                balance: r.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
fn add_account(
    state: State<DbState>,
    name: String,
    kind: String,
    opening_balance: f64,
) -> Result<Account, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("اكتب اسم الحساب".to_string());
    }
    if kind != "cash" && kind != "bank" {
        return Err("نوع الحساب غير صحيح".to_string());
    }
    if opening_balance < 0.0 {
        return Err("الرصيد الافتتاحي لا يكون بالسالب".to_string());
    }
    let conn = state.conn.lock().unwrap();
    conn.execute(
        "INSERT INTO accounts (name, kind, balance) VALUES (?1, ?2, ?3)",
        params![name, kind, opening_balance],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    Ok(Account {
        id,
        name: name.to_string(),
        kind,
        balance: opening_balance,
    })
}

#[tauri::command]
fn list_cash_movements(
    state: State<DbState>,
    account_id: Option<i64>,
    limit: i64,
) -> Result<Vec<CashMovement>, String> {
    let conn = state.conn.lock().unwrap();
    let base_sql = "SELECT cm.id, cm.account_id, a.name, cm.kind, cm.category, cm.amount, cm.note, cm.created_at
             FROM cash_movements cm JOIN accounts a ON a.id = cm.account_id";
    let movements: Vec<CashMovement> = match account_id {
        Some(aid) => {
            let mut stmt = conn
                .prepare(&format!(
                    "{base_sql} WHERE cm.account_id = ?1 ORDER BY cm.created_at DESC, cm.id DESC LIMIT ?2"
                ))
                .map_err(|e| e.to_string())?;
            let rows = stmt
                .query_map(params![aid, limit], |r| {
                    Ok(CashMovement {
                        id: r.get(0)?,
                        account_id: r.get(1)?,
                        account_name: r.get(2)?,
                        kind: r.get(3)?,
                        category: r.get(4)?,
                        amount: r.get(5)?,
                        note: r.get(6)?,
                        created_at: r.get(7)?,
                    })
                })
                .map_err(|e| e.to_string())?;
            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string())?
        }
        None => {
            let mut stmt = conn
                .prepare(&format!(
                    "{base_sql} ORDER BY cm.created_at DESC, cm.id DESC LIMIT ?1"
                ))
                .map_err(|e| e.to_string())?;
            let rows = stmt
                .query_map(params![limit], |r| {
                    Ok(CashMovement {
                        id: r.get(0)?,
                        account_id: r.get(1)?,
                        account_name: r.get(2)?,
                        kind: r.get(3)?,
                        category: r.get(4)?,
                        amount: r.get(5)?,
                        note: r.get(6)?,
                        created_at: r.get(7)?,
                    })
                })
                .map_err(|e| e.to_string())?;
            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string())?
        }
    };
    Ok(movements)
}

#[tauri::command]
fn record_expense(
    state: State<DbState>,
    account_id: i64,
    category: String,
    amount: f64,
    note: String,
) -> Result<(), String> {
    if amount <= 0.0 {
        return Err("اكتب مبلغ أكبر من صفر".to_string());
    }
    let category = category.trim();
    if category.is_empty() {
        return Err("اكتب بند المصروف".to_string());
    }
    let mut conn = state.conn.lock().unwrap();
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    post_cash(&tx, account_id, "out", category, amount, note.trim(), "expense", 0)?;
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn record_revenue(
    state: State<DbState>,
    account_id: i64,
    category: String,
    amount: f64,
    note: String,
) -> Result<(), String> {
    if amount <= 0.0 {
        return Err("اكتب مبلغ أكبر من صفر".to_string());
    }
    let category = category.trim();
    if category.is_empty() {
        return Err("اكتب بند الإيراد".to_string());
    }
    let mut conn = state.conn.lock().unwrap();
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    post_cash(&tx, account_id, "in", category, amount, note.trim(), "revenue", 0)?;
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

// ---------- أوامر التقارير ----------
#[tauri::command]
fn report_sales(
    state: State<DbState>,
    from_date: String,
    to_date: String,
) -> Result<SalesReport, String> {
    let conn = state.conn.lock().unwrap();
    let (count, total, cash_total, credit_total): (i64, f64, f64, f64) = conn
        .query_row(
            "SELECT COUNT(*), COALESCE(SUM(total),0),
                    COALESCE(SUM(CASE WHEN payment_type='cash' THEN total ELSE 0 END),0),
                    COALESCE(SUM(CASE WHEN payment_type='credit' THEN total ELSE 0 END),0)
             FROM sales WHERE date(created_at) BETWEEN ?1 AND ?2",
            params![from_date, to_date],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .map_err(|e| e.to_string())?;
    let profit: f64 = conn
        .query_row(
            "SELECT COALESCE(SUM(si.line_total - si.qty_kg * p.buy_price_kg),0)
             FROM sale_items si
             JOIN sales s ON s.id = si.sale_id
             JOIN products p ON p.id = si.product_id
             WHERE date(s.created_at) BETWEEN ?1 AND ?2",
            params![from_date, to_date],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    Ok(SalesReport {
        count,
        total,
        cash_total,
        credit_total,
        profit,
    })
}

#[tauri::command]
fn report_inventory(state: State<DbState>) -> Result<InventoryReport, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, name, stock_kg, min_stock_kg, buy_price_kg, sell_price_kg FROM products ORDER BY name")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            let stock_kg: f64 = r.get(2)?;
            let min_stock_kg: f64 = r.get(3)?;
            let buy: f64 = r.get(4)?;
            let sell: f64 = r.get(5)?;
            Ok(InventoryReportItem {
                product_id: r.get(0)?,
                name: r.get(1)?,
                stock_kg,
                value_buy: stock_kg * buy,
                value_sell: stock_kg * sell,
                low: stock_kg < min_stock_kg,
            })
        })
        .map_err(|e| e.to_string())?;
    let items = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    let total_buy_value: f64 = items.iter().map(|i| i.value_buy).sum();
    let total_sell_value: f64 = items.iter().map(|i| i.value_sell).sum();
    let low_count = items.iter().filter(|i| i.low).count() as i64;
    Ok(InventoryReport {
        items,
        total_buy_value,
        total_sell_value,
        low_count,
    })
}

#[tauri::command]
fn report_debts(state: State<DbState>) -> Result<DebtsReport, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, name, phone, debt FROM customers WHERE debt > 0 ORDER BY debt DESC")
        .map_err(|e| e.to_string())?;
    let customers = stmt
        .query_map([], |r| {
            Ok(Customer {
                id: r.get(0)?,
                name: r.get(1)?,
                phone: r.get(2)?,
                debt: r.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, name, phone, debt FROM suppliers WHERE debt > 0 ORDER BY debt DESC")
        .map_err(|e| e.to_string())?;
    let suppliers = stmt
        .query_map([], |r| {
            Ok(Supplier {
                id: r.get(0)?,
                name: r.get(1)?,
                phone: r.get(2)?,
                debt: r.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    let total_customer_debt: f64 = customers.iter().map(|c| c.debt).sum();
    let total_supplier_debt: f64 = suppliers.iter().map(|s| s.debt).sum();
    Ok(DebtsReport {
        customers,
        total_customer_debt,
        suppliers,
        total_supplier_debt,
    })
}

#[tauri::command]
fn report_cash(
    state: State<DbState>,
    from_date: String,
    to_date: String,
) -> Result<CashReport, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare(
            "SELECT cm.id, cm.account_id, a.name, cm.kind, cm.category, cm.amount, cm.note, cm.created_at
             FROM cash_movements cm JOIN accounts a ON a.id = cm.account_id
             WHERE date(cm.created_at) BETWEEN ?1 AND ?2
             ORDER BY cm.created_at DESC, cm.id DESC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![from_date, to_date], |r| {
            Ok(CashMovement {
                id: r.get(0)?,
                account_id: r.get(1)?,
                account_name: r.get(2)?,
                kind: r.get(3)?,
                category: r.get(4)?,
                amount: r.get(5)?,
                note: r.get(6)?,
                created_at: r.get(7)?,
            })
        })
        .map_err(|e| e.to_string())?;
    let movements = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    let total_in: f64 = movements
        .iter()
        .filter(|m| m.kind == "in")
        .map(|m| m.amount)
        .sum();
    let total_out: f64 = movements
        .iter()
        .filter(|m| m.kind == "out")
        .map(|m| m.amount)
        .sum();
    Ok(CashReport {
        movements,
        total_in,
        total_out,
    })
}

#[tauri::command]
fn report_monthly(state: State<DbState>) -> Result<Vec<MonthlyRow>, String> {
    let conn = state.conn.lock().unwrap();
    let mut months: std::collections::BTreeMap<String, MonthlyRow> =
        std::collections::BTreeMap::new();

    let mut stmt = conn
        .prepare("SELECT strftime('%Y-%m', created_at), COALESCE(SUM(total),0) FROM sales GROUP BY 1 ORDER BY 1 DESC LIMIT 6")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?)))
        .map_err(|e| e.to_string())?;
    for row in rows {
        let (m, v) = row.map_err(|e| e.to_string())?;
        months
            .entry(m.clone())
            .or_insert(MonthlyRow {
                month: m,
                sales: 0.0,
                purchases: 0.0,
                cash_in: 0.0,
                cash_out: 0.0,
            })
            .sales = v;
    }
    let mut stmt = conn
        .prepare("SELECT strftime('%Y-%m', created_at), COALESCE(SUM(total),0) FROM purchases GROUP BY 1 ORDER BY 1 DESC LIMIT 6")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?)))
        .map_err(|e| e.to_string())?;
    for row in rows {
        let (m, v) = row.map_err(|e| e.to_string())?;
        months
            .entry(m.clone())
            .or_insert(MonthlyRow {
                month: m,
                sales: 0.0,
                purchases: 0.0,
                cash_in: 0.0,
                cash_out: 0.0,
            })
            .purchases = v;
    }
    let mut stmt = conn
        .prepare("SELECT strftime('%Y-%m', created_at), kind, COALESCE(SUM(amount),0) FROM cash_movements GROUP BY 1, 2 ORDER BY 1 DESC LIMIT 12")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, f64>(2)?,
            ))
        })
        .map_err(|e| e.to_string())?;
    for row in rows {
        let (m, kind, v) = row.map_err(|e| e.to_string())?;
        let entry = months.entry(m.clone()).or_insert(MonthlyRow {
            month: m,
            sales: 0.0,
            purchases: 0.0,
            cash_in: 0.0,
            cash_out: 0.0,
        });
        if kind == "in" {
            entry.cash_in = v;
        } else {
            entry.cash_out = v;
        }
    }
    let mut out: Vec<MonthlyRow> = months.into_values().collect();
    out.sort_by(|a, b| b.month.cmp(&a.month));
    Ok(out)
}

// ---------- أوامر شؤون العاملين ----------
#[tauri::command]
fn list_employees(state: State<DbState>) -> Result<Vec<Employee>, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, name, phone, job, salary FROM employees ORDER BY name")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(Employee {
                id: r.get(0)?,
                name: r.get(1)?,
                phone: r.get(2)?,
                job: r.get(3)?,
                salary: r.get(4)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
fn add_employee(
    state: State<DbState>,
    name: String,
    phone: String,
    job: String,
    salary: f64,
) -> Result<Employee, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("اكتب اسم الموظف".to_string());
    }
    if salary < 0.0 {
        return Err("المرتب لا يكون بالسالب".to_string());
    }
    let conn = state.conn.lock().unwrap();
    conn.execute(
        "INSERT INTO employees (name, phone, job, salary) VALUES (?1, ?2, ?3, ?4)",
        params![name, phone.trim(), job.trim(), salary],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    Ok(Employee {
        id,
        name: name.to_string(),
        phone: phone.trim().to_string(),
        job: job.trim().to_string(),
        salary,
    })
}

#[tauri::command]
fn list_attendance(
    state: State<DbState>,
    employee_id: i64,
    month: String,
) -> Result<Vec<AttendanceRecord>, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, employee_id, date, status, check_in, check_out FROM attendance WHERE employee_id = ?1 AND substr(date, 1, 7) = ?2 ORDER BY date DESC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![employee_id, month], |r| {
            Ok(AttendanceRecord {
                id: r.get(0)?,
                employee_id: r.get(1)?,
                date: r.get(2)?,
                status: r.get(3)?,
                check_in: r.get(4)?,
                check_out: r.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
fn record_attendance(
    state: State<DbState>,
    employee_id: i64,
    date: String,
    status: String,
    check_in: String,
    check_out: String,
) -> Result<AttendanceRecord, String> {
    if !matches!(status.as_str(), "present" | "absent" | "leave") {
        return Err("حالة الحضور غير صحيحة".to_string());
    }
    if date.len() != 10 {
        return Err("التاريخ غير صحيح (YYYY-MM-DD)".to_string());
    }
    let conn = state.conn.lock().unwrap();
    conn.execute(
        "INSERT INTO attendance (employee_id, date, status, check_in, check_out) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(employee_id, date) DO UPDATE SET status = excluded.status, check_in = excluded.check_in, check_out = excluded.check_out",
        params![employee_id, date, status, check_in.trim(), check_out.trim()],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    // مع التحديث قد يكون id هو صف جديد أو صفر؛ نجيب الصف الحالي
    let row = conn
        .query_row(
            "SELECT id, employee_id, date, status, check_in, check_out FROM attendance WHERE employee_id = ?1 AND date = ?2",
            params![employee_id, date],
            |r| {
                Ok(AttendanceRecord {
                    id: r.get(0)?,
                    employee_id: r.get(1)?,
                    date: r.get(2)?,
                    status: r.get(3)?,
                    check_in: r.get(4)?,
                    check_out: r.get(5)?,
                })
            },
        )
        .map_err(|e| e.to_string())?;
    let _ = id;
    Ok(row)
}

#[tauri::command]
fn list_advances(state: State<DbState>, employee_id: i64) -> Result<Vec<Advance>, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, employee_id, amount, date, note, repaid FROM advances WHERE employee_id = ?1 ORDER BY date DESC, id DESC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![employee_id], |r| {
            Ok(Advance {
                id: r.get(0)?,
                employee_id: r.get(1)?,
                amount: r.get(2)?,
                date: r.get(3)?,
                note: r.get(4)?,
                repaid: r.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
fn record_advance(
    state: State<DbState>,
    employee_id: i64,
    amount: f64,
    note: String,
) -> Result<Advance, String> {
    if amount <= 0.0 {
        return Err("اكتب مبلغ أكبر من صفر".to_string());
    }
    let mut conn = state.conn.lock().unwrap();
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.query_row(
        "SELECT id FROM employees WHERE id = ?1",
        params![employee_id],
        |r| r.get::<_, i64>(0),
    )
    .map_err(|_| "الموظف غير موجود".to_string())?;
    tx.execute(
        "INSERT INTO advances (employee_id, amount, note) VALUES (?1, ?2, ?3)",
        params![employee_id, amount, note.trim()],
    )
    .map_err(|e| e.to_string())?;
    let id = tx.last_insert_rowid();
    // السلفة تخرج من الخزينة
    if let Some(acc) = default_cash_account_id(&tx) {
        post_cash(&tx, acc, "out", "سلفة", amount, note.trim(), "advance", id)?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    let today = {
        let conn = state.conn.lock().unwrap();
        conn.query_row("SELECT date('now','localtime')", [], |r| r.get::<_, String>(0))
            .unwrap_or_default()
    };
    Ok(Advance {
        id,
        employee_id,
        amount,
        date: today,
        note: note.trim().to_string(),
        repaid: 0,
    })
}

#[tauri::command]
fn list_salary_payments(
    state: State<DbState>,
    employee_id: i64,
) -> Result<Vec<SalaryPayment>, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, employee_id, amount, month, created_at FROM salary_payments WHERE employee_id = ?1 ORDER BY created_at DESC, id DESC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![employee_id], |r| {
            Ok(SalaryPayment {
                id: r.get(0)?,
                employee_id: r.get(1)?,
                amount: r.get(2)?,
                month: r.get(3)?,
                created_at: r.get(4)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
fn record_salary_payment(
    state: State<DbState>,
    employee_id: i64,
    amount: f64,
    month: String,
) -> Result<SalaryPayment, String> {
    if amount <= 0.0 {
        return Err("اكتب مبلغ أكبر من صفر".to_string());
    }
    if month.len() != 7 {
        return Err("الشهر غير صحيح (YYYY-MM)".to_string());
    }
    let mut conn = state.conn.lock().unwrap();
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let name: String = tx
        .query_row(
            "SELECT name FROM employees WHERE id = ?1",
            params![employee_id],
            |r| r.get(0),
        )
        .map_err(|_| "الموظف غير موجود".to_string())?;
    tx.execute(
        "INSERT INTO salary_payments (employee_id, amount, month) VALUES (?1, ?2, ?3)",
        params![employee_id, amount, month],
    )
    .map_err(|e| e.to_string())?;
    let id = tx.last_insert_rowid();
    // المرتب يخرج من الخزينة
    if let Some(acc) = default_cash_account_id(&tx) {
        post_cash(
            &tx,
            acc,
            "out",
            "مرتب",
            amount,
            &format!("مرتب {name} عن شهر {month}"),
            "salary",
            id,
        )?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    let created_at = {
        let conn = state.conn.lock().unwrap();
        conn.query_row(
            "SELECT created_at FROM salary_payments WHERE id = ?1",
            params![id],
            |r| r.get::<_, String>(0),
        )
        .unwrap_or_default()
    };
    Ok(SalaryPayment {
        id,
        employee_id,
        amount,
        month,
        created_at,
    })
}

// ---------- النسخ الاحتياطي ومسح البيانات التجريبية ----------
#[tauri::command]
fn get_db_path(state: State<DbState>) -> String {
    state.path.to_string_lossy().to_string()
}

#[tauri::command]
fn backup_database(app: tauri::AppHandle, state: State<DbState>) -> Result<String, String> {
    let db_path = state.path.clone();
    let (tx, rx) = std::sync::mpsc::channel();
    app.dialog()
        .file()
        .set_title("حفظ نسخة احتياطية من قاعدة البيانات")
        .set_file_name("feed-trader-backup.db")
        .add_filter("قاعدة بيانات SQLite", &["db"])
        .save_file(move |p| {
            let _ = tx.send(p);
        });
    let chosen = rx.recv().map_err(|_| "تعذر فتح نافذة الحفظ".to_string())?;
    let dest = match chosen {
        Some(p) => p
            .as_path()
            .ok_or_else(|| "المسار المختار غير صالح".to_string())?
            .to_path_buf(),
        None => return Err("تم إلغاء الحفظ".to_string()),
    };
    std::fs::copy(&db_path, &dest).map_err(|e| format!("تعذر نسخ قاعدة البيانات: {e}"))?;
    Ok(dest.to_string_lossy().to_string())
}

/// حذف كل البيانات (أصناف، عملاء، فواتير، سدادات) والبدء من جديد — يحتفظ باسم المحل.
#[tauri::command]
fn clear_demo_data(state: State<DbState>) -> Result<(), String> {
    let conn = state.conn.lock().unwrap();
    conn.execute_batch(
        "DELETE FROM sale_items; DELETE FROM sales; \
         DELETE FROM purchase_items; DELETE FROM purchases; \
         DELETE FROM payments; DELETE FROM supplier_payments; \
         DELETE FROM cash_movements; DELETE FROM salary_payments; \
         DELETE FROM advances; DELETE FROM attendance; \
         DELETE FROM customers; DELETE FROM suppliers; \
         DELETE FROM products; DELETE FROM employees; DELETE FROM accounts; \
         INSERT INTO accounts (name, kind, balance) VALUES ('الخزينة الرئيسية', 'cash', 0); \
         INSERT OR REPLACE INTO settings (key, value) VALUES ('demo_cleared', '1');",
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let dir = app
                .path()
                .app_data_dir()
                .expect("تعذر تحديد مجلد بيانات التطبيق");
            std::fs::create_dir_all(&dir).expect("تعذر إنشاء مجلد بيانات التطبيق");
            let db_path = dir.join("feed_trader.db");
            let conn = open_db(&db_path).expect("تعذر فتح قاعدة البيانات");
            app.manage(DbState { conn: Mutex::new(conn), path: db_path });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_shop_name,
            is_setup_done,
            complete_setup,
            set_shop_name,
            list_products,
            add_product,
            update_product,
            delete_product,
            add_stock,
            list_customers,
            add_customer,
            list_payments,
            record_payment,
            create_sale,
            list_sales,
            list_suppliers,
            add_supplier,
            list_supplier_payments,
            record_supplier_payment,
            create_purchase,
            list_purchases,
            list_accounts,
            add_account,
            list_cash_movements,
            record_expense,
            record_revenue,
            report_sales,
            report_inventory,
            report_debts,
            report_cash,
            report_monthly,
            list_employees,
            add_employee,
            list_attendance,
            record_attendance,
            list_advances,
            record_advance,
            list_salary_payments,
            record_salary_payment,
            get_db_path,
            backup_database,
            clear_demo_data
        ])
        .run(tauri::generate_context!())
        .expect("خطأ أثناء تشغيل برنامج تاجر العلف");
}
