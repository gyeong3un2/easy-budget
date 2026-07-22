import { describe, it, expect } from "vitest";
import { monthlyTotal, topCategories, categoryBreakdown, monthlyTrend, fixedVsVariable, biggestCategoryChange, topNWithRest, incomeRatio, monthlyIncomeSum, dayTotals } from "../src/lib/aggregate";
import { Transaction } from "../src/types";

const tx = (date: string, amount: number, category: string): Transaction => ({
  ledgerId: "1", amount, category, date, description: "", rawText: "", participantMemberIds: [],
});

const data: Transaction[] = [
  tx("2026-07-05", 240000, "식비"),
  tx("2026-07-10", 82000, "카페/간식"),
  tx("2026-07-12", 61000, "쇼핑"),
  tx("2026-06-05", 100000, "식비"),
];

describe("aggregate", () => {
  it("monthlyTotal: 해당 월 합계", () => {
    expect(monthlyTotal(data, 2026, 7)).toBe(383000);
  });
  it("monthlyTotal: 6월", () => {
    expect(monthlyTotal(data, 2026, 6)).toBe(100000);
  });
  it("topCategories: 금액 내림차순 상위 N", () => {
    const top = topCategories(data, 2026, 7, 2);
    expect(top).toEqual([
      { category: "식비", amount: 240000 },
      { category: "카페/간식", amount: 82000 },
    ]);
  });
  it("incomeRatio: 지출/수입 백분율 반올림", () => {
    expect(incomeRatio(383000, 2000000)).toBe(19);
  });
  it("incomeRatio: 수입 0이면 0", () => {
    expect(incomeRatio(383000, 0)).toBe(0);
  });

  it("monthlyTotal은 수입(income)을 제외한다", () => {
    const mixed: Transaction[] = [
      ...data,
      { ...tx("2026-07-25", 3000000, "수입"), kind: "income" },
    ];
    expect(monthlyTotal(mixed, 2026, 7)).toBe(383000);
  });

  it("monthlyIncomeSum: 그 달 수입 기록 합계", () => {
    const mixed: Transaction[] = [
      { ...tx("2026-07-25", 3000000, "수입"), kind: "income" },
      { ...tx("2026-07-12", 200000, "수입"), kind: "income" },
      { ...tx("2026-06-25", 999999, "수입"), kind: "income" },
      tx("2026-07-05", 240000, "식비"),
    ];
    expect(monthlyIncomeSum(mixed, 2026, 7)).toBe(3200000);
  });

  it("dayTotals: 날짜별 지출·수입 합계", () => {
    const mixed: Transaction[] = [
      tx("2026-07-20", 5000, "카페/간식"),
      tx("2026-07-20", 12000, "교통"),
      { ...tx("2026-07-25", 3000000, "수입"), kind: "income" },
    ];
    const totals = dayTotals(mixed, 2026, 7);
    expect(totals[20]).toEqual({ expense: 17000, income: 0 });
    expect(totals[25]).toEqual({ expense: 0, income: 3000000 });
    expect(totals[1]).toBeUndefined();
  });

  it("categoryBreakdown: 그 달 카테고리별 합계를 금액 내림차순으로", () => {
    expect(categoryBreakdown(data, 2026, 7)).toEqual([
      { category: "식비", amount: 240000 },
      { category: "카페/간식", amount: 82000 },
      { category: "쇼핑", amount: 61000 },
    ]);
  });

  it("categoryBreakdown: 다른 달 거래 제외", () => {
    expect(categoryBreakdown(data, 2026, 6)).toEqual([{ category: "식비", amount: 100000 }]);
  });

  it("categoryBreakdown: 수입 제외", () => {
    const mixed: Transaction[] = [
      tx("2026-07-05", 240000, "식비"),
      { ...tx("2026-07-25", 3000000, "수입"), kind: "income" },
    ];
    expect(categoryBreakdown(mixed, 2026, 7)).toEqual([{ category: "식비", amount: 240000 }]);
  });

  it("categoryBreakdown: 기록 없으면 빈 배열", () => {
    expect(categoryBreakdown([], 2026, 7)).toEqual([]);
  });

  it("monthlyTrend: 최근 n개월 시계열(연 경계 포함)", () => {
    const t = monthlyTrend(data, 2026, 7, 3);
    expect(t.map((x) => [x.year, x.month, x.total])).toEqual([
      [2026, 5, 0], [2026, 6, 100000], [2026, 7, 383000],
    ]);
  });

  it("fixedVsVariable: 구독·할부 태그는 고정, 나머지는 변동, 수입 제외", () => {
    const mixed: Transaction[] = [
      tx("2026-07-01", 10000, "식비"),
      { ...tx("2026-07-02", 20000, "구독"), subscriptionId: "s1" },
      { ...tx("2026-07-03", 30000, "할부"), installmentId: "i1" },
      { ...tx("2026-07-25", 999, "수입"), kind: "income" },
    ];
    expect(fixedVsVariable(mixed, 2026, 7)).toEqual({ fixed: 50000, variable: 10000 });
  });

  it("biggestCategoryChange: 전월 대비 최대 증가", () => {
    const d: Transaction[] = [
      tx("2026-06-05", 100000, "식비"),
      tx("2026-07-05", 150000, "식비"),
      tx("2026-07-06", 20000, "교통"),
    ];
    expect(biggestCategoryChange(d, 2026, 7)).toEqual({ category: "식비", delta: 50000 });
  });

  it("biggestCategoryChange: 증가 없으면 null", () => {
    const d: Transaction[] = [tx("2026-06-05", 100000, "식비"), tx("2026-07-05", 50000, "식비")];
    expect(biggestCategoryChange(d, 2026, 7)).toBeNull();
  });

  it("topNWithRest: 상위 n + 기타", () => {
    const b = [{ category: "a", amount: 50 }, { category: "b", amount: 30 }, { category: "c", amount: 20 }, { category: "d", amount: 10 }];
    expect(topNWithRest(b, 2)).toEqual([{ category: "a", amount: 50 }, { category: "b", amount: 30 }, { category: "기타", amount: 30 }]);
    expect(topNWithRest(b, 10)).toEqual(b);
  });
});
