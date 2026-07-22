# 월별 분석 화면 설계 (추이 + 비교 + 고정/변동 + 인사이트 + 카테고리)

작성일: 2026-07-23

## 배경 / 목표

가계부 유저가 매달 궁금해하는 것: (1) 흐름, (2) 평소 대비 많나/적나(비교), (3) 조절 가능한 돈(고정 vs 변동),
(4) 뭐가 달라졌나(인사이트), (5) 어디에 썼나(카테고리). 기존 `CategorySummary`(카테고리 요약)를
**"월별 분석"** 화면으로 확장해 이 5가지를 한 화면에 담는다.

진입: 홈 "어디서 많이 나갔나" 카드 → `/category-summary`(파일/라우트 유지, 화면 제목만 "월별 분석").
모든 데이터는 이미 로드된 `useTransactions`(원장 전체 거래)에서 클라이언트 집계 — 새 쿼리 없음.

## 화면 구성 (선택한 달 기준, 기본 = 이번 달)

1. **추이 막대** — 최근 6개월 지출 막대(div 기반, 라이브러리 없음) + 월평균 점선. 선택한 달 강조.
   막대 탭 → `selected`(연·월) 변경 → 아래 전 블록이 그 달로 갱신.
2. **총액 + 비교** — 선택 달 총지출, "지난달 ▼/▲ N%", "평균 대비 ±N%".
3. **고정 vs 변동 바** — 고정(구독·할부 태그 거래) / 변동(그 외) 금액 + 비율 바.
4. **인사이트** — 전월 대비 가장 많이 증가한 카테고리 한 줄("식비 +42,000원").
5. **카테고리별** — 선택 달 카테고리 내림차순 + 비율 막대(기존 인라인 펼침 유지, 선택 달 기준).

## 핵심 로직 (순수 함수, TDD) — `src/lib/aggregate.ts` 추가

```typescript
// 최근 n개월 지출 시계열 (endYear,endMonth 포함, 오래된→최신 순).
export function monthlyTrend(txs: Transaction[], endYear: number, endMonth: number, n: number): { year: number; month: number; total: number }[] {
  const out: { year: number; month: number; total: number }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(endYear, (endMonth - 1) - i, 1);
    const y = d.getFullYear(), m = d.getMonth() + 1;
    out.push({ year: y, month: m, total: monthlyTotal(txs, y, m) });
  }
  return out;
}

// 고정(구독·할부에서 생성된 거래) vs 변동(그 외 지출) — 태그로 분리.
export function fixedVsVariable(txs: Transaction[], year: number, month: number): { fixed: number; variable: number } {
  let fixed = 0, variable = 0;
  for (const t of txs.filter((t) => isExpense(t) && inMonth(t, year, month))) {
    if (t.installmentId || t.subscriptionId) fixed += t.amount;
    else variable += t.amount;
  }
  return { fixed, variable };
}

// 전월 대비 가장 많이 '증가'한 카테고리. 증가한 게 없으면 null.
export function biggestCategoryChange(txs: Transaction[], year: number, month: number): { category: string; delta: number } | null {
  const [py, pm] = month === 1 ? [year - 1, 12] : [year, month - 1];
  const prev = new Map(categoryBreakdown(txs, py, pm).map((c) => [c.category, c.amount]));
  let best: { category: string; delta: number } | null = null;
  for (const { category, amount } of categoryBreakdown(txs, year, month)) {
    const delta = amount - (prev.get(category) ?? 0);
    if (delta > 0 && (!best || delta > best.delta)) best = { category, delta };
  }
  return best;
}
```

(`isExpense`/`inMonth`/`monthlyTotal`/`categoryBreakdown`는 aggregate.ts에 이미 있음.)

**테스트:**
- `monthlyTrend`: n=3, 2026-07 기준 → [{5월},{6월},{7월}] 각 total, 연 경계(1월→전해 12월) 포함.
- `fixedVsVariable`: installmentId/subscriptionId 태그 거래는 fixed, 나머지는 variable, 수입 제외.
- `biggestCategoryChange`: 전월 대비 최대 증가 카테고리·delta; 증가 없으면 null; 전월 데이터 없으면 이번 달 최대.

## 화면 변경 (`src/screens/CategorySummary.tsx`)

- 제목 "월별 분석"(Header title).
- 상태 `selected: { y: number; m: number }` 기본 = 현재. 기존 "이번 달 고정" 등 now 기반 계산을 `selected` 기반으로.
- 추이 막대: `monthlyTrend(txs, curY, curM, 6)`; 각 막대 높이 = total/max*H; 선택 달 accent; 탭 → `setSelected`.
- 비교: `total = monthlyTotal(txs, sy, sm)`; prev = 전월 total; avg = trend 평균. 각 % 반올림(가드 0).
- 고정/변동: `fixedVsVariable(txs, sy, sm)` → 바 + 금액.
- 인사이트: `biggestCategoryChange(txs, sy, sm)` 있으면 배너.
- 카테고리별: `categoryBreakdown(txs, sy, sm)` (기존 인라인 펼침 로직을 selected 기준으로).
- 빈 달(지출 0): 카테고리·인사이트 숨기고 안내.

## 테스트

- 순수 함수 3종 TDD.
- 화면: 타입체크 + 빌드 + 수동(막대 탭으로 달 전환 시 전 블록 갱신, 비교/고정변동/인사이트 정확, 빈 달 처리).

## 영향 범위

- Modify: `src/lib/aggregate.ts`(+테스트), `src/screens/CategorySummary.tsx`(확장).
- 데이터/스키마 변경 없음(마이그레이션 불필요). 차트 라이브러리 없음(div 막대).

## 비목표(YAGNI)

- 월 중 진행률 기반 "이 속도면 ~예상" 프로젝션은 v1 제외.
- 수입 추이·저축률은 이번 범위 밖(지출 중심).
- 6개월보다 긴 기간 스크롤/선택은 나중.

## 오픈 이슈

없음.
