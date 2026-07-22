import { describe, test, expect } from "vitest";
import { chargedInMonth, fixedTotalForMonth, intervalLabel, subscriptionScheduleLabel, subscriptionChargeDate } from "./subscriptions";
import { Subscription } from "../types";

const sub = (p: Partial<Subscription>): Subscription => ({
  ledgerId: "l", name: "x", amount: 1000, intervalMonths: 1, startDate: "2026-01-15", ...p,
});

describe("chargedInMonth", () => {
  test("매월: 시작 이후 모든 달 true, 시작 이전 false", () => {
    const s = sub({ intervalMonths: 1, startDate: "2026-03-10" });
    expect(chargedInMonth(s, 2026, 3)).toBe(true);
    expect(chargedInMonth(s, 2026, 4)).toBe(true);
    expect(chargedInMonth(s, 2027, 1)).toBe(true);
    expect(chargedInMonth(s, 2026, 2)).toBe(false);
  });
  test("매년: 같은 달만 true", () => {
    const s = sub({ intervalMonths: 12, startDate: "2026-03-10" });
    expect(chargedInMonth(s, 2026, 3)).toBe(true);
    expect(chargedInMonth(s, 2027, 3)).toBe(true);
    expect(chargedInMonth(s, 2026, 4)).toBe(false);
  });
  test("분기(3개월): 연 경계 넘어도 정확", () => {
    const s = sub({ intervalMonths: 3, startDate: "2026-11-05" });
    expect(chargedInMonth(s, 2026, 11)).toBe(true);
    expect(chargedInMonth(s, 2027, 2)).toBe(true);
    expect(chargedInMonth(s, 2027, 5)).toBe(true);
    expect(chargedInMonth(s, 2027, 1)).toBe(false);
  });
  test("startDate/intervalMonths 없는 레거시 행은 크래시 없이 false", () => {
    expect(chargedInMonth({ startDate: undefined } as unknown as Subscription, 2026, 7)).toBe(false);
    expect(chargedInMonth({ startDate: "2026-01-01", intervalMonths: undefined } as unknown as Subscription, 2026, 7)).toBe(false);
  });
});

describe("fixedTotalForMonth", () => {
  test("이번 달 청구되는 것만 합산", () => {
    const subs = [
      sub({ amount: 10000, intervalMonths: 1, startDate: "2026-01-01" }),
      sub({ amount: 50000, intervalMonths: 12, startDate: "2026-03-01" }),
      sub({ amount: 30000, intervalMonths: 3, startDate: "2026-01-01" }),
    ];
    expect(fixedTotalForMonth(subs, 2026, 7)).toBe(40000);
  });
  test("빈 배열 → 0", () => {
    expect(fixedTotalForMonth([], 2026, 7)).toBe(0);
  });
});

describe("intervalLabel", () => {
  test("1→매월, 12→매년, 기타→N개월마다", () => {
    expect(intervalLabel(sub({ intervalMonths: 1 }))).toBe("매월");
    expect(intervalLabel(sub({ intervalMonths: 12 }))).toBe("매년");
    expect(intervalLabel(sub({ intervalMonths: 3 }))).toBe("3개월마다");
  });
});

describe("subscriptionScheduleLabel", () => {
  test("매월은 일, 매년은 월·일, N개월은 주기·일", () => {
    expect(subscriptionScheduleLabel(1, "2026-07-17")).toBe("매월 17일");
    expect(subscriptionScheduleLabel(12, "2026-03-15")).toBe("매년 3월 15일");
    expect(subscriptionScheduleLabel(3, "2026-05-10")).toBe("3개월마다 · 10일");
  });
});

describe("subscriptionChargeDate", () => {
  test("해당 연·월 + 시작일의 일(월말 클램프)", () => {
    expect(subscriptionChargeDate("2026-05-25", 2026, 7)).toBe("2026-07-25");
    expect(subscriptionChargeDate("2026-01-31", 2026, 2)).toBe("2026-02-28");
  });
});
