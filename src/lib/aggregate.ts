import { Transaction } from "../types";

function inMonth(t: Transaction, year: number, month: number): boolean {
  const [y, m] = t.date.split("-").map(Number);
  return y === year && m === month;
}
const isIncome = (t: Transaction) => t.kind === "income";
const isExpense = (t: Transaction) => t.kind !== "income";

export function monthlyTotal(txs: Transaction[], year: number, month: number): number {
  return txs.filter((t) => isExpense(t) && inMonth(t, year, month)).reduce((s, t) => s + t.amount, 0);
}

export function monthlyIncomeSum(txs: Transaction[], year: number, month: number): number {
  return txs.filter((t) => isIncome(t) && inMonth(t, year, month)).reduce((s, t) => s + t.amount, 0);
}

export function categoryBreakdown(
  txs: Transaction[], year: number, month: number,
): { category: string; amount: number }[] {
  const sums = new Map<string, number>();
  for (const t of txs.filter((t) => isExpense(t) && inMonth(t, year, month))) {
    sums.set(t.category, (sums.get(t.category) ?? 0) + t.amount);
  }
  return [...sums.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
}

export function topCategories(
  txs: Transaction[], year: number, month: number, n: number,
): { category: string; amount: number }[] {
  return categoryBreakdown(txs, year, month).slice(0, n);
}

export function dayTotals(
  txs: Transaction[], year: number, month: number,
): Record<number, { expense: number; income: number }> {
  const out: Record<number, { expense: number; income: number }> = {};
  for (const t of txs.filter((t) => inMonth(t, year, month))) {
    const day = Number(t.date.split("-")[2]);
    if (!out[day]) out[day] = { expense: 0, income: 0 };
    if (isIncome(t)) out[day].income += t.amount;
    else out[day].expense += t.amount;
  }
  return out;
}

export function incomeRatio(spent: number, income: number): number {
  if (income <= 0) return 0;
  return Math.round((spent / income) * 100);
}
