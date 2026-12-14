// الأنواع المطابقة لما يرجعه باك إند Rust
export type Unit = "kg" | "ton" | "sack";

export interface Product {
  id: number;
  name: string;
  buyPriceKg: number;
  sellPriceKg: number;
  stockKg: number;
  minStockKg: number;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  debt: number;
}

export interface Payment {
  id: number;
  customerId: number;
  amount: number;
  createdAt: string;
}

export interface SaleItem {
  id: number;
  saleId: number;
  productId: number;
  productName: string;
  unit: Unit;
  qty: number;
  qtyKg: number;
  pricePerUnit: number;
  lineTotal: number;
}

export interface Sale {
  id: number;
  customerId: number | null;
  customerName: string | null;
  total: number;
  paymentType: "cash" | "credit";
  createdAt: string;
  items: SaleItem[];
}

export interface SaleItemInput {
  productId: number;
  unit: Unit;
  qty: number;
  pricePerUnit: number;
}

export interface Supplier {
  id: number;
  name: string;
  phone: string;
  debt: number;
}

export interface PurchaseItem {
  id: number;
  purchaseId: number;
  productId: number;
  productName: string;
  unit: Unit;
  qty: number;
  qtyKg: number;
  pricePerUnit: number;
  lineTotal: number;
}

export interface Purchase {
  id: number;
  supplierId: number | null;
  supplierName: string | null;
  total: number;
  paymentType: "cash" | "credit";
  createdAt: string;
  items: PurchaseItem[];
}

export interface SupplierPayment {
  id: number;
  supplierId: number;
  amount: number;
  createdAt: string;
}

export interface Account {
  id: number;
  name: string;
  kind: "cash" | "bank";
  balance: number;
}

export interface CashMovement {
  id: number;
  accountId: number;
  accountName: string;
  kind: "in" | "out";
  category: string;
  amount: number;
  note: string;
  createdAt: string;
}

export interface Employee {
  id: number;
  name: string;
  phone: string;
  job: string;
  salary: number;
}

export interface AttendanceRecord {
  id: number;
  employeeId: number;
  date: string;
  status: "present" | "absent" | "leave";
  checkIn: string;
  checkOut: string;
}

export interface Advance {
  id: number;
  employeeId: number;
  amount: number;
  date: string;
  note: string;
  repaid: number;
}

export interface SalaryPayment {
  id: number;
  employeeId: number;
  amount: number;
  month: string;
  createdAt: string;
}

export interface SalesReport {
  count: number;
  total: number;
  cashTotal: number;
  creditTotal: number;
  profit: number;
}

export interface InventoryReportItem {
  productId: number;
  name: string;
  stockKg: number;
  valueBuy: number;
  valueSell: number;
  low: boolean;
}

export interface InventoryReport {
  items: InventoryReportItem[];
  totalBuyValue: number;
  totalSellValue: number;
  lowCount: number;
}

export interface DebtsReport {
  customers: Customer[];
  totalCustomerDebt: number;
  suppliers: Supplier[];
  totalSupplierDebt: number;
}

export interface CashReport {
  movements: CashMovement[];
  totalIn: number;
  totalOut: number;
}

export interface MonthlyRow {
  month: string;
  sales: number;
  purchases: number;
  cashIn: number;
  cashOut: number;
}
