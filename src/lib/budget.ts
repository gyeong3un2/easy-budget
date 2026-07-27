import { Budget } from "../types";

// "YYYY-MM" 키 (zero-pad로 문자열 비교가 곧 시간순 비교가 되게).
function ym(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

// 그 달에 적용되는 예산: effectiveFrom <= 조회월 중 가장 최근. 없으면 null.
export function budgetForMonth(budgets: Budget[], year: number, month: number): number | null {
  const key = ym(year, month);
  const applicable = budgets
    .filter((b) => b.effectiveFrom <= key)
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : a.effectiveFrom > b.effectiveFrom ? -1 : 0));
  return applicable.length ? applicable[0].amount : null;
}

// 임계치 상태 (색/배너 결정).
export function budgetStatus(spent: number, budget: number, warnPct: number): "ok" | "warn" | "over" {
  if (budget <= 0) return "ok";
  if (spent >= budget) return "over";
  if (spent >= (budget * warnPct) / 100) return "warn";
  return "ok";
}

// 이번 달이 today와 같은 달일 때만 경과 비율(0~1), 그 외 null.
export function pacePosition(year: number, month: number, today: Date): number | null {
  if (today.getFullYear() !== year || today.getMonth() + 1 !== month) return null;
  const daysInMonth = new Date(year, month, 0).getDate();
  return today.getDate() / daysInMonth;
}

// 이 속도면 월말 예상액 = spent / 경과비율. 현재 달만, 그 외 null.
export function projectedTotal(spent: number, year: number, month: number, today: Date): number | null {
  const pace = pacePosition(year, month, today);
  if (pace == null || pace === 0) return null;
  return Math.round(spent / pace);
}

// 하루 허용액 = max(0, budget - spent) / 남은일수(오늘 포함). 현재 달만, 그 외 null.
export function dailyAllowance(spent: number, budget: number, year: number, month: number, today: Date): number | null {
  if (pacePosition(year, month, today) == null) return null;
  const daysInMonth = new Date(year, month, 0).getDate();
  const daysLeft = Math.max(1, daysInMonth - today.getDate() + 1);
  return Math.round(Math.max(0, budget - spent) / daysLeft);
}
