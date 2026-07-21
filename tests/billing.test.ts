import { describe, it, expect } from "vitest";
import { cardBill, upcomingCardAlerts } from "../src/lib/billing";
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
  category: "기타", cardId: "1", participantMemberIds: [], settlement,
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

  it("items에 이번 창 거래가 담긴다", () => {
    const txs = [tx("2026-03-16", 30000), tx("2026-01-01", 5000)];
    expect(cardBill(credit, txs, today).items).toHaveLength(1);
  });
});

describe("upcomingCardAlerts", () => {
  const alertCard: Card = {
    id: "9", ledgerId: "1", name: "현대", type: "credit", color: "blue", isDefault: false,
    paymentDay: 25, cycleStartDay: 1, paymentMonthOffset: 0,
  };
  const at = (date: string, amount: number, settlement?: "pending" | "paid" | "prefunded"): Transaction =>
    ({ ...tx(date, amount, settlement), cardId: "9" });

  it("결제일 3일 이내 + 미정 금액 있으면 알림", () => {
    const alerts = upcomingCardAlerts([alertCard], [at("2026-03-10", 320000, "pending")], new Date(2026, 2, 23), 3);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].daysLeft).toBe(2);
    expect(alerts[0].bill.needToDeposit).toBe(320000);
  });

  it("전부 넣어둠이면(미정 0) 알림 없음", () => {
    expect(upcomingCardAlerts([alertCard], [at("2026-03-10", 320000, "prefunded")], new Date(2026, 2, 23), 3)).toHaveLength(0);
  });

  it("결제일이 아직 멀면 알림 없음", () => {
    expect(upcomingCardAlerts([alertCard], [at("2026-03-05", 320000, "pending")], new Date(2026, 2, 10), 3)).toHaveLength(0);
  });
});
