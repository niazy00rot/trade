import type { Unit } from "../types";

// الشيكارة = 50 كجم، الطن = 1000 كجم — المخزون يتخزن بالكيلوجرام دائمًا.
export const UNIT_FACTOR: Record<Unit, number> = {
  kg: 1,
  ton: 1000,
  sack: 50,
};

export const UNIT_LABEL: Record<Unit, string> = {
  kg: "كيلو",
  ton: "طن",
  sack: "شيكارة",
};

export const UNITS: Unit[] = ["kg", "ton", "sack"];

/** سعر الوحدة الواحدة من سعر الكيلو */
export function pricePerUnit(sellPriceKg: number, unit: Unit): number {
  return sellPriceKg * UNIT_FACTOR[unit];
}

/** تنسيق المبالغ بالجنيه */
export function formatMoney(n: number): string {
  const v = Math.round(n * 100) / 100;
  return `${v.toLocaleString("en-US", { maximumFractionDigits: 2 })} ج.م`;
}

/** تنسيق الكميات (كيلو) بدون أصفار زائدة */
export function formatKg(n: number): string {
  const v = Math.round(n * 100) / 100;
  return `${v.toLocaleString("en-US", { maximumFractionDigits: 2 })} كجم`;
}

/** تنسيق الكمية بوحدتها */
export function formatQty(qty: number, unit: Unit): string {
  const v = Math.round(qty * 100) / 100;
  return `${v.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${UNIT_LABEL[unit]}`;
}

/** عرض مختصر للتاريخ */
export function formatDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso.replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ar-EG", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
