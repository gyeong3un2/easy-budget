# 카테고리별 모아보기 (CategorySummary) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 이번 달 지출을 카테고리별 합계·비율 막대로 보여주고, 카테고리를 탭하면 인라인으로 그 달 거래를 펼쳐 상세·수정까지 잇는 `CategorySummary` 화면을 추가한다.

**Architecture:** 집계는 순수 함수 `categoryBreakdown`으로 뽑아 단위 테스트하고 기존 `topCategories`가 위임한다(DRY). 드릴다운은 화면 이동 없이 아코디언 인라인 확장(A-1)이며, 상세·수정은 기존 `TxDetailSheet` 모달을 재사용한다. 홈의 "어디서 많이 나갔나" 카드가 진입점.

**Tech Stack:** React 18 + TypeScript, Tailwind, react-router-dom, Vitest (jsdom).

**Note:** 브랜치 `claude/v3-supabase`에서 직접 작업. 테스트/타입체크는 Node 22: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"`.

**참조 스펙:** `docs/superpowers/specs/2026-07-22-category-summary-design.md`

---

## File Structure

- Modify: `src/lib/aggregate.ts` — `categoryBreakdown` 추가, `topCategories`가 위임.
- Modify: `tests/aggregate.test.ts` — `categoryBreakdown` 테스트 추가.
- Create: `src/screens/CategorySummary.tsx` — 요약 + 인라인 드릴다운 화면.
- Modify: `src/App.tsx` — `/category-summary` 라우트.
- Modify: `src/screens/Home.tsx` — "어디서 많이 나갔나" 카드 헤더 탭 → 이동.

---

## Task 1: `categoryBreakdown` 집계 함수 (+ topCategories 위임)

**Files:**
- Modify: `src/lib/aggregate.ts`
- Test: `tests/aggregate.test.ts`

- [ ] **Step 1: 실패하는 테스트 추가**

`tests/aggregate.test.ts`의 import 줄에 `categoryBreakdown`을 추가:

```typescript
import { monthlyTotal, topCategories, categoryBreakdown, incomeRatio, monthlyIncomeSum, dayTotals } from "../src/lib/aggregate";
```

그리고 `describe("aggregate", () => {` 블록 안, 마지막 `it(...)` 뒤에 아래 테스트를 추가:

```typescript
  it("categoryBreakdown: 그 달 카테고리별 합계를 금액 내림차순으로", () => {
    expect(categoryBreakdown(data, 2026, 7)).toEqual([
      { category: "식비", amount: 240000 },
      { category: "카페/간식", amount: 82000 },
      { category: "쇼핑", amount: 61000 },
    ]);
  });

  it("categoryBreakdown: 다른 달 거래 제외", () => {
    expect(categoryBreakdown(data, 2026, 6)).toEqual([{ category: "식비", amount: 100000 }]);
  });

  it("categoryBreakdown: 수입 제외", () => {
    const mixed: Transaction[] = [
      tx("2026-07-05", 240000, "식비"),
      { ...tx("2026-07-25", 3000000, "수입"), kind: "income" },
    ];
    expect(categoryBreakdown(mixed, 2026, 7)).toEqual([{ category: "식비", amount: 240000 }]);
  });

  it("categoryBreakdown: 기록 없으면 빈 배열", () => {
    expect(categoryBreakdown([], 2026, 7)).toEqual([]);
  });
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx vitest run tests/aggregate.test.ts`
Expected: FAIL — `categoryBreakdown` is not exported / not a function.

- [ ] **Step 3: 구현 (categoryBreakdown 추가 + topCategories 위임)**

`src/lib/aggregate.ts`에서 기존 `topCategories` 함수 전체를 아래로 교체:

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

export function topCategories(
  txs: Transaction[], year: number, month: number, n: number,
): { category: string; amount: number }[] {
  return categoryBreakdown(txs, year, month).slice(0, n);
}
```

(`isExpense`, `inMonth`은 파일 상단에 이미 정의돼 있으니 그대로 사용.)

- [ ] **Step 4: 테스트 통과 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx vitest run tests/aggregate.test.ts`
Expected: PASS. 기존 `topCategories` 테스트 포함 전부 통과(위임 후 회귀 없음).

- [ ] **Step 5: 커밋**

```bash
git add src/lib/aggregate.ts tests/aggregate.test.ts
git commit -m "feat(v3-p2): categoryBreakdown 집계 함수 (topCategories 위임)"
```

---

## Task 2: `CategorySummary` 화면

**Files:**
- Create: `src/screens/CategorySummary.tsx`

- [ ] **Step 1: 구현**

Create `src/screens/CategorySummary.tsx`:

```tsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTransactions, useCategories } from "../hooks/useLiveData";
import { monthlyTotal, categoryBreakdown } from "../lib/aggregate";
import { Transaction } from "../types";
import TxDetailSheet from "../components/TxDetailSheet";
import Header from "../components/Header";

// 이번 달 카테고리별 지출 요약. 카테고리 탭 시 그 자리에서 거래를 펼치고(A-1 인라인),
// 거래 탭 시 기존 TxDetailSheet(상세·수정)를 연다.
export default function CategorySummary() {
  const nav = useNavigate();
  const txs = useTransactions();
  const categories = useCategories();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);

  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const monthPrefix = `${y}-${String(m).padStart(2, "0")}`;
  const total = monthlyTotal(txs, y, m);
  const breakdown = categoryBreakdown(txs, y, m);
  const maxAmount = breakdown[0]?.amount ?? 0;
  const iconOf = (name: string) => categories.find((c) => c.name === name)?.icon ?? "dots";
  const txOf = (cat: string) =>
    txs
      .filter((t) => t.kind !== "income" && t.date.startsWith(monthPrefix) && t.category === cat)
      .sort((a, b) => (a.date < b.date ? 1 : -1));

  return (
    <>
      <Header title={`카테고리별 · ${m}월`} onBack={() => nav(-1)} />
      <div className="p-4">
        <div className="text-center mb-4">
          <p className="text-[13px] text-neutral-500">이번 달 지출</p>
          <p className="text-3xl font-medium tracking-tight">
            {total.toLocaleString()}<span className="text-lg text-neutral-500">원</span>
          </p>
        </div>

        {breakdown.length === 0 && (
          <p className="text-sm text-neutral-400 text-center mt-10">이번 달 지출이 없어요.</p>
        )}

        <div className="flex flex-col gap-3">
          {breakdown.map(({ category, amount }) => {
            const open = expanded === category;
            return (
              <div key={category} className={open ? "bg-neutral-50 border border-neutral-200 rounded-xl p-2.5" : ""}>
                <button className="w-full" onClick={() => setExpanded(open ? null : category)}>
                  <div className="flex items-center gap-3 mb-1.5">
                    <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center shrink-0">
                      <i className={`ti ti-${iconOf(category)} text-lg text-neutral-600`} aria-hidden="true" />
                    </div>
                    <span className="flex-1 text-sm text-left">{category}</span>
                    <span className="text-sm font-medium">{amount.toLocaleString()}</span>
                    <i className={`ti ti-chevron-${open ? "up" : "down"} text-base text-neutral-400`} aria-hidden="true" />
                  </div>
                  <div className="h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                    <div className="h-full rounded-full"
                      style={{ width: `${maxAmount ? (amount / maxAmount) * 100 : 0}%`, background: "var(--accent)" }} />
                  </div>
                </button>
                {open && (
                  <div className="mt-2.5 pt-2.5 border-t border-neutral-200 flex flex-col gap-2">
                    {txOf(category).map((t) => (
                      <button key={t.id} className="w-full flex items-center gap-2 text-left" onClick={() => setDetailTx(t)}>
                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] truncate">{t.description || "(내용 없음)"}</p>
                          <p className="text-[11px] text-neutral-400">{t.date.slice(5)}</p>
                        </div>
                        <span className="text-[13px] font-medium">-{t.amount.toLocaleString()}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {detailTx && <TxDetailSheet tx={detailTx} onClose={() => setDetailTx(null)} />}
    </>
  );
}
```

- [ ] **Step 2: 타입체크**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx tsc --noEmit`
Expected: 에러 없음 (exit 0).

- [ ] **Step 3: 커밋**

```bash
git add src/screens/CategorySummary.tsx
git commit -m "feat(v3-p2): CategorySummary 카테고리별 요약 화면"
```

---

## Task 3: 라우트 + 홈 진입점 연결

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/screens/Home.tsx`

- [ ] **Step 1: 라우트 추가**

`src/App.tsx` — import 목록에 추가(다른 screen import 옆):

```tsx
import CategorySummary from "./screens/CategorySummary";
```

`<Routes>` 안, 기존 `<Route path="/categories" ... />` 아래에 추가:

```tsx
        <Route path="/category-summary" element={<CategorySummary />} />
```

- [ ] **Step 2: 홈 카드 헤더를 탭 가능하게 교체**

`src/screens/Home.tsx` — "어디서 많이 나갔나" 카드의 헤더 문단을 교체.

변경 전:

```tsx
        <p className="text-[13px] text-neutral-500 mb-3">어디서 많이 나갔나</p>
```

변경 후:

```tsx
        <button onClick={() => nav("/category-summary")} className="w-full flex items-center justify-between mb-3">
          <span className="text-[13px] text-neutral-500">어디서 많이 나갔나</span>
          <i className="ti ti-chevron-right text-neutral-300 text-base" aria-hidden="true" />
        </button>
```

(`nav`은 `Home`에 이미 `useNavigate()`로 선언돼 있어 그대로 사용.)

- [ ] **Step 3: 타입체크**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx tsc --noEmit`
Expected: 에러 없음 (exit 0).

- [ ] **Step 4: 커밋**

```bash
git add src/App.tsx src/screens/Home.tsx
git commit -m "feat(v3-p2): 카테고리 요약 라우트 + 홈 진입점 연결"
```

---

## Task 4: 전체 검증

**Files:** 없음 (검증만)

- [ ] **Step 1: 전체 테스트 + 빌드**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx vitest run && npx tsc --noEmit && npm run build`
Expected: 모든 테스트 PASS, 빌드 성공(exit 0).

- [ ] **Step 2: 수동 확인 (실제 앱)**

dev 서버(`npm run dev`) 후 로그인하여:
- 홈 "어디서 많이 나갔나" 카드 헤더 탭 → `카테고리별 · N월` 화면 진입.
- 총지출과 카테고리별 합계가 금액 내림차순, 최대 카테고리 막대가 가득 참 확인.
- 카테고리 탭 → 그 자리에서 그 달 거래가 날짜 내림차순으로 펼쳐짐. 다른 카테고리 탭 시 이전 것은 접힘.
- 펼친 거래 탭 → `TxDetailSheet` 상세 → 수정 동작 확인.
- 화면 스크롤 정상, 뒤로가기로 홈 복귀.
- 이번 달 지출이 없으면 "이번 달 지출이 없어요." 표시.

- [ ] **Step 3: 최종 커밋 (필요 시)**

검증 중 수정이 있었으면 커밋. 없으면 스킵.

---

## Self-Review 결과

- **스펙 커버리지:** 요약 화면·인라인 드릴다운·TxDetailSheet 연결(Task 2), `categoryBreakdown`+`topCategories` 위임(Task 1), 라우트·홈 진입점(Task 3), 이번 달만·Transactions 무수정(설계대로 유지) — 스펙 전 항목 대응.
- **플레이스홀더:** 없음. 모든 코드 스텝에 완전한 코드 포함.
- **타입 일관성:** `categoryBreakdown` 반환 `{category, amount}[]`이 Task 2의 `breakdown.map`·`maxAmount` 사용과 일치. `Transaction` 타입 사용 일관. `nav(-1)`/`nav("/category-summary")` 라우트명 일치.
- **비고:** 막대 너비는 `amount / maxAmount`(최대 카테고리 100%), 인라인 거래는 `date.startsWith(monthPrefix)`로 그 달만 필터.
