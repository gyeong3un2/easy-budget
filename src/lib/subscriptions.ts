import { Subscription } from "../types";

// (year,month)에 이 항목이 청구되는가? startDate에서 intervalMonths씩 더한 달 중 하나면 true.
export function chargedInMonth(sub: Subscription, year: number, month: number): boolean {
  // 구 스키마(startDate/intervalMonths 없는 레거시 행)는 크래시 대신 청구 없음으로 처리.
  if (!sub.startDate || !sub.intervalMonths) return false;
  const [sy, sm] = sub.startDate.split("-").map(Number);
  const diff = (year - sy) * 12 + (month - sm);
  return diff >= 0 && diff % sub.intervalMonths === 0;
}

// 이번 달 실제 청구되는 고정 지출 합계.
export function fixedTotalForMonth(subs: Subscription[], year: number, month: number): number {
  return subs.filter((s) => chargedInMonth(s, year, month)).reduce((a, s) => a + s.amount, 0);
}

// 주기 라벨.
export function intervalLabel(sub: Subscription): string {
  if (sub.intervalMonths === 1) return "매월";
  if (sub.intervalMonths === 12) return "매년";
  return `${sub.intervalMonths}개월마다`;
}

// 결제 시점 라벨: 매월 D일 / 매년 M월 D일 / N개월마다 · D일.
export function subscriptionScheduleLabel(intervalMonths: number, startDate: string): string {
  const [, m, d] = startDate.split("-").map(Number);
  if (intervalMonths === 1) return `매월 ${d}일`;
  if (intervalMonths === 12) return `매년 ${m}월 ${d}일`;
  return `${intervalMonths}개월마다 · ${d}일`;
}

// (year,month)의 청구일: 시작일의 '일'을 그 달에 적용(월말 초과 시 말일 클램프).
export function subscriptionChargeDate(startDate: string, year: number, month: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const d = Number(startDate.split("-")[2]);
  const lastDay = new Date(year, month, 0).getDate();
  return `${year}-${pad(month)}-${pad(Math.min(d, lastDay))}`;
}
