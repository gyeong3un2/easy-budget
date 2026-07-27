export interface ParseResult {
  amount: number | null;
  description: string;
}

const DIGIT: Record<string, number> = { 영: 0, 공: 0, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
const SMALL: Record<string, number> = { 십: 10, 백: 100, 천: 1000 };
const BIG: Record<string, number> = { 만: 10000, 억: 100000000 };

// 숫자/한글이 섞인 금액 토큰 하나를 숫자로 변환.
// 예) 백만→1,000,000 · 천만→10,000,000 · 3만5천→35,000 · 오백만→5,000,000 · 만원→10,000
function tokenToAmount(token: string): number {
  let total = 0; // 만/억으로 확정된 누계
  let section = 0; // 현재 만/억 단위 아래에서 쌓이는 값
  let cur = 0; // 직전 숫자(한글 한 자리)
  let buf = ""; // 아라비아 숫자 버퍼 (소수·쉼표 지원)
  const flush = () => { if (buf) { cur = parseFloat(buf) || 0; buf = ""; } };
  for (const ch of token) {
    if ((ch >= "0" && ch <= "9") || ch === ".") { buf += ch; continue; }
    if (ch === ",") continue;
    if (ch in DIGIT) { flush(); cur = DIGIT[ch]; continue; }
    if (ch in SMALL) { flush(); section += (cur || 1) * SMALL[ch]; cur = 0; continue; }
    if (ch in BIG) { flush(); section += cur; total += (section || 1) * BIG[ch]; section = 0; cur = 0; continue; }
  }
  flush();
  return Math.round(total + section + cur);
}

// 금액 후보 토큰: 아라비아 숫자와 한글 수사(자리·단위)가 이어진 덩어리.
const AMOUNT_TOKEN = /[0-9.,영공일이삼사오육칠팔구십백천만억]+/g;
// 실제 금액으로 인정할 조건:
//  - 아라비아 숫자가 있거나
//  - 만/억이 있거나(만원·백만·일억 …)
//  - 한글 숫자(일~구)와 자리 단위(십/백/천/만/억)가 함께 있을 때(삼천·오백만 …).
// → '천천히'·'백화점'의 십/백/천, '삼겹살'·'육개장'의 단독 한글 숫자는 금액으로 오인하지 않는다.
const HAS_ARABIC = /[0-9]/;
const HAS_BIG = /[만억]/;
const HAS_SINO = /[영공일이삼사오육칠팔구]/;
const HAS_UNIT = /[십백천만억]/;
function isAmountToken(token: string): boolean {
  return HAS_ARABIC.test(token) || HAS_BIG.test(token) || (HAS_SINO.test(token) && HAS_UNIT.test(token));
}

export function parseExpense(input: string): ParseResult {
  const text = input.trim();

  let picked: RegExpMatchArray | null = null;
  let amount = 0;
  // 가격은 보통 문장 끝에 오므로, 유효한 토큰 중 "마지막" 것을 금액으로 쓴다.
  for (const m of text.matchAll(AMOUNT_TOKEN)) {
    if (!isAmountToken(m[0])) continue;
    const v = tokenToAmount(m[0]);
    if (v > 0) { picked = m; amount = v; }
  }
  if (!picked) return { amount: null, description: text };

  // 금액 토큰과 바로 뒤의 '원'을 제거한 나머지를 내용으로 사용
  const start = picked.index!;
  let end = start + picked[0].length;
  if (text.slice(end, end + 1) === "원") end += 1;
  const description = (text.slice(0, start) + text.slice(end)).replace(/\s+/g, " ").trim();

  return { amount, description };
}
