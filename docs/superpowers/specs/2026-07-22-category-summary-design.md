# 카테고리별 모아보기 (CategorySummary) 설계

작성일: 2026-07-22

## 배경 / 목표

지금은 홈의 "어디서 많이 나갔나" 카드가 이번 달 상위 3개 카테고리 합계만 보여주고, 탭할 수 없다.
사용자는 **이번 달 지출을 카테고리별로 모아 보고, 특정 카테고리를 열어 그 안의 거래를 확인**하고 싶어 한다.

목표:

- 이번 달 총지출과 **카테고리별 합계를 비율 막대로 내림차순** 표시하는 화면.
- 카테고리 행을 탭하면 **그 자리에서 아래로 펼쳐져(A-1 인라인)** 해당 카테고리의 이번 달 거래를 보여준다.
- 펼쳐진 거래 행을 탭하면 기존 `TxDetailSheet`(모달)가 열려 상세·수정까지 이어진다.

비목표(YAGNI):

- 월 이동(이전/다음 달) — 이번 달만. 월별 트렌드는 별도 기능으로 나중에.
- Transactions 화면 수정 — 이 기능은 자체 완결이며 `/history`를 건드리지 않는다.
  (카테고리 내 검색이 필요해지면, 펼친 영역 하단에 `/history?category=…` 링크를 값싸게 덧붙일 수 있다 — 지금은 안 함.)

## 접근 (A-1 인라인 펼침)

새 화면 `CategorySummary` 하나를 추가한다. 드릴다운은 화면 이동 없이 아코디언으로 인라인 확장한다.
거래 목록 렌더링은 이 화면 안에서 가볍게 처리하고, 상세·수정은 기존 `TxDetailSheet` 모달을 재사용한다.

기각한 대안:

- A-2(카테고리별 전용 상세 화면): 거래 리스트 렌더링이 Transactions와 중복.
- A+C(필터된 Transactions로 이동): Transactions 수정 필요 + 검색·참여자·카테고리 필터 상태 조합 관리.
  A-1은 인라인 행이 `TxDetailSheet`를 열 수 있어 상세·수정 기능을 잃지 않으므로, 더 단순한 A-1을 택한다.

## 라우팅 / 진입점

- 새 라우트: `/category-summary` → `<CategorySummary />` (`App.tsx`의 `Routes`에 추가).
- 홈 진입점: `Home`의 "어디서 많이 나갔나" 카드 헤더를 탭 가능하게 만들어
  `nav("/category-summary")`로 이동. 카드의 상위 3개 미리보기는 유지하고, 헤더에 우측 chevron을 추가한다.

## 컴포넌트: `CategorySummary`

`Header` + 본문. 다른 화면과 동일한 `<div className="p-4">` 문서 흐름(스크롤 정상).

데이터:

- `const txs = useTransactions();` `const categories = useCategories();`
- 현재 연/월 `y`, `m` (홈과 동일하게 `new Date()` 기준).
- 총지출: `monthlyTotal(txs, y, m)`.
- 카테고리별 합계: `categoryBreakdown(txs, y, m)` (아래 신규 함수) — `{ category, amount }[]` 내림차순.
- 아이콘: `categories.find((c) => c.name === name)?.icon ?? "dots"`.

렌더:

- 상단: "이번 달 지출" 라벨 + 총액.
- 카테고리 행(내림차순):
  - 아이콘(둥근 사각 배경) + 카테고리명 + 합계 + 펼침 chevron(`chevron-down`/`chevron-up`).
  - 비율 막대: 너비 = `amount / maxAmount * 100%` (최대 카테고리가 가득 참, 상대 비교용). 색 `var(--accent)`.
  - 탭하면 `expanded` 카테고리 토글(한 번에 하나만 펼침).
- 펼쳐진 영역: 해당 카테고리의 이번 달 거래를 날짜 내림차순으로 나열.
  - 거래 필터: `monthPrefix = \`${y}-${String(m).padStart(2, "0")}\``;
    `txs.filter((t) => t.kind !== "income" && t.date.startsWith(monthPrefix) && t.category === cat)`
    를 `date` 내림차순 정렬.
  - 각 거래 행: 내용(또는 "(내용 없음)") + 날짜 + 금액. 탭하면 `setDetailTx(t)`.
- 빈 상태: 이번 달 지출이 없으면 "이번 달 지출이 없어요." 안내.
- `{detailTx && <TxDetailSheet tx={detailTx} onClose={() => setDetailTx(null)} />}`로 상세·수정 연결.

상태:

- `const [expanded, setExpanded] = useState<string | null>(null);` — 펼친 카테고리명.
- `const [detailTx, setDetailTx] = useState<Transaction | null>(null);`

## 집계: `categoryBreakdown` (신규 순수 함수)

`src/lib/aggregate.ts`에 추가. 이번 달 지출을 카테고리별로 합산해 내림차순 반환한다.

```typescript
export function categoryBreakdown(
  txs: Transaction[], year: number, month: number,
): { category: string; amount: number }[] {
  const sums = new Map<string, number>();
  for (const t of txs.filter((t) => isExpense(t) && inMonth(t, year, month))) {
    sums.set(t.category, (sums.get(t.category) ?? 0) + t.amount);
  }
  return [...sums.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
}
```

DRY: 기존 `topCategories`는 이 함수에 위임한다.

```typescript
export function topCategories(
  txs: Transaction[], year: number, month: number, n: number,
): { category: string; amount: number }[] {
  return categoryBreakdown(txs, year, month).slice(0, n);
}
```

`isExpense`/`inMonth`는 이미 `aggregate.ts`에 있는 헬퍼를 그대로 쓴다.

## 테스트

- `categoryBreakdown` 단위 테스트(`src/lib/aggregate.test.ts` 또는 기존 `tests/aggregate.test.ts`에 추가):
  - 여러 카테고리 합산 후 금액 내림차순 정렬.
  - 수입 거래 제외.
  - 다른 달 거래 제외.
  - 빈 입력 → 빈 배열.
- `topCategories` 기존 테스트는 위임 후에도 통과해야 한다(회귀 확인).
- 수동 확인: 홈 카드 탭 → 요약 화면 진입, 카테고리 탭 → 인라인 펼침, 거래 탭 → 상세/수정,
  화면 스크롤 정상.

## 영향 범위

- Create: `src/screens/CategorySummary.tsx`.
- Modify: `src/lib/aggregate.ts` (`categoryBreakdown` 추가, `topCategories` 위임).
- Modify: `src/App.tsx` (`/category-summary` 라우트 + import).
- Modify: `src/screens/Home.tsx` ("어디서 많이 나갔나" 카드 헤더를 탭 → 이동).

## 오픈 이슈

없음.
