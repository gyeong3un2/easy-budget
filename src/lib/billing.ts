import { Card, Transaction } from "../types";

export interface CardBill {
  monthlyUsage: number;
  nextPaymentDate: string | null;
  billAmount: number;    // 건별: pending + prefunded(paid 제외) / 금액: 창 전체 합
  needToDeposit: number; // 건별: pending 합 / 금액: max(0, billAmount - deposited)
  items: Transaction[];  // 이번 청구 창에 속한 거래(신용카드만, 결제일 기준 정렬 아님)
  deposited: number;     // 금액 정산 모드에서 이번 회차에 넣어둔 금액(회차 무효면 0)
  cycleKey: string | null; // 이번 결제 회차 키(=결제일 ISO). 금액 정산 저장에 사용.
}

// 결제일이 임박(withinDays 이내)하고 아직 통장에 넣을 돈이 남은 신용카드 알림.
export interface CardAlert { card: Card; bill: CardBill; daysLeft: number; }
export function upcomingCardAlerts(cards: Card[], allTxs: Transaction[], today: Date, withinDays = 3): CardAlert[] {
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const alerts: CardAlert[] = [];
  for (const c of cards) {
    if (c.type !== "credit") continue;
    const bill = cardBill(c, allTxs, today);
    if (!bill.nextPaymentDate || bill.needToDeposit <= 0) continue;
    const pay = parse(bill.nextPaymentDate);
    const days = Math.round((new Date(pay.getFullYear(), pay.getMonth(), pay.getDate()).getTime() - t0) / 86400000);
    if (days >= 0 && days <= withinDays) alerts.push({ card: c, bill, daysLeft: days });
  }
  return alerts;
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
    return { monthlyUsage, nextPaymentDate: null, billAmount: 0, needToDeposit: 0, items: [], deposited: 0, cycleKey: null };
  }

  // 오늘이 속한 사용기간 창 = 지금 쌓이는 청구서. 그 창의 결제일이 "다음 결제예정".
  const candidates = [-1, 0, 1].map((off) =>
    windowFor(today.getFullYear(), today.getMonth() + off, card),
  );
  const current = candidates.find(
    (w) => today.getTime() >= w.start.getTime() && today.getTime() <= w.end.getTime(),
  );

  if (!current) return { monthlyUsage, nextPaymentDate: null, billAmount: 0, needToDeposit: 0, items: [], deposited: 0, cycleKey: null };

  const inWindow = txs.filter((t) => {
    const d = parse(t.date);
    return d.getTime() >= current.start.getTime() && d.getTime() <= current.end.getTime();
  });
  const cycleKey = iso(current.paymentDate);

  if (card.settleMode === "amount") {
    // 금액 정산: 건별 상태 대신 창 전체 합에서 이번 회차에 넣어둔 금액을 뺀 나머지.
    const billAmount = inWindow.reduce((s, t) => s + t.amount, 0);
    const deposited = card.prepaidCycle === cycleKey ? (card.prepaidAmount ?? 0) : 0;
    const needToDeposit = Math.max(0, billAmount - deposited);
    return { monthlyUsage, nextPaymentDate: cycleKey, billAmount, needToDeposit, items: inWindow, deposited, cycleKey };
  }

  const billAmount = inWindow
    .filter((t) => t.settlement !== "paid")
    .reduce((s, t) => s + t.amount, 0);
  const needToDeposit = inWindow
    .filter((t) => (t.settlement ?? "pending") === "pending")
    .reduce((s, t) => s + t.amount, 0);

  return { monthlyUsage, nextPaymentDate: cycleKey, billAmount, needToDeposit, items: inWindow, deposited: 0, cycleKey };
}
