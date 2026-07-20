import { Card, Transaction } from "../types";

export interface CardBill {
  monthlyUsage: number;
  nextPaymentDate: string | null;
  billAmount: number;    // pending + prefunded (paid 제외)
  needToDeposit: number; // pending 만
}

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function clampDay(year: number, monthIdx: number, day: number): Date {
  const last = new Date(year, monthIdx + 1, 0).getDate();
  return new Date(year, monthIdx, Math.min(day, last));
}
function parse(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// cycleStartDay로 시작하는 창: [start(month), start(nextMonth)-1일]
function windowFor(year: number, monthIdx: number, card: Card): { start: Date; end: Date; paymentDate: Date } {
  const start = clampDay(year, monthIdx, card.cycleStartDay);
  const nextStart = clampDay(year, monthIdx + 1, card.cycleStartDay);
  const end = new Date(nextStart.getFullYear(), nextStart.getMonth(), nextStart.getDate() - 1);
  const paymentDate = clampDay(end.getFullYear(), end.getMonth() + card.paymentMonthOffset, card.paymentDay);
  return { start, end, paymentDate };
}

export function cardBill(card: Card, allTxs: Transaction[], today: Date): CardBill {
  const txs = allTxs.filter((t) => t.cardId === card.id);

  const monthlyUsage = txs
    .filter((t) => {
      const d = parse(t.date);
      return d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth();
    })
    .reduce((s, t) => s + t.amount, 0);

  if (card.type === "check") {
    return { monthlyUsage, nextPaymentDate: null, billAmount: 0, needToDeposit: 0 };
  }

  // 오늘이 속한 사용기간 창 = 지금 쌓이는 청구서. 그 창의 결제일이 "다음 결제예정".
  const candidates = [-1, 0, 1].map((off) =>
    windowFor(today.getFullYear(), today.getMonth() + off, card),
  );
  const current = candidates.find(
    (w) => today.getTime() >= w.start.getTime() && today.getTime() <= w.end.getTime(),
  );

  if (!current) return { monthlyUsage, nextPaymentDate: null, billAmount: 0, needToDeposit: 0 };

  const inWindow = txs.filter((t) => {
    const d = parse(t.date);
    return d.getTime() >= current.start.getTime() && d.getTime() <= current.end.getTime();
  });
  const billAmount = inWindow
    .filter((t) => t.settlement !== "paid")
    .reduce((s, t) => s + t.amount, 0);
  const needToDeposit = inWindow
    .filter((t) => (t.settlement ?? "pending") === "pending")
    .reduce((s, t) => s + t.amount, 0);

  return { monthlyUsage, nextPaymentDate: iso(current.paymentDate), billAmount, needToDeposit };
}
