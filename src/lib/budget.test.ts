import { describe, test, expect } from "vitest";
import {
  budgetForMonth,
  budgetStatus,
  pacePosition,
  projectedTotal,
  dailyAllowance,
} from "./budget";
import { Budget } from "../types";

const budgets: Budget[] = [
  { amount: 300000, effectiveFrom: "2026-03" },
  { amount: 500000, effectiveFrom: "2026-04" },
];

describe("budgetForMonth", () => {
  test("effectiveFrom 이하 중 가장 최근 예산", () => {
    expect(budgetForMonth(budgets, 2026, 3)).toBe(300000);
    expect(budgetForMonth(budgets, 2026, 5)).toBe(500000); // 4월 값 유지
  });
  test("effectiveFrom == 조회월(경계)", () => {
    expect(budgetForMonth(budgets, 2026, 4)).toBe(500000);
  });
  test("최초 예산 이전 달이면 null", () => {
    expect(budgetForMonth(budgets, 2026, 2)).toBeNull();
  });
  test("예산 없음이면 null", () => {
    expect(budgetForMonth([], 2026, 4)).toBeNull();
  });
  test("월 두 자리 zero-pad 비교(10월 vs 2월)", () => {
    const b: Budget[] = [{ amount: 100, effectiveFrom: "2026-02" }];
    expect(budgetForMonth(b, 2026, 10)).toBe(100);
  });
  test("입력 순서가 뒤섞여도 최신 예산 선택", () => {
    const unsorted: Budget[] = [
      { amount: 500000, effectiveFrom: "2026-04" },
      { amount: 300000, effectiveFrom: "2026-03" },
    ];
    expect(budgetForMonth(unsorted, 2026, 5)).toBe(500000);
    expect(budgetForMonth(unsorted, 2026, 3)).toBe(300000);
  });
});

describe("budgetStatus", () => {
  test("초과: spent >= budget", () => {
    expect(budgetStatus(1000000, 1000000, 80)).toBe("over");
    expect(budgetStatus(1200000, 1000000, 80)).toBe("over");
  });
  test("주의: warnPct 도달, 아직 초과 아님", () => {
    expect(budgetStatus(800000, 1000000, 80)).toBe("warn"); // 정확히 80%
    expect(budgetStatus(999999, 1000000, 80)).toBe("warn");
  });
  test("여유: warnPct 미만", () => {
    expect(budgetStatus(799999, 1000000, 80)).toBe("ok");
  });
});

describe("pacePosition", () => {
  test("현재 달이면 경과 비율(day/daysInMonth)", () => {
    const today = new Date(2026, 6, 24); // 7월 24일 (month는 0-index)
    expect(pacePosition(2026, 7, today)).toBeCloseTo(24 / 31, 5);
  });
  test("다른 달이면 null", () => {
    const today = new Date(2026, 6, 24);
    expect(pacePosition(2026, 6, today)).toBeNull();
    expect(pacePosition(2026, 8, today)).toBeNull();
  });
  test("말일이면 pace = 1", () => {
    expect(pacePosition(2026, 7, new Date(2026, 6, 31))).toBeCloseTo(1, 5);
  });
});

describe("projectedTotal", () => {
  test("현재 달: spent / 경과비율", () => {
    const today = new Date(2026, 6, 24);
    const proj = projectedTotal(620000, 2026, 7, today)!;
    expect(proj).toBe(Math.round(620000 / (24 / 31)));
  });
  test("다른 달이면 null", () => {
    const today = new Date(2026, 6, 24);
    expect(projectedTotal(620000, 2026, 6, today)).toBeNull();
  });
});

describe("dailyAllowance", () => {
  test("현재 달: 남은예산 / 남은일수(오늘 포함)", () => {
    const today = new Date(2026, 6, 24); // 7월 24일, 남은일수 = 31-24+1 = 8
    expect(dailyAllowance(930000, 1500000, 2026, 7, today)).toBe(Math.round(570000 / 8));
  });
  test("초과 상태면 0", () => {
    const today = new Date(2026, 6, 24);
    expect(dailyAllowance(1600000, 1500000, 2026, 7, today)).toBe(0);
  });
  test("다른 달이면 null", () => {
    const today = new Date(2026, 6, 24);
    expect(dailyAllowance(930000, 1500000, 2026, 8, today)).toBeNull();
  });
  test("말일이면 남은일수 1로 계산", () => {
    expect(dailyAllowance(1400000, 1500000, 2026, 7, new Date(2026, 6, 31))).toBe(100000);
  });
});
