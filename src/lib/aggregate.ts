import { Transaction } from "../types";

function inMonth(t: Transaction, year: number, month: number): boolean {
  const [y, m] = t.date.split("-").map(Number);
  return y === year && m === month;
}

export function monthlyTotal(txs: Transaction[], year: number, month: number): number {
  return txs.filter((t) => inMonth(t, year, month)).reduce((s, t) => s + t.amount, 0);
}

export function topCategories(
  txs: Transaction[], year: number, month: number, n: number,
): { category: string; amount: number }[] {
  const sums = new Map<string, number>();
  for (const t of txs.filter((t) => inMonth(t, year, month))) {
    sums.set(t.category, (sums.get(t.category) ?? 0) + t.amount);
  }
  return [...sums.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, n);
}

export function incomeRatio(spent: number, income: number): number {
  if (income <= 0) return 0;
  return Math.round((spent / income) * 100);
}
