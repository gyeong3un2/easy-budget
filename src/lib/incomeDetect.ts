import { IncomeKeyword } from "../types";

// 설명 텍스트에 수입 키워드가 포함되면 수입으로 감지. categorize와 동일 스타일.
export function detectIncome(description: string, keywords: IncomeKeyword[]): boolean {
  const text = description.toLowerCase();
  return keywords.some((k) => k.keyword && text.includes(k.keyword.toLowerCase()));
}
