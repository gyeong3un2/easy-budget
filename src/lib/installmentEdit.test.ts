import { describe, test, expect, afterEach } from "vitest";
import { installmentEditNotices, installmentMonthTotal, installmentTotal, nextMonthStart, planInstallmentEdit } from "./installments";
import { Installment, Transaction } from "../types";

const cur: Installment = { id: "I1", ledgerId: "L1", name: "냉장고", monthlyAmount: 10000, months: 5, startDate: "2026-09-10", category: "가전", cardId: "C1" };
const recs = [1, 2, 3, 4].map((s) => ({ amount: 10000, installmentSeq: s }));
const form = { name: "냉장고", total: 50000, months: 5, startDate: "2026-09-10", category: "가전", cardId: "C1" };
const opts = { amountTouched: false, amountScope: "remaining", cardScope: "remaining" } as const;

describe("planInstallmentEdit", () => {
  test("금액을 안 건드리면 월 금액 유지(반올림 차이로 재계산하지 않음)", () => {
    const p = planInstallmentEdit({ ...cur, monthlyAmount: 33333, months: 3 }, [], { ...form, months: 3, total: 99999 }, opts);
    expect(p.monthly).toBe(33333);
  });
  test("남은 회차만: (새 총액 - 기록 합계) / 남은 회차, 총액은 실제 합계", () => {
    const p = planInstallmentEdit(cur, recs, { ...form, total: 60000 }, { ...opts, amountTouched: true });
    expect(p).toMatchObject({ monthly: 20000, amountAll: false, remaining: 1 });
    expect(installmentTotal({ ...cur, monthlyAmount: p.monthly }, recs)).toBe(60000);
    expect(installmentEditNotices(p)).toEqual([]);
  });
  test("기록 합계 이하 총액은 막는다", () => {
    expect(planInstallmentEdit(cur, recs, { ...form, total: 40000 }, { ...opts, amountTouched: true }).error).toMatch(/40,000원/);
  });
  test("지난 기록까지: 총액 / 개월", () => {
    const p = planInstallmentEdit(cur, recs, { ...form, total: 60000 }, { ...opts, amountTouched: true, amountScope: "all" });
    expect(p).toMatchObject({ monthly: 12000, amountAll: true });
    expect(installmentEditNotices(p)).toHaveLength(1);
  });
  test("개월 수 감소: 전부 재계산 + 지워질 건수·합계 안내", () => {
    const p = planInstallmentEdit(cur, recs, { ...form, months: 2 }, opts);
    expect(p).toMatchObject({ monthly: 25000, amountAll: true, removedCount: 2, removedSum: 20000 });
    expect(installmentEditNotices(p).join()).toMatch(/2건\(합계 20,000원\)/);
  });
  test("남은 회차가 없으면 카드·금액 모두 지난 기록에 적용", () => {
    const p = planInstallmentEdit({ ...cur, months: 4 }, recs, { ...form, months: 4, total: 80000, cardId: "C2" }, { ...opts, amountTouched: true });
    expect(p).toMatchObject({ remaining: 0, amountAll: true, cardAll: true, monthly: 20000 });
  });
  test("첫 결제일만 바꾸면 금액 유지 + 날짜 변경 안내", () => {
    const p = planInstallmentEdit(cur, recs, { ...form, startDate: "2026-11-10" }, opts);
    expect(p).toMatchObject({ monthly: 10000, amountAll: false, removedCount: 0 });
    expect(installmentEditNotices(p).join()).toMatch(/날짜/);
  });
});

test("이번 달 할부 합계는 기록된 금액 우선", () => {
  const txs = [{ installmentId: "I1", installmentSeq: 4, amount: 7000 }] as Transaction[];
  expect(installmentMonthTotal([cur], txs, 2026, 12)).toBe(7000);
  expect(installmentMonthTotal([cur], txs, 2027, 1)).toBe(10000);
  expect(installmentMonthTotal([cur], txs, 2027, 2)).toBe(0);
});

describe("nextMonthStart: 기기 현지 시각의 월 기준", () => {
  const tz = process.env.TZ;
  afterEach(() => { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; });
  test.each([
    ["Asia/Seoul", "2026-12-31T14:59:59Z", "2027-01-01"],          // 12/31 23:59 KST
    ["Asia/Seoul", "2026-12-31T15:00:00Z", "2027-02-01"],          // 1/1 00:00 KST (UTC로는 아직 12월)
    ["America/Los_Angeles", "2027-01-01T07:59:59Z", "2027-01-01"], // 12/31 23:59 PST (UTC로는 이미 1월)
    ["Asia/Seoul", "2027-01-31T03:00:00Z", "2027-02-01"],          // 31일 → 짧은 달을 건너뛰지 않음
  ])("%s %s → %s", (zone, at, want) => {
    process.env.TZ = zone;
    expect(nextMonthStart(new Date(at))).toBe(want);
  });
});
