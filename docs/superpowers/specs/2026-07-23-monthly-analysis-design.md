# 월별 분석 화면 설계 (최종: 히어로+라인 · 인사이트 · 카테고리 도넛+목록)

작성일: 2026-07-23 (2026-07-23 개정: 디자인 확정 — A+C 하이브리드)

## 배경 / 목표

가계부 유저가 매달 궁금해하는 것(흐름·비교·뭐가 달라졌나·어디에)을 **읽기 쉬운 분석 화면**으로.
하단 네비 "분석"(`/category-summary`)에서 진입. 홈 "어디서 많이 나갔나"(`/category-month`)는 기존
막대 목록 그대로 두고, 이 화면만 새 디자인.

데이터는 이미 로드된 `useTransactions`에서 클라이언트 집계 — 새 쿼리/스키마/라이브러리 없음(SVG 직접).

## 화면 구성 (선택한 달 기준, 기본 = 이번 달)

1. **히어로 카드**
   - "N월 지출" + 큰 총액.
   - **문장형 비교**: "지난달보다 {|Δ|}원 {덜/더} 썼어요 · 평균 대비 {±}%". (지난달 데이터 없으면 비교 생략)
   - **한 줄 고정**: "이 중 구독·할부 {fixed}원 · {pct}%". (fixed>0일 때만)
   - **라인 차트**: 최근 6개월 지출 꺾은선(SVG) + 선택 달 점 강조. 아래 월 라벨은 **버튼**(탭 → 그 달 선택).
2. **인사이트 배너**(파란 소프트): 전월 대비 가장 많이 증가한 카테고리("식비 +42,000원").
3. **카테고리 도넛 + 목록**(신규 `CategoryDonutList`)
   - 상위 5개 + 기타 도넛(색상 팔레트) + "카테고리별 {total}원".
   - **전체 카테고리 목록**: 색점(상위 5는 팔레트색, 그 외 중립) + 이름 + %(총액 대비) + 금액 + chevron.
     행 탭 → 그 카테고리 거래 인라인 펼침 → `TxDetailSheet`.

## 순수 로직 (TDD) — `src/lib/aggregate.ts`

```typescript
// 상위 n개 + 나머지를 '기타'로 묶음(나머지 합이 0보다 클 때). 도넛/범례용.
export function topNWithRest(breakdown: { category: string; amount: number }[], n: number): { category: string; amount: number }[] {
  if (breakdown.length <= n) return breakdown;
  const top = breakdown.slice(0, n);
  const rest = breakdown.slice(n).reduce((s, c) => s + c.amount, 0);
  return rest > 0 ? [...top, { category: "기타", amount: rest }] : top;
}
```

(기존 `monthlyTrend`/`fixedVsVariable`/`biggestCategoryChange`/`categoryBreakdown`/`monthlyTotal` 재사용.)

**테스트:** 6개 중 상위 5 + 기타(나머지 합); 항목 수 ≤ n이면 그대로; 나머지 0이면 기타 없음.

## 컴포넌트

### `src/components/CategoryDonutList.tsx` (신규)
- props `{ year, month }`. `useTransactions`/`useCategories`로 breakdown 계산.
- 도넛: `topNWithRest(breakdown, 5)` 슬라이스, `pathLength=100` + `stroke-dasharray`/`dashoffset` 누적, `rotate(-90)`로 12시 시작. 색 팔레트 `["#378add","#5dcaa5","#ef9f27","#d85a30","#7f77dd"]`, 기타/그외 `#d4d1c7`.
- 목록: 전체 breakdown, 색점(상위5 팔레트색/그외 중립) + 이름 + `round(amount/total*100)%` + 금액 + chevron. 탭 펼침(기존 `MonthCategoryList` 드릴다운 로직 재사용) + `TxDetailSheet`.
- 빈 달: "이 달엔 지출이 없어요."

### `src/screens/CategorySummary.tsx` (재작성 — 월별 분석)
- 상태 `sel {y,m}` 기본 현재. `trend = monthlyTrend(txs, curY, curM, 6)`.
- 히어로: `total=monthlyTotal(sel)`, prev·avg 비교 문장, `fixedVsVariable(sel)`로 한 줄 고정, 라인 차트(월 라벨 버튼 탭 → `setSel`).
- 인사이트: `biggestCategoryChange(sel)`.
- `<CategoryDonutList key={`${sel.y}-${sel.m}`} year={sel.y} month={sel.m} />`.
- 헤더 뒤로가기 없음(네비 최상위).

## 테스트
- `topNWithRest` TDD.
- 화면/도넛/라인: 타입체크 + 빌드 + 격리 렌더로 도넛 슬라이스·라인 좌표 시각 확인 + 수동(달 전환, 비교 문구, 펼침).

## 영향 범위
- Modify: `src/lib/aggregate.ts`(+테스트), `src/screens/CategorySummary.tsx`(재작성).
- Create: `src/components/CategoryDonutList.tsx`.
- 홈 `CategoryMonth`/`MonthCategoryList`(막대) 변경 없음. 마이그레이션·라이브러리 없음.

## 비목표(YAGNI)
- 고정/변동 별도 블록(한 줄로 축소), 프로젝션, 6개월 초과 기간.

## 오픈 이슈
없음.
