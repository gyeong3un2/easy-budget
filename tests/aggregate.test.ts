import { describe, it, expect } from "vitest";
import { monthlyTotal, topCategories, incomeRatio } from "../src/lib/aggregate";
import { Transaction } from "../src/types";

const tx = (date: string, amount: number, category: string): Transaction => ({
  ledgerId: 1, amount, category, date, description: "", rawText: "", createdAt: 0, includesMe: true, participantMemberIds: [],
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
});
