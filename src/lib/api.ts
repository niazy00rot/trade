// طبقة استدعاء أوامر Tauri — الواجهة لا تصل لقاعدة البيانات مباشرة أبدًا.
import { invoke } from "@tauri-apps/api/core";
import type {
  Account,
  Advance,
  AttendanceRecord,
  CashMovement,
  CashReport,
  Customer,
  DebtsReport,
  Employee,
  InventoryReport,
  MonthlyRow,
  Payment,
  Product,
  Purchase,
  SalaryPayment,
  Sale,
  SaleItemInput,
  SalesReport,
  Supplier,
  SupplierPayment,
} from "../types";

export const api = {
  getShopName: () => invoke<string>("get_shop_name"),
  isSetupDone: () => invoke<boolean>("is_setup_done"),
  completeSetup: (shopName: string) =>
    invoke<void>("complete_setup", { shopName }),
  setShopName: (shopName: string) =>
    invoke<void>("set_shop_name", { shopName }),

  listProducts: () => invoke<Product[]>("list_products"),
  addProduct: (p: {
    name: string;
    buyPriceKg: number;
    sellPriceKg: number;
    stockKg: number;
    minStockKg: number;
  }) => invoke<Product>("add_product", p),
  updateProduct: (p: {
    id: number;
    name: string;
    buyPriceKg: number;
    sellPriceKg: number;
    minStockKg: number;
  }) => invoke<Product>("update_product", p),
  deleteProduct: (id: number) => invoke<void>("delete_product", { id }),
  addStock: (productId: number, qtyKg: number) =>
    invoke<Product>("add_stock", { productId, qtyKg }),

  listCustomers: () => invoke<Customer[]>("list_customers"),
  addCustomer: (name: string, phone: string) =>
    invoke<Customer>("add_customer", { name, phone }),
  listPayments: (customerId: number) =>
    invoke<Payment[]>("list_payments", { customerId }),
  recordPayment: (customerId: number, amount: number) =>
    invoke<Customer>("record_payment", { customerId, amount }),

  createSale: (
    customerId: number | null,
    paymentType: "cash" | "credit",
    items: SaleItemInput[],
  ) =>
    invoke<Sale>("create_sale", {
      customerId,
      paymentType,
      items,
    }),
  listSales: (limit: number) => invoke<Sale[]>("list_sales", { limit }),

  listSuppliers: () => invoke<Supplier[]>("list_suppliers"),
  addSupplier: (name: string, phone: string) =>
    invoke<Supplier>("add_supplier", { name, phone }),
  listSupplierPayments: (supplierId: number) =>
    invoke<SupplierPayment[]>("list_supplier_payments", { supplierId }),
  recordSupplierPayment: (supplierId: number, amount: number) =>
    invoke<Supplier>("record_supplier_payment", { supplierId, amount }),
  createPurchase: (
    supplierId: number | null,
    paymentType: "cash" | "credit",
    items: SaleItemInput[],
  ) =>
    invoke<Purchase>("create_purchase", {
      supplierId,
      paymentType,
      items,
    }),
  listPurchases: (limit: number) =>
    invoke<Purchase[]>("list_purchases", { limit }),

  listAccounts: () => invoke<Account[]>("list_accounts"),
  addAccount: (name: string, kind: "cash" | "bank", openingBalance: number) =>
    invoke<Account>("add_account", { name, kind, openingBalance }),
  listCashMovements: (accountId: number | null, limit: number) =>
    invoke<CashMovement[]>("list_cash_movements", { accountId, limit }),
  recordExpense: (
    accountId: number,
    category: string,
    amount: number,
    note: string,
  ) => invoke<void>("record_expense", { accountId, category, amount, note }),
  recordRevenue: (
    accountId: number,
    category: string,
    amount: number,
    note: string,
  ) => invoke<void>("record_revenue", { accountId, category, amount, note }),

  reportSales: (fromDate: string, toDate: string) =>
    invoke<SalesReport>("report_sales", { fromDate, toDate }),
  reportInventory: () => invoke<InventoryReport>("report_inventory"),
  reportDebts: () => invoke<DebtsReport>("report_debts"),
  reportCash: (fromDate: string, toDate: string) =>
    invoke<CashReport>("report_cash", { fromDate, toDate }),
  reportMonthly: () => invoke<MonthlyRow[]>("report_monthly"),

  listEmployees: () => invoke<Employee[]>("list_employees"),
  addEmployee: (name: string, phone: string, job: string, salary: number) =>
    invoke<Employee>("add_employee", { name, phone, job, salary }),
  listAttendance: (employeeId: number, month: string) =>
    invoke<AttendanceRecord[]>("list_attendance", { employeeId, month }),
  recordAttendance: (
    employeeId: number,
    date: string,
    status: "present" | "absent" | "leave",
    checkIn: string,
    checkOut: string,
  ) =>
    invoke<AttendanceRecord>("record_attendance", {
      employeeId,
      date,
      status,
      checkIn,
      checkOut,
    }),
  listAdvances: (employeeId: number) =>
    invoke<Advance[]>("list_advances", { employeeId }),
  recordAdvance: (employeeId: number, amount: number, note: string) =>
    invoke<Advance>("record_advance", { employeeId, amount, note }),
  listSalaryPayments: (employeeId: number) =>
    invoke<SalaryPayment[]>("list_salary_payments", { employeeId }),
  recordSalaryPayment: (employeeId: number, amount: number, month: string) =>
    invoke<SalaryPayment>("record_salary_payment", {
      employeeId,
      amount,
      month,
    }),

  getDbPath: () => invoke<string>("get_db_path"),
  backupDatabase: () => invoke<string>("backup_database"),
  clearDemoData: () => invoke<void>("clear_demo_data"),
};
