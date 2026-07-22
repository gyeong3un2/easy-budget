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

// 최근 n개월 지출 시계열 (endYear,endMonth 포함, 오래된→최신 순).
export function monthlyTrend(txs: Transaction[], endYear: number, endMonth: number, n: number): { year: number; month: number; total: number }[] {
  const out: { year: number; month: number; total: number }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(endYear, (endMonth - 1) - i, 1);
    const y = d.getFullYear(), m = d.getMonth() + 1;
    out.push({ year: y, month: m, total: monthlyTotal(txs, y, m) });
  }
  return out;
}

// 고정(구독·할부에서 생성된 거래) vs 변동(그 외 지출) — 태그로 분리.
export function fixedVsVariable(txs: Transaction[], year: number, month: number): { fixed: number; variable: number } {
  let fixed = 0, variable = 0;
  for (const t of txs.filter((t) => isExpense(t) && inMonth(t, year, month))) {
    if (t.installmentId || t.subscriptionId) fixed += t.amount;
    else variable += t.amount;
  }
  return { fixed, variable };
}

// 전월 대비 가장 많이 '증가'한 카테고리. 증가한 게 없으면 null.
// 상위 n개 + 나머지를 '기타'로 묶음(나머지 합이 0보다 클 때). 도넛/범례용.
export function topNWithRest(breakdown: { category: string; amount: number }[], n: number): { category: string; amount: number }[] {
  if (breakdown.length <= n) return breakdown;
  const top = breakdown.slice(0, n);
  const rest = breakdown.slice(n).reduce((s, c) => s + c.amount, 0);
  return rest > 0 ? [...top, { category: "기타", amount: rest }] : top;
}

export function biggestCategoryChange(txs: Transaction[], year: number, month: number): { category: string; delta: number } | null {
  const [py, pm] = month === 1 ? [year - 1, 12] : [year, month - 1];
  const prev = new Map(categoryBreakdown(txs, py, pm).map((c) => [c.category, c.amount]));
  let best: { category: string; delta: number } | null = null;
  for (const { category, amount } of categoryBreakdown(txs, year, month)) {
    const delta = amount - (prev.get(category) ?? 0);
    if (delta > 0 && (!best || delta > best.delta)) best = { category, delta };
  }
  return best;
}
