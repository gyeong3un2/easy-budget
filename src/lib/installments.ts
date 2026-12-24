import { Installment, Transaction } from "../types";


const pad = (n: number) => String(n).padStart(2, "0");

// seq번째 납입일: 시작월 + (seq-1)개월. 일은 유지하되 월말 초과 시 그 달 말일로 클램프.
export function installmentChargeDate(startDate: string, seq: number): string {
  const [y, m, d] = startDate.split("-").map(Number);
  const base = new Date(y, (m - 1) + (seq - 1), 1);
  const yy = base.getFullYear(), mm = base.getMonth();
  const lastDay = new Date(yy, mm + 1, 0).getDate();
  return `${yy}-${pad(mm + 1)}-${pad(Math.min(d, lastDay))}`;
}

function elapsed(startDate: string, year: number, month: number): number {
  const [sy, sm] = startDate.split("-").map(Number);
  return (year - sy) * 12 + (month - sm);
}

// (year,month) 기준 아직 안 만든 납입 회차(1-based).
export function dueInstallmentSeqs(startDate: string, months: number, existingSeqs: number[], year: number, month: number): number[] {
  const dueCount = Math.max(0, Math.min(elapsed(startDate, year, month) + 1, months));
  const have = new Set(existingSeqs);
  const out: number[] = [];
  for (let s = 1; s <= dueCount; s++) if (!have.has(s)) out.push(s);
  return out;
}

// 현재까지 청구된 회차 수(진행률용).
export function installmentPaidCount(startDate: string, months: number, year: number, month: number): number {
  return Math.max(0, Math.min(elapsed(startDate, year, month) + 1, months));
}

// (year,month)에 이 할부가 청구되는가.
export function isInstallmentChargedIn(startDate: string, months: number, year: number, month: number): boolean {
  const e = elapsed(startDate, year, month);
  return e >= 0 && e < months;
}

// 다음 달 1일(yyyy-mm-dd). 앱의 다른 월 계산처럼 기기 현지 시각 기준. 중단 시 이 날짜부터의 회차를 지운다.
export function nextMonthStart(now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
}

export interface InstallmentForm { name: string; total: number; months: number; startDate: string; category: string; cardId?: string }
export type EditScope = "remaining" | "all"; // 남은 회차만 / 지난 기록까지
export type InstallmentRecord = Pick<Transaction, "amount" | "installmentSeq">;

const sumOf = (rs: InstallmentRecord[]) => rs.reduce((s, r) => s + r.amount, 0);
// 남은 회차 = 아직 거래가 만들어지지 않은 회차.
const remainingCount = (months: number, rs: InstallmentRecord[]) =>
  Math.max(0, months - new Set(rs.map((r) => r.installmentSeq).filter((s) => s != null && s <= months)).size);

// 실제 총액 = 기록된 회차 합계 + 남은 회차 x 월 금액.
export function installmentTotal(it: Pick<Installment, "monthlyAmount" | "months">, records: InstallmentRecord[]): number {
  return sumOf(records) + remainingCount(it.months, records) * it.monthlyAmount;
}

// (year,month)의 할부금. 그 회차가 이미 기록됐으면 기록 금액, 아니면 원본의 월 금액.
export function installmentMonthTotal(insts: Installment[], txs: Transaction[], year: number, month: number): number {
  return insts.filter((it) => isInstallmentChargedIn(it.startDate, it.months, year, month)).reduce((s, it) => {
    const seq = elapsed(it.startDate, year, month) + 1;
    return s + (txs.find((t) => t.installmentId === it.id && t.installmentSeq === seq)?.amount ?? it.monthlyAmount);
  }, 0);
}

export interface InstallmentEditPlan {
  monthly: number;            // 원본에 저장할 월 금액(= 남은 회차 금액)
  amountAll: boolean;         // 지난 기록 금액도 바꾸는가
  cardAll: boolean;           // 지난 기록 카드도 바꾸는가
  amountChanged: boolean;
  cardChanged: boolean;
  monthsChanged: boolean;
  startChanged: boolean;
  remaining: number;          // 수정 후 개월 수 기준 남은 회차 수
  recordedCount: number;
  recordedSum: number;
  removedCount: number;       // 줄어든 개월 수를 넘어 지워질 기록
  removedSum: number;
  error?: string;             // 저장을 막는 이유
}

// 할부 수정 계획. amountTouched: 사용자가 총액 칸을 고쳤는가
// (반올림 때문에 총액 != 월 금액 x 개월일 수 있어, 안 건드렸으면 금액을 다시 계산하지 않는다).
export function planInstallmentEdit(
  cur: Installment, records: InstallmentRecord[], form: InstallmentForm,
  opts: { amountTouched: boolean; amountScope: EditScope; cardScope: EditScope },
): InstallmentEditPlan {
  const recordedCount = records.length;
  const recordedSum = sumOf(records);
  const removed = records.filter((r) => (r.installmentSeq ?? 0) > form.months);
  const remaining = remainingCount(form.months, records);
  const monthsChanged = form.months !== cur.months;
  const amountChanged = opts.amountTouched;
  const cardChanged = (form.cardId ?? null) !== (cur.cardId ?? null);
  const amountAll = monthsChanged || (amountChanged && (recordedCount === 0 || remaining === 0 || opts.amountScope === "all"));
  const cardAll = cardChanged && (remaining === 0 || opts.cardScope === "all");

  let monthly = cur.monthlyAmount;
  let error: string | undefined;
  if (amountAll) monthly = Math.round(form.total / form.months);
  else if (amountChanged) {
    monthly = Math.round((form.total - recordedSum) / remaining);
    if (monthly < 1) error = `이미 기록된 금액이 ${recordedSum.toLocaleString()}원이에요. 남은 회차만 바꾸려면 총액이 그보다 커야 해요.`;
  }
  return {
    monthly, amountAll, cardAll, amountChanged, cardChanged, monthsChanged,
    startChanged: form.startDate !== cur.startDate, remaining, recordedCount, recordedSum,
    removedCount: removed.length, removedSum: sumOf(removed), error,
  };
}

// 지난 기록에 영향을 주는 변경을 저장 전에 알리는 문구. 없으면 빈 배열.
export function installmentEditNotices(p: InstallmentEditPlan): string[] {
  if (p.recordedCount === 0) return [];
  const out: string[] = [];
  if (p.monthsChanged) out.push("개월 수를 바꾸면 지난 기록의 금액도 총액 ÷ 개월 수로 바뀌어요.");
  else if (p.amountChanged && p.amountAll) out.push("지난 기록의 금액도 바뀌어요.");
  if (p.startChanged) out.push("첫 결제일을 바꾸면 지난 기록의 날짜도 바뀌어요.");
  if (p.cardAll) out.push("지난 기록의 카드도 바뀌어요.");
  if (p.removedCount > 0) out.push(`개월 수를 넘는 기록 ${p.removedCount}건(합계 ${p.removedSum.toLocaleString()}원)이 지워져요.`);
  return out;
}
