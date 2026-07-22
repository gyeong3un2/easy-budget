import { describe, test, expect } from "vitest";
import { installmentChargeDate, dueInstallmentSeqs, installmentPaidCount, isInstallmentChargedIn } from "./installments";

describe("installmentChargeDate", () => {
  test("seq만큼 개월 더함", () => {
    expect(installmentChargeDate("2026-05-25", 1)).toBe("2026-05-25");
    expect(installmentChargeDate("2026-05-25", 3)).toBe("2026-07-25");
  });
  test("월말 초과 시 그 달 말일로 클램프", () => {
    expect(installmentChargeDate("2026-01-31", 2)).toBe("2026-02-28");
  });
});

describe("dueInstallmentSeqs", () => {
  test("시작 후 경과 회차 중 미생성분", () => {
    expect(dueInstallmentSeqs("2026-05-01", 12, [], 2026, 7)).toEqual([1, 2, 3]);
    expect(dueInstallmentSeqs("2026-05-01", 12, [1, 2], 2026, 7)).toEqual([3]);
  });
  test("시작 전이면 없음", () => {
    expect(dueInstallmentSeqs("2026-05-01", 12, [], 2026, 4)).toEqual([]);
  });
  test("종료 후엔 전체(미생성분)", () => {
    expect(dueInstallmentSeqs("2026-05-01", 3, [], 2028, 1)).toEqual([1, 2, 3]);
  });
});

describe("installmentPaidCount / isInstallmentChargedIn", () => {
  test("진행 회차", () => {
    expect(installmentPaidCount("2026-05-01", 12, 2026, 7)).toBe(3);
    expect(installmentPaidCount("2026-05-01", 12, 2026, 4)).toBe(0);
    expect(installmentPaidCount("2026-05-01", 3, 2028, 1)).toBe(3);
  });
  test("이번 달 청구 여부", () => {
    expect(isInstallmentChargedIn("2026-05-01", 12, 2026, 7)).toBe(true);
    expect(isInstallmentChargedIn("2026-05-01", 3, 2026, 9)).toBe(false);
    expect(isInstallmentChargedIn("2026-05-01", 3, 2026, 4)).toBe(false);
  });
});
