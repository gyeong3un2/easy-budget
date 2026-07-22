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
