import { Ledger, Category } from "../types";

// 실행 시 열 가계부: 기본 유효→기본, 아니면 현재→현재, 아니면 첫 번째, 없으면 null.
export function pickLedgerId(ledgers: Ledger[], currentId: string | null, defaultId: string | null): string | null {
  if (ledgers.length === 0) return null;
  const has = (id: string | null) => !!id && ledgers.some((l) => l.id === id);
  if (has(defaultId)) return defaultId!;
  if (has(currentId)) return currentId!;
  return ledgers[0].id!;
}

// 저장된 순서(orderIds)대로 정렬. orderIds에 없는 항목은 원래 순서로 뒤에 붙인다.
export function orderLedgers(ledgers: Ledger[], orderIds: string[]): Ledger[] {
  const rank = new Map(orderIds.map((id, i) => [id, i]));
  const known = ledgers.filter((l) => rank.has(l.id!)).sort((a, b) => rank.get(a.id!)! - rank.get(b.id!)!);
  const rest = ledgers.filter((l) => !rank.has(l.id!));
  return [...known, ...rest];
}

// 카테고리도 동일 규칙으로 정렬(저장된 순서 우선, 나머지는 뒤에).
export function orderCategories(cats: Category[], orderIds: string[]): Category[] {
  const rank = new Map(orderIds.map((id, i) => [id, i]));
  const known = cats.filter((c) => rank.has(c.id!)).sort((a, b) => rank.get(a.id!)! - rank.get(b.id!)!);
  const rest = cats.filter((c) => !rank.has(c.id!));
  return [...known, ...rest];
}
