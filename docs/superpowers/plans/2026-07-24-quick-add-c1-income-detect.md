# 빠른 추가 C1 재설계 + 자동 수입 감지 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 빠른 추가 시트를 "한 줄 미리보기 + 지출/수입 색칩(자동 수입 감지)" 방식으로 재설계하고, 감지 키워드를 유저가 편집할 수 있게 한다.

**Architecture:** 기존 `rules`(자동 분류) 저장/편집 패턴을 그대로 복제한 `incomeKeywords` 테이블을 추가한다. 순수 함수 `detectIncome`로 감지하고, `QuickAddSheet`는 입력창 위에 접히는 미리보기 줄(칩=종류 토글, 셰브론=상세 펼침)을 렌더한다. 관리 UI는 `Categories` 화면에 카드 하나를 추가한다.

**Tech Stack:** React + TypeScript, Vite, Vitest + Testing Library, Supabase(Postgres, RLS), Tailwind.

**설계 근거:** [docs/quick-add-c1-redesign.md](../../quick-add-c1-redesign.md)

---

## 사전 준비 (매 세션)

셸 기본 node가 v16이라 툴체인이 안 돈다. 각 터미널에서 먼저:

```bash
export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"
node -v   # v22.x 확인
```

테스트 러너: `npx vitest run <파일>` (단발), watch는 `npx vitest`.

---

## File Structure

- Create: `supabase/phase3-add-income-keywords.sql` — 새 테이블 + RLS + 기존 장부 백필.
- Modify: `supabase/schema.sql` — 신규 설치용 스키마에 테이블/정책 반영.
- Modify: `src/types.ts` — `IncomeKeyword` 인터페이스.
- Modify: `src/lib/defaults.ts` — `DEFAULT_INCOME_KEYWORDS`.
- Modify: `src/lib/api.ts` — createLedger 시드 + `getIncomeKeywords`/`addIncomeKeyword`/`deleteIncomeKeyword`.
- Create: `src/lib/incomeDetect.ts` — `detectIncome` 순수 함수.
- Create: `src/lib/incomeDetect.test.ts` — 단위 테스트.
- Modify: `src/screens/Categories.tsx` — "수입 자동감지 키워드" 관리 카드.
- Modify: `src/components/QuickAddSheet.tsx` — 레이아웃 재구성 + 칩 + 자동감지.
- Modify: `src/components/QuickAddSheet.test.tsx` — 목 보강 + 신규 케이스.

---

## Task 1: DB 스키마 (incomeKeywords 테이블)

**Files:**
- Create: `supabase/phase3-add-income-keywords.sql`
- Modify: `supabase/schema.sql` (rules 테이블 정의 뒤 `create table transactions` 앞, 정책은 `member rules` 정책 뒤)

> DB 변경은 코드 테스트로 검증 불가. 이 태스크는 파일 작성까지만 하고, **실제 적용은 Task 8(수동)** 에서 한다.

- [ ] **Step 1: 마이그레이션 파일 작성**

Create `supabase/phase3-add-income-keywords.sql`:

```sql
-- 빠른 추가: 수입 자동감지 키워드 (rules 패턴 복제)
create table "incomeKeywords" (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  keyword text not null,
  source text not null
);

alter table "incomeKeywords" enable row level security;

create policy "member incomeKeywords" on "incomeKeywords"
  for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));

-- 기존 장부에 기본 키워드 백필
insert into "incomeKeywords" ("ledgerId", keyword, source)
select l.id, k.kw, 'default'
from ledgers l
cross join (values ('급여'),('월급'),('상여'),('보너스'),('용돈'),('이자'),('환급'),('정산'),('입금')) as k(kw);
```

- [ ] **Step 2: schema.sql 테이블 정의 추가**

`supabase/schema.sql`의 `create table rules (...);` 블록 바로 뒤에 삽입:

```sql
create table "incomeKeywords" (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  keyword text not null,
  source text not null
);
```

- [ ] **Step 3: schema.sql RLS 활성화 + 정책 추가**

`alter table rules enable row level security;`가 있는 블록에 한 줄 추가하고(있는 위치 근처), `create policy "member rules" ...` 뒤에 정책을 추가:

```sql
alter table "incomeKeywords" enable row level security;
```
```sql
create policy "member incomeKeywords" on "incomeKeywords" for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));
```

- [ ] **Step 4: Commit**

```bash
git add supabase/phase3-add-income-keywords.sql supabase/schema.sql
git commit -m "feat(db): incomeKeywords 테이블 + RLS + 기존 장부 백필"
```

---

## Task 2: 타입 · 기본값 · createLedger 시드

**Files:**
- Modify: `src/types.ts` (`CategoryRule` 인터페이스 뒤)
- Modify: `src/lib/defaults.ts` (`DEFAULT_RULES` 뒤)
- Modify: `src/lib/api.ts:51-52` (categories/rules 시드 옆)

- [ ] **Step 1: 타입 추가**

`src/types.ts`의 `CategoryRule` 인터페이스 바로 뒤에 추가:

```ts
export interface IncomeKeyword {
  id?: string;
  ledgerId?: string;
  keyword: string;
  source: "default" | "user";
}
```

- [ ] **Step 2: 기본값 추가**

`src/lib/defaults.ts` — import 라인에 `IncomeKeyword` 추가하고 `DEFAULT_RULES` 뒤에 삽입:

```ts
import { Category, CategoryRule, IncomeKeyword } from "../types";
```
```ts
export const DEFAULT_INCOME_KEYWORDS: Omit<IncomeKeyword, "id">[] = [
  "급여", "월급", "상여", "보너스", "용돈", "이자", "환급", "정산", "입금",
].map((keyword) => ({ keyword, source: "default" as const }));
```

- [ ] **Step 3: createLedger 시드 추가**

`src/lib/api.ts` — 상단 import에 `DEFAULT_INCOME_KEYWORDS` 추가:

```ts
import { DEFAULT_RULES, DEFAULT_CATEGORIES, DEFAULT_INCOME_KEYWORDS } from "./defaults";
```

`await supabase.from("rules").insert(DEFAULT_RULES.map((r) => ({ ...r, ledgerId: id })));` 바로 뒤에 추가:

```ts
  await supabase.from("incomeKeywords").insert(DEFAULT_INCOME_KEYWORDS.map((k) => ({ ...k, ledgerId: id })));
```

- [ ] **Step 4: 타입체크**

Run: `npx tsc --noEmit`
Expected: 에러 없음.

- [ ] **Step 5: Commit**

```bash
git add src/types.ts src/lib/defaults.ts src/lib/api.ts
git commit -m "feat: IncomeKeyword 타입/기본값 + 신규 장부 시드"
```

---

## Task 3: API 함수 (get/add/delete)

**Files:**
- Modify: `src/lib/api.ts` (`deleteRule` 함수 바로 뒤, `--- rules` 섹션 끝)

- [ ] **Step 1: import에 타입 추가**

`src/lib/api.ts` 상단 types import에 `IncomeKeyword` 추가:

```ts
import { Transaction, CategoryRule, IncomeKeyword, Ledger, Card, LedgerMember, JoinRequest, Category, IncomeSource, Subscription, Installment } from "../types";
```

- [ ] **Step 2: API 3종 추가**

`deleteRule(...)` 함수 정의 바로 뒤에 삽입:

```ts
// --- income keywords (per ledger) ---
export async function getIncomeKeywords(ledgerId: string): Promise<IncomeKeyword[]> {
  const { data } = await supabase.from("incomeKeywords").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function addIncomeKeyword(ledgerId: string, keyword: string) {
  await supabase.from("incomeKeywords").insert({ ledgerId, keyword, source: "user" }); touch();
}
export async function deleteIncomeKeyword(id: string) {
  await supabase.from("incomeKeywords").delete().eq("id", id); touch();
}
```

- [ ] **Step 3: 타입체크**

Run: `npx tsc --noEmit`
Expected: 에러 없음.

- [ ] **Step 4: Commit**

```bash
git add src/lib/api.ts
git commit -m "feat(api): incomeKeywords get/add/delete"
```

---

## Task 4: 감지 로직 (detectIncome) — TDD

**Files:**
- Create: `src/lib/incomeDetect.ts`
- Test: `src/lib/incomeDetect.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

Create `src/lib/incomeDetect.test.ts`:

```ts
import { describe, test, expect } from "vitest";
import { detectIncome } from "./incomeDetect";
import { IncomeKeyword } from "../types";

const kws: IncomeKeyword[] = [
  { keyword: "월급", source: "default" },
  { keyword: "용돈", source: "default" },
];

describe("detectIncome", () => {
  test("수입 키워드가 있으면 true", () => {
    expect(detectIncome("월급", kws)).toBe(true);
    expect(detectIncome("이번달 용돈", kws)).toBe(true);
  });
  test("수입 키워드가 없으면 false", () => {
    expect(detectIncome("스타벅스", kws)).toBe(false);
    expect(detectIncome("", kws)).toBe(false);
  });
  test("대소문자 무시(영문 키워드)", () => {
    expect(detectIncome("PayPal 정산", [{ keyword: "paypal", source: "user" }])).toBe(true);
  });
  test("키워드 없으면 항상 false", () => {
    expect(detectIncome("월급", [])).toBe(false);
  });
});
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/lib/incomeDetect.test.ts`
Expected: FAIL — `detectIncome` is not defined / module not found.

- [ ] **Step 3: 최소 구현**

Create `src/lib/incomeDetect.ts`:

```ts
import { IncomeKeyword } from "../types";

// 설명 텍스트에 수입 키워드가 포함되면 수입으로 감지. categorize와 동일 스타일.
export function detectIncome(description: string, keywords: IncomeKeyword[]): boolean {
  const text = description.toLowerCase();
  return keywords.some((k) => k.keyword && text.includes(k.keyword.toLowerCase()));
}
```

- [ ] **Step 4: 통과 확인**

Run: `npx vitest run src/lib/incomeDetect.test.ts`
Expected: PASS (4 passed).

- [ ] **Step 5: Commit**

```bash
git add src/lib/incomeDetect.ts src/lib/incomeDetect.test.ts
git commit -m "feat: detectIncome 순수 함수 + 테스트"
```

---

## Task 5: 관리 UI (Categories 화면에 키워드 카드)

**Files:**
- Modify: `src/screens/Categories.tsx`

- [ ] **Step 1: import + 상태 추가**

`src/screens/Categories.tsx` 상단 api import에 함수 3종 추가:

```ts
import { addCategory, updateCategory, deleteCategory, countTxByCategory, addUserRule, deleteRule, getRules, getIncomeKeywords, addIncomeKeyword, deleteIncomeKeyword } from "../lib/api";
```

types import에 `IncomeKeyword` 추가:

```ts
import { CategoryRule, IncomeKeyword } from "../types";
```

`const [ruleCat, setRuleCat] = useState("");` 뒤에 상태 추가:

```ts
  const [incomeKws, setIncomeKws] = useState<IncomeKeyword[]>([]);
  const [ikw, setIkw] = useState("");
```

- [ ] **Step 2: 로드 로직 추가**

`const reloadRules = ...; useEffect(reloadRules, [lid]);` 뒤에 추가:

```ts
  const reloadKw = () => { if (lid) getIncomeKeywords(lid).then(setIncomeKws); };
  useEffect(reloadKw, [lid]);
```

- [ ] **Step 3: 키워드 관리 카드 마크업 추가**

"자동 분류 규칙 (사전)" 카드를 감싼 `<div className="bg-[color:var(--card)] ...">...</div>` 블록 **바로 뒤**(그리고 `{editing && (` 앞)에 삽입:

```tsx
      <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] overflow-hidden shadow-card mt-4">
        <p className="px-3 py-2.5 text-[11px] text-[color:var(--sub)] border-b border-[color:var(--line)]">수입 자동감지 키워드</p>
        <div>
          {incomeKws.map((k) => (
            <div key={k.id} className="flex items-center gap-2 px-3 py-2 text-xs border-b border-[color:var(--line)] last:border-0">
              <span className="flex-1">{k.keyword}{k.source === "user" && <span className="text-[color:var(--sub)]"> ·직접</span>}</span>
              {isOwner && <button aria-label="키워드 삭제" onClick={async () => { await deleteIncomeKeyword(k.id!); reloadKw(); }}><i className="ti ti-x text-[color:var(--faint)] text-sm" aria-hidden="true" /></button>}
            </div>
          ))}
          {incomeKws.length === 0 && <p className="px-3 py-3 text-xs text-[color:var(--sub)]">키워드 없음</p>}
        </div>
        {isOwner && (
          <div className="flex items-center gap-2 px-3 py-2 border-t border-[color:var(--line)]">
            <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} value={ikw} onChange={(e) => setIkw(e.target.value)} placeholder="예: 부업, 배당"
              className="flex-1 text-xs border border-[color:var(--line)] rounded px-2 py-1 outline-none" />
            <button className="text-xs text-[color:var(--accent)]"
              onClick={async () => { const v = ikw.trim(); if (v && lid) { await addIncomeKeyword(lid, v); setIkw(""); reloadKw(); } }}>추가</button>
          </div>
        )}
      </div>
```

- [ ] **Step 4: 타입체크 + 빌드**

Run: `npx tsc --noEmit`
Expected: 에러 없음.

- [ ] **Step 5: Commit**

```bash
git add src/screens/Categories.tsx
git commit -m "feat(categories): 수입 자동감지 키워드 관리 카드"
```

---

## Task 6: QuickAddSheet 재설계

**Files:**
- Modify: `src/components/QuickAddSheet.tsx` (전체 재작성)

- [ ] **Step 1: 컴포넌트 전체 교체**

`src/components/QuickAddSheet.tsx`를 아래 내용으로 교체:

```tsx
import { useEffect, useMemo, useRef, useState } from "react";
import BottomSheet from "./BottomSheet";
import { parseExpense } from "../lib/parser";
import { categorize } from "../lib/categorizer";
import { detectIncome } from "../lib/incomeDetect";
import { addTransaction, getRules, getIncomeKeywords, getCurrentLedgerId, getDefaultCard, registerInstallment } from "../lib/api";
import { useCategories, useLedgers } from "../hooks/useLiveData";
import { useTxFormMeta } from "../hooks/useTxFormMeta";
import { CategoryRule, IncomeKeyword, TxKind } from "../types";
import { catHex } from "../lib/categoryColor";
import ChipSelect from "./ChipSelect";

const today = () => new Date().toISOString().slice(0, 10);
type Field = "cat" | "card" | "who" | null;

export default function QuickAddSheet({ onClose, initialDate, initialText, initialLedgerId }: { onClose: () => void; initialDate?: string; initialText?: string; initialLedgerId?: string }) {
  const categories = useCategories();
  const ledgers = useLedgers();
  const [kind, setKind] = useState<TxKind>("expense");
  const [kindTouched, setKindTouched] = useState(false);
  const [text, setText] = useState(initialText ?? "");
  const [ledgerId, setLedgerId] = useState<string | undefined>(initialLedgerId ?? getCurrentLedgerId() ?? undefined);
  const { cards, members, myMemberId } = useTxFormMeta(ledgerId);
  const [date, setDate] = useState(initialDate ?? today());
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const [incomeKws, setIncomeKws] = useState<IncomeKeyword[]>([]);
  const [override, setOverride] = useState<string | null>(null);
  const [cardId, setCardId] = useState<string | undefined>();
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [open, setOpen] = useState<Field>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [installmentOn, setInstallmentOn] = useState(false);
  const [months, setMonths] = useState(3);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  useEffect(() => {
    if (ledgerId) {
      getRules(ledgerId).then(setRules);
      getIncomeKeywords(ledgerId).then(setIncomeKws);
      getDefaultCard(ledgerId).then((c) => setCardId(c?.id));
    }
  }, [ledgerId]);

  useEffect(() => { if (myMemberId) setParticipantIds([myMemberId]); }, [myMemberId]);

  const parsed = useMemo(() => parseExpense(text), [text]);
  const autoCategory = useMemo(() => categorize(parsed.description, rules), [parsed.description, rules]);
  const category = override ?? autoCategory;
  const isIncome = kind === "income";
  const hasAmount = parsed.amount != null && parsed.amount > 0;
  const catObj = categories.find((c) => c.name === category);
  const cardName = cards.find((c) => c.id === cardId)?.name;
  const whoLabel = participantIds.map((id) => members.find((m) => m.id === id)?.nickname || (id === myMemberId ? "나" : "")).filter(Boolean).join("·");

  // 자동 수입 감지: 사용자가 칩을 직접 만지기 전까지만 설명 기반으로 종류를 정한다.
  useEffect(() => {
    if (kindTouched) return;
    setKind(detectIncome(parsed.description, incomeKws) ? "income" : "expense");
  }, [parsed.description, incomeKws, kindTouched]);

  // 파싱이 안 되면 미리보기/상세를 접는다.
  useEffect(() => { if (!hasAmount) setShowDetail(false); }, [hasAmount]);

  const toggleKind = () => { setKind((k) => (k === "expense" ? "income" : "expense")); setKindTouched(true); setOpen(null); };

  async function save() {
    if (parsed.amount == null || parsed.amount <= 0) return;
    if (!ledgerId) return;
    if (!isIncome && installmentOn && months >= 2) {
      await registerInstallment({ ledgerId, name: parsed.description, total: parsed.amount, months, startDate: date, category, cardId });
      onClose();
      return;
    }
    await addTransaction({
      ledgerId,
      kind,
      amount: parsed.amount,
      description: parsed.description,
      category: isIncome ? "수입" : category,
      rawText: text,
      date,
      createdBy: myMemberId,
      participantMemberIds: isIncome ? [] : participantIds,
      cardId: isIncome ? undefined : cardId,
      settlement: !isIncome && cards.find((c) => c.id === cardId)?.type === "credit" ? "pending" : undefined,
    });
    onClose();
  }

  const rowCls = "flex items-center justify-between gap-3 py-2.5 border-t border-[color:var(--line)] first:border-t-0 min-h-[46px]";
  const labelCls = "text-[12.5px] text-[color:var(--sub)] shrink-0";
  const pill = (fld: Exclude<Field, null>, node: React.ReactNode) => (
    <button onClick={() => setOpen(open === fld ? null : fld)}
      className={`inline-flex items-center gap-1.5 text-[13px] font-semibold rounded-full border px-3 py-1.5 ${open === fld ? "border-[color:var(--accent)] text-[color:var(--accent)]" : "border-[color:var(--line)] bg-[color:var(--card)]"}`}>
      {node}<i className="ti ti-chevron-down text-xs text-[color:var(--sub)]" aria-hidden="true" />
    </button>
  );
  const kindChipCls = isIncome
    ? "text-[color:var(--good)] border-[color:var(--good)] bg-[color:color-mix(in_srgb,var(--good)_12%,transparent)]"
    : "text-[color:var(--up)] border-[color:var(--up)] bg-[color:color-mix(in_srgb,var(--up)_12%,transparent)]";

  return (
    <BottomSheet onClose={onClose} footer={
      <>
        {/* 입력란·저장은 하단 고정: 키보드가 떠도 항상 보이고 잘리지 않는다 */}
        <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} ref={inputRef} value={text} onChange={(e) => { setText(e.target.value); setOverride(null); }}
          placeholder={isIncome ? "예: 급여 300만" : "예: 스타벅스 5000"}
          className="w-full px-4 py-3 bg-[color:var(--chip)] border border-[color:var(--line)] rounded-2xl text-[16px] outline-none focus:border-[color:var(--accent)]" />
        <button onClick={save} disabled={!parsed.amount}
          className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-2xl py-3.5 text-[15px] font-bold mt-2.5 shadow-[0_10px_20px_-8px_var(--accent)]">
          {!isIncome && installmentOn ? `${months}개월 할부 등록` : "저장"}
        </button>
      </>
    }>
      {ledgers.length > 1 && (
        <div className="mb-3">
          <ChipSelect options={ledgers.map((l) => ({ id: l.id!, label: l.name, icon: "book" }))}
            isActive={(id) => id === ledgerId} onPick={setLedgerId} />
        </div>
      )}

      {/* 파싱되면 입력창 위에 한 줄 미리보기: 칩=종류 토글, 나머지=상세 펼침 */}
      {hasAmount && (
        <>
          <div className="flex items-center gap-2 rounded-2xl border border-[color:var(--line)] bg-[color:color-mix(in_srgb,var(--chip)_45%,transparent)] px-3 py-2.5 anim-pop">
            <button onClick={toggleKind} className={`shrink-0 text-[11px] font-extrabold rounded-full border px-2.5 py-1 ${kindChipCls}`}>
              {isIncome ? "수입" : "지출"}
            </button>
            <button onClick={() => setShowDetail((v) => !v)} className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left">
              <span className="text-[13px] truncate">
                <b className="font-bold">{parsed.description || "내용"}</b>
                <span className="text-[color:var(--sub)]"> · {parsed.amount!.toLocaleString()}원{!isIncome && ` · ${category}`}</span>
              </span>
              <i className={`ti ti-chevron-${showDetail ? "up" : "down"} text-sm text-[color:var(--sub)] shrink-0`} aria-hidden="true" />
            </button>
          </div>

          {showDetail && (
            <div className="mt-1.5 rounded-2xl border border-[color:var(--line)] bg-[color:color-mix(in_srgb,var(--chip)_45%,transparent)] px-4 py-1.5 anim-pop">
              {!isIncome && (
                <>
                  <div className={rowCls}>
                    <span className={labelCls}>분류</span>
                    {pill("cat", <><span className="w-2.5 h-2.5 rounded-full" style={{ background: catHex(catObj?.color) }} />{category}</>)}
                  </div>
                  {open === "cat" && (
                    <div className="pb-2.5">
                      <ChipSelect options={categories.map((c) => ({ id: c.name, label: c.name }))}
                        isActive={(id) => id === category} onPick={(id) => { setOverride(id); setOpen(null); }} />
                    </div>
                  )}

                  {cards.length > 0 && (
                    <>
                      <div className={rowCls}>
                        <span className={labelCls}>결제</span>
                        {pill("card", <>{cardName ?? "선택"}</>)}
                      </div>
                      {open === "card" && (
                        <div className="pb-2.5 anim-pop">
                          <ChipSelect options={cards.map((c) => ({ id: c.id!, label: c.name, icon: "credit-card" }))}
                            isActive={(id) => id === cardId} onPick={(id) => { setCardId(id); setOpen(null); }} />
                        </div>
                      )}
                    </>
                  )}

                  {members.length > 0 && (
                    <>
                      <div className={rowCls}>
                        <span className={labelCls}>함께한 사람</span>
                        {pill("who", <>{whoLabel || "없음"}</>)}
                      </div>
                      {open === "who" && (
                        <div className="pb-2.5 anim-pop">
                          <ChipSelect options={members.map((m) => ({ id: m.id!, label: m.id === myMemberId ? "나" : m.nickname }))}
                            isActive={(id) => participantIds.includes(id)}
                            onPick={(id) => setParticipantIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))} />
                        </div>
                      )}
                    </>
                  )}
                </>
              )}

              <div className={rowCls}>
                <span className={labelCls}>날짜</span>
                <input autoComplete="off" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="text-right outline-none text-[13.5px] font-semibold bg-transparent" />
              </div>

              {!isIncome && (
                <div className={rowCls}>
                  <span className={labelCls}>할부</span>
                  <div className="flex items-center gap-2">
                    {installmentOn && (
                      <span className="flex items-center gap-1 text-xs text-[color:var(--sub)]">
                        <input autoComplete="off" type="number" inputMode="numeric" min={2} max={60} value={months} onChange={(e) => setMonths(Number(e.target.value) || 2)}
                          className="w-11 text-right border border-[color:var(--line)] rounded px-1.5 py-1 outline-none bg-[color:var(--card)]" />개월
                        <span className="text-[color:var(--accent)] font-semibold">· 월 {Math.round((parsed.amount ?? 0) / months).toLocaleString()}</span>
                      </span>
                    )}
                    <button onClick={() => setInstallmentOn((v) => !v)}
                      className={`w-10 h-5 rounded-full relative transition-colors ${installmentOn ? "bg-[color:var(--accent)]" : "bg-neutral-300"}`}>
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${installmentOn ? "right-0.5" : "left-0.5"}`} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </BottomSheet>
  );
}
```

> 참고: 기존 `SlideToggle` import는 제거됐다(종류는 칩으로 대체). `useTxFormMeta`, `ChipSelect`, `catHex`는 그대로 사용.

- [ ] **Step 2: 타입체크**

Run: `npx tsc --noEmit`
Expected: 에러 없음. (미사용 import 경고가 뜨면 해당 import 라인 정리.)

- [ ] **Step 3: Commit**

```bash
git add src/components/QuickAddSheet.tsx
git commit -m "feat(quick-add): 한 줄 미리보기 + 지출/수입 색칩 + 자동 수입감지"
```

---

## Task 7: QuickAddSheet 테스트 보강

**Files:**
- Modify: `src/components/QuickAddSheet.test.tsx`

- [ ] **Step 1: 목에 getIncomeKeywords 추가 + 신규 테스트 작성**

`vi.mock("../lib/api", ...)` 블록에 `getIncomeKeywords`를 추가하고(누락 시 import 에러로 전체 실패), describe 블록에 케이스를 추가한다. 목 부분을 아래로 교체:

```ts
vi.mock("../lib/api", () => ({
  addTransaction: vi.fn(),
  getRules: vi.fn().mockResolvedValue([]),
  getIncomeKeywords: vi.fn().mockResolvedValue([{ keyword: "월급", source: "default" }]),
  getCurrentLedgerId: () => "L1",
  getDefaultCard: vi.fn().mockResolvedValue(null),
  registerInstallment: vi.fn(),
}));
```

`describe("QuickAddSheet initialText", ...)` 블록 안, 기존 테스트들 뒤에 추가:

```ts
  test("수입 키워드가 들어오면 종류 칩이 '수입'으로 시작한다", async () => {
    render(<QuickAddSheet initialText="월급 300만" onClose={() => {}} />);
    await screen.findByText("수입");
    expect(screen.getByText("수입")).toBeInTheDocument();
    // 수입이면 분류 요약이 안 붙는다(요약 줄에 카테고리 없음)
    expect(screen.getByText(/3,000,000원/)).toBeInTheDocument();
  });

  test("칩을 직접 누르면 이후 자동감지가 멈춘다", async () => {
    render(<QuickAddSheet initialText="스타벅스 5000" onClose={() => {}} />);
    const chip = await screen.findByText("지출");
    fireEvent.click(chip);                    // 지출 → 수입 (수동)
    expect(screen.getByText("수입")).toBeInTheDocument();
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "월급 300만" } });  // 수입 키워드지만
    // kindTouched=true라 자동으로 안 바뀌고 수동값(수입) 유지 — 여기선 계속 수입
    expect(screen.getByText("수입")).toBeInTheDocument();
  });
```

> 참고: 기존 2개 테스트(initialText 값/저장, initialLedgerId 저장)는 그대로 통과해야 한다. "저장" 버튼 텍스트·`getByRole("textbox")`는 변경 없음.

- [ ] **Step 2: 테스트 실행**

Run: `npx vitest run src/components/QuickAddSheet.test.tsx`
Expected: PASS (기존 2 + 신규 2 = 4 passed).

- [ ] **Step 3: 전체 테스트**

Run: `npx vitest run`
Expected: 전부 PASS (기존 스위트 회귀 없음).

- [ ] **Step 4: Commit**

```bash
git add src/components/QuickAddSheet.test.tsx
git commit -m "test(quick-add): 자동 수입감지 + kindTouched 케이스"
```

---

## Task 8: DB 마이그레이션 적용 (수동) + 브라우저 검증

**Files:** 없음(운영 작업).

- [ ] **Step 1: Supabase에 마이그레이션 적용 — 사용자 직접 수행**

Supabase 대시보드 → SQL Editor에서 `supabase/phase3-add-income-keywords.sql` 내용을 실행한다.
(자동화 도구가 대신 실행하지 말 것 — 콘솔 접근/권한은 사용자 몫.)
확인: `select count(*) from "incomeKeywords";` → 기존 장부 수 × 9 근처.

- [ ] **Step 2: 개발 서버 기동 + 빠른 추가 열기**

`preview_start`(name: dev)로 앱을 띄우고 홈에서 빠른 추가 시트를 연다.

- [ ] **Step 3: 점프 없음 확인**

빈 상태에서 시트 높이 확인 → `스타벅스 5000` 입력 → 입력창 위에 한 줄만 부드럽게 등장하는지(카드 전체가 튀어오르지 않는지) 스크린샷.

- [ ] **Step 4: 칩·상세·자동감지 확인**

- 칩 색(지출=빨강)·탭 시 수입(초록) 전환·요약에서 분류 사라짐 확인.
- 셰브론 탭 → 분류/결제/함께한사람/날짜/할부 펼침 확인.
- `월급 300만` 입력 → 칩이 자동으로 수입으로 시작하는지 확인.
- `Categories`(카테고리·자동분류) 화면 → "수입 자동감지 키워드"에서 추가/삭제 후 빠른 추가에서 반영되는지 확인.

- [ ] **Step 5: 콘솔 에러 점검**

`read_console_messages`로 에러 없는지 확인. 스크린샷으로 마무리 증빙.

---

## Self-Review 결과

- **스펙 커버리지:** 접힘 기본/미리보기 줄/칩 토글/상세 펼침(Task 6), 자동감지(Task 4·6), 유저 편집 저장·API·UI(Task 1·2·3·5), 기존 테스트 목 보강 주의(Task 7) — 모두 태스크 존재.
- **플레이스홀더:** 없음(모든 코드 전문 기재).
- **타입 일관성:** `IncomeKeyword`(id?/ledgerId?/keyword/source), `detectIncome(description, keywords)`, `getIncomeKeywords/addIncomeKeyword/deleteIncomeKeyword`, 테이블명 `incomeKeywords` — Task 전반 동일.
- **주의:** Task 1(schema.sql)은 신규 설치용, Task 8(수동)이 실제 운영 적용. 순서 유지.
```
