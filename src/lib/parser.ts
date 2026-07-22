export interface ParseResult {
  amount: number | null;
  description: string;
}

// 금액으로 인식할 수 있는 토큰: 'X만Y천' → 'X만' → 'X천' → 일반 숫자 순으로 매칭.
// 가격은 보통 문장 끝에 오므로, 매칭된 토큰 중 "마지막" 것을 금액으로 쓴다.
// (내용에 숫자가 섞여 있어도 뒤에 붙인 가격이 금액이 되도록)
const AMOUNT_TOKEN = /(\d+(?:\.\d+)?)만(?:(\d+)천)?|(\d+(?:\.\d+)?)천|(\d[\d,]*)/g;

export function parseExpense(input: string): ParseResult {
  const text = input.trim();
  const matches = [...text.matchAll(AMOUNT_TOKEN)];
  if (matches.length === 0) return { amount: null, description: text };

  const m = matches[matches.length - 1];
  const [token, man, manCheon, cheon, plain] = m;

  let amount: number;
  if (man !== undefined) {
    amount = Math.round(parseFloat(man) * 10000 + (manCheon ? parseInt(manCheon, 10) * 1000 : 0));
  } else if (cheon !== undefined) {
    amount = Math.round(parseFloat(cheon) * 1000);
  } else {
    amount = parseInt(plain.replace(/,/g, ""), 10);
  }

  // 금액 토큰과 바로 뒤의 '원'을 제거한 나머지를 내용으로 사용
  const start = m.index!;
  let end = start + token.length;
  if (text.slice(end, end + 1) === "원") end += 1;
  const description = (text.slice(0, start) + text.slice(end)).replace(/\s+/g, " ").trim();

  return { amount, description };
}
