import { describe, it, expect } from "vitest";
import { cardBill } from "../src/lib/billing";
import { Card, Transaction } from "../src/types";

const credit: Card = {
  id: "1", ledgerId: "1", name: "신한", type: "credit", color: "blue", isDefault: true,
  paymentDay: 1, cycleStartDay: 15, paymentMonthOffset: 1,
};
const check: Card = {
  id: "2", ledgerId: "1", name: "체크", type: "check", color: "green", isDefault: false,
  paymentDay: 1, cycleStartDay: 1, paymentMonthOffset: 1,
};

const tx = (date: string, amount: number, settlement?: "pending" | "paid" | "prefunded"): Transaction => ({
  ledgerId: "1", amount, date, description: "", rawText: "",
  category: "기타", cardId: "1", includesMe: true, participantMemberIds: [], settlement,
});

describe("cardBill", () => {
  const today = new Date(2026, 2, 20); // 2026-03-20 (월 index 2 = 3월)

  it("체크카드는 결제예정 없음, 이번 달 사용액만", () => {
    const txs = [{ ...tx("2026-03-05", 10000), cardId: "2" }];
    const bill = cardBill(check, txs, today);
    expect(bill.nextPaymentDate).toBeNull();
    expect(bill.monthlyUsage).toBe(10000);
    expect(bill.needToDeposit).toBe(0);
  });

  it("신용카드: 다음 결제일과 창 합계 (3/15~4/14 → 5/1 결제)", () => {
    const txs = [
      tx("2026-03-16", 30000),
      tx("2026-04-10", 20000),
      tx("2026-03-10", 99000),
    ];
    const bill = cardBill(credit, txs, today);
    expect(bill.nextPaymentDate).toBe("2026-05-01");
    expect(bill.billAmount).toBe(50000);
    expect(bill.needToDeposit).toBe(50000);
  });

  it("바로결제(paid)는 결제예정액에서 제외, 선입금은 더 넣을 돈에서만 제외", () => {
    const txs = [
      tx("2026-03-16", 30000, "pending"),
      tx("2026-03-20", 20000, "prefunded"),
      tx("2026-03-25", 10000, "paid"),
    ];
    const bill = cardBill(credit, txs, today);
    expect(bill.billAmount).toBe(50000);
    expect(bill.needToDeposit).toBe(30000);
  });

  it("monthlyUsage는 달력 기준 카드별 합계", () => {
    const txs = [tx("2026-03-01", 1000), tx("2026-03-31", 2000), tx("2026-02-28", 9000)];
    expect(cardBill(credit, txs, today).monthlyUsage).toBe(3000);
  });
});
