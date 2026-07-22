# 구독 · 정기결제 관리 (중간안) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 매월 구독·정기결제를 관리하는 전용 화면과, 홈의 "이번 달 쓴 돈"에 `쓴 돈 + 고정 지출(구독) = 합계`를 구분 표시하는 기능을 추가한다. 실제 지출 거래·통계는 건드리지 않는다("고정 수입"과 동일한 투영 방식).

**Architecture:** 기존 `IncomeSource`(고정 수입)를 그대로 미러링한다 — `Subscription` 엔티티, Supabase `subscriptions` 테이블(동일 RLS), CRUD·훅·편집 시트·관리 화면. 홈은 구독 월합계를 별도로 합산해 구분 표시.

**Tech Stack:** React 18 + TypeScript, Tailwind, react-router-dom, Supabase.

**Note:** 브랜치 `claude/v3-supabase`. 타입체크/빌드는 Node 22: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"`.

**⚠️ 선행 조건:** Task 1의 `supabase/phase2-add-subscriptions.sql`를 **사용자가 Supabase SQL 편집기에서 직접 실행**해야 런타임 동작한다(에이전트는 DB 적용 불가). 코드 태스크는 마이그레이션 없이도 작성·타입체크·빌드 가능.

**참조 스펙:** `docs/superpowers/specs/2026-07-22-subscriptions-design.md`

---

## File Structure

- Create: `supabase/phase2-add-subscriptions.sql` — 테이블 + RLS (사용자 수동 적용).
- Modify: `src/types.ts` — `Subscription` 인터페이스.
- Modify: `src/lib/api.ts` — CRUD 4개.
- Modify: `src/hooks/useLiveData.ts` — `useSubscriptions`.
- Create: `src/components/SubscriptionEditSheet.tsx` — 추가/수정 시트.
- Create: `src/screens/Subscriptions.tsx` — 관리 화면.
- Modify: `src/App.tsx` — `/subscriptions` 라우트.
- Modify: `src/screens/Home.tsx` — 구독 합계 구분 표시 + 진입.
- Modify: `src/screens/Settings.tsx` — 구독 관리 링크.

---

## Task 1: 타입 + 마이그레이션 SQL

**Files:**
- Modify: `src/types.ts`
- Create: `supabase/phase2-add-subscriptions.sql`

- [ ] **Step 1: `Subscription` 타입 추가**

`src/types.ts`의 `IncomeSource` 인터페이스 정의 바로 아래에 추가:

```typescript
export interface Subscription {
  id?: string;
  ledgerId: string;
  name: string;
  amount: number;
  day: number; // 결제일 1-31
}
```

- [ ] **Step 2: 마이그레이션 SQL 작성**

Create `supabase/phase2-add-subscriptions.sql`:

```sql
-- 구독 · 정기결제 (incomeSources 미러링). 실제 거래는 만들지 않고 홈에 투영만 함.
create table if not exists "subscriptions" (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  name text not null,
  amount integer not null,
  day integer not null
);
alter table "subscriptions" enable row level security;
create policy "member subscriptions" on "subscriptions"
  for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));
```

- [ ] **Step 3: 타입체크**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx tsc --noEmit`
Expected: 에러 없음 (exit 0).

- [ ] **Step 4: 커밋**

```bash
git add src/types.ts supabase/phase2-add-subscriptions.sql
git commit -m "feat(v3-p2): Subscription 타입 + subscriptions 테이블 마이그레이션"
```

---

## Task 2: API CRUD + 훅

**Files:**
- Modify: `src/lib/api.ts`
- Modify: `src/hooks/useLiveData.ts`

- [ ] **Step 1: API 함수 추가**

`src/lib/api.ts` — import에 `Subscription` 추가. 기존 import 줄:

```typescript
import { Transaction, CategoryRule, Ledger, Card, LedgerMember, JoinRequest, Category, IncomeSource } from "../types";
```

를 다음으로 교체:

```typescript
import { Transaction, CategoryRule, Ledger, Card, LedgerMember, JoinRequest, Category, IncomeSource, Subscription } from "../types";
```

그리고 `deleteIncomeSource` 함수 정의 바로 아래에 추가:

```typescript
export async function listSubscriptions(ledgerId: string): Promise<Subscription[]> {
  const { data } = await supabase.from("subscriptions").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function addSubscription(ledgerId: string, name: string, amount: number, day: number) {
  await supabase.from("subscriptions").insert({ ledgerId, name, amount, day }); touch();
}
export async function updateSubscription(id: string, patch: Partial<Subscription>) {
  await supabase.from("subscriptions").update(patch).eq("id", id); touch();
}
export async function deleteSubscription(id: string) {
  await supabase.from("subscriptions").delete().eq("id", id); touch();
}
```

- [ ] **Step 2: 훅 추가**

`src/hooks/useLiveData.ts` — import에 `Subscription` 추가. 기존:

```typescript
import { Ledger, Transaction, Card, Category, LedgerMember, JoinRequest, IncomeSource, LedgerRole } from "../types";
```

를 다음으로 교체:

```typescript
import { Ledger, Transaction, Card, Category, LedgerMember, JoinRequest, IncomeSource, Subscription, LedgerRole } from "../types";
```

그리고 `useIncomeSources` 함수 바로 아래에 추가:

```typescript
export function useSubscriptions() {
  const id = useCurrentLedgerId();
  return useTable<Subscription>("subscriptions", id);
}
```

- [ ] **Step 3: 타입체크**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx tsc --noEmit`
Expected: 에러 없음 (exit 0).

- [ ] **Step 4: 커밋**

```bash
git add src/lib/api.ts src/hooks/useLiveData.ts
git commit -m "feat(v3-p2): subscriptions API CRUD + useSubscriptions 훅"
```

---

## Task 3: 편집 시트 + 관리 화면 + 라우트

**Files:**
- Create: `src/components/SubscriptionEditSheet.tsx`
- Create: `src/screens/Subscriptions.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: `SubscriptionEditSheet` 작성**

Create `src/components/SubscriptionEditSheet.tsx`:

```tsx
import { useState } from "react";
import CommaInput from "./CommaInput";

// 구독 항목 추가/수정 시트 (이름 · 금액 · 결제일)
export default function SubscriptionEditSheet({
  title,
  initialName,
  initialAmount,
  initialDay,
  onClose,
  onSave,
}: {
  title: string;
  initialName: string;
  initialAmount: number;
  initialDay: number;
  onClose: () => void;
  onSave: (name: string, amount: number, day: number) => void | Promise<void>;
}) {
  const [name, setName] = useState(initialName);
  const [amount, setAmount] = useState(initialAmount);
  const [day, setDay] = useState(initialDay);

  const valid = name.trim() && amount > 0 && day >= 1 && day <= 31;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <p className="text-[15px] font-medium mb-3">{title}</p>

        <label className="block text-[11px] text-neutral-400 mb-1">이름</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 넷플릭스" autoFocus
          className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-sm outline-none mb-3" />

        <label className="block text-[11px] text-neutral-400 mb-1">금액</label>
        <CommaInput value={amount} onCommit={setAmount} placeholder="0"
          className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-sm text-right outline-none mb-3" />

        <label className="block text-[11px] text-neutral-400 mb-1">결제일</label>
        <div className="flex items-center gap-1.5 text-sm mb-4">
          매월
          <input type="number" min={1} max={31} value={day} onChange={(e) => setDay(Number(e.target.value) || 1)}
            className="w-14 text-right border border-neutral-200 rounded px-2 py-1.5 outline-none" />
          일
        </div>

        <button onClick={() => valid && onSave(name.trim(), amount, day)} disabled={!valid}
          className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">
          <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: `Subscriptions` 화면 작성**

Create `src/screens/Subscriptions.tsx`:

```tsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { addSubscription, updateSubscription, deleteSubscription } from "../lib/api";
import { useSubscriptions, useCurrentLedgerId } from "../hooks/useLiveData";
import SubscriptionEditSheet from "../components/SubscriptionEditSheet";
import Header from "../components/Header";

type Editing = { id?: string; name: string; amount: number; day: number } | null;

export default function Subscriptions() {
  const nav = useNavigate();
  const lid = useCurrentLedgerId();
  const subs = useSubscriptions();
  const [editing, setEditing] = useState<Editing>(null);

  const monthly = subs.reduce((s, x) => s + x.amount, 0);

  return (
    <>
      <Header title="구독 · 정기결제" onBack={() => nav(-1)} />
      <div className="p-4">
        <div className="text-center mb-4">
          <p className="text-[13px] text-neutral-500">매월 고정 지출</p>
          <p className="text-3xl font-medium tracking-tight">
            {monthly.toLocaleString()}<span className="text-lg text-neutral-500">원</span>
          </p>
          {monthly > 0 && <p className="text-[11px] text-neutral-400 mt-1">연 {(monthly * 12).toLocaleString()}원</p>}
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-neutral-200">
            <span className="text-[11px] text-neutral-500">구독 목록</span>
            <button className="text-xs text-[color:var(--accent)] flex items-center gap-1"
              onClick={() => setEditing({ name: "", amount: 0, day: 1 })}>
              <i className="ti ti-plus text-sm" aria-hidden="true" /> 추가
            </button>
          </div>
          {subs.length === 0 && <p className="px-3 py-3 text-xs text-neutral-400">"추가"로 넷플릭스 등 정기결제를 등록하세요.</p>}
          {subs.map((s) => (
            <div key={s.id} className="flex items-center gap-2 px-3 py-2.5 text-sm border-b border-neutral-100 last:border-0">
              <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center shrink-0">
                <i className="ti ti-repeat text-base text-neutral-500" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="truncate">{s.name}</p>
                <p className="text-[11px] text-neutral-400">매월 {s.day}일</p>
              </div>
              <span className="text-sm font-medium">{s.amount.toLocaleString()}</span>
              <button aria-label="수정" onClick={() => setEditing({ id: s.id, name: s.name, amount: s.amount, day: s.day })}>
                <i className="ti ti-edit text-neutral-400 text-base" aria-hidden="true" />
              </button>
              <button aria-label="삭제" onClick={() => deleteSubscription(s.id!)}>
                <i className="ti ti-trash text-neutral-300 text-base" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {editing && (
        <SubscriptionEditSheet
          title={editing.id == null ? "구독 추가" : "구독 수정"}
          initialName={editing.name}
          initialAmount={editing.amount}
          initialDay={editing.day}
          onClose={() => setEditing(null)}
          onSave={async (name, amount, day) => {
            if (editing.id == null) { if (lid) await addSubscription(lid, name, amount, day); }
            else await updateSubscription(editing.id, { name, amount, day });
            setEditing(null);
          }}
        />
      )}
    </>
  );
}
```

- [ ] **Step 3: 라우트 추가**

`src/App.tsx` — import 추가(다른 screen import 옆):

```tsx
import Subscriptions from "./screens/Subscriptions";
```

`<Routes>` 안, `<Route path="/category-summary" ... />` 아래에 추가:

```tsx
        <Route path="/subscriptions" element={<Subscriptions />} />
```

- [ ] **Step 4: 타입체크**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx tsc --noEmit`
Expected: 에러 없음 (exit 0).

- [ ] **Step 5: 커밋**

```bash
git add src/components/SubscriptionEditSheet.tsx src/screens/Subscriptions.tsx src/App.tsx
git commit -m "feat(v3-p2): 구독 편집 시트 + 관리 화면 + 라우트"
```

---

## Task 4: 홈 구분 표시 + 설정 링크

**Files:**
- Modify: `src/screens/Home.tsx`
- Modify: `src/screens/Settings.tsx`

- [ ] **Step 1: 홈에 구독 훅 + 합계**

`src/screens/Home.tsx` — import 줄에 `useSubscriptions` 추가. 기존:

```tsx
import { useTransactions, useCurrentLedger, useCategories, useIncomeSources, useCards } from "../hooks/useLiveData";
```

를 다음으로 교체:

```tsx
import { useTransactions, useCurrentLedger, useCategories, useIncomeSources, useCards, useSubscriptions } from "../hooks/useLiveData";
```

그리고 `const spent = monthlyTotal(txs, y, m);` 줄 바로 아래에 추가:

```tsx
  const subscriptions = useSubscriptions();
  const subsTotal = subscriptions.reduce((s, x) => s + x.amount, 0);
```

- [ ] **Step 2: 홈 "쓴 돈" 카드에 구분 표시 블록 삽입**

`src/screens/Home.tsx` — "이번 달 쓴 돈" 카드를 교체. 기존:

```tsx
        <div className="bg-white border border-neutral-200 rounded-xl p-5 text-center">
        <p className="text-[13px] text-neutral-500">이번 달 쓴 돈</p>
        <p className="text-3xl font-medium tracking-tight">{spent.toLocaleString()}<span className="text-lg text-neutral-500">원</span></p>
        {prev > 0 && (
          <p className={`text-xs mt-1 ${pct >= 0 ? "text-red-500" : "text-green-600"}`}>
            지난달보다 {pct >= 0 ? "+" : ""}{pct}%
          </p>
        )}
      </div>
```

를 다음으로 교체:

```tsx
        <div className="bg-white border border-neutral-200 rounded-xl p-5">
        <div className="text-center">
        <p className="text-[13px] text-neutral-500">이번 달 쓴 돈</p>
        <p className="text-3xl font-medium tracking-tight">{spent.toLocaleString()}<span className="text-lg text-neutral-500">원</span></p>
        {prev > 0 && (
          <p className={`text-xs mt-1 ${pct >= 0 ? "text-red-500" : "text-green-600"}`}>
            지난달보다 {pct >= 0 ? "+" : ""}{pct}%
          </p>
        )}
        </div>
        {subsTotal > 0 && (
          <button onClick={() => nav("/subscriptions")} className="w-full mt-3 pt-3 border-t border-neutral-100 flex flex-col gap-1">
            <span className="flex items-center justify-between text-[13px] text-neutral-500">
              <span className="flex items-center gap-1"><i className="ti ti-repeat text-sm" aria-hidden="true" /> 고정 지출(구독)</span>
              <span>+{subsTotal.toLocaleString()}</span>
            </span>
            <span className="flex items-center justify-between text-sm font-medium">
              <span>합계</span><span>{(spent + subsTotal).toLocaleString()}원</span>
            </span>
          </button>
        )}
      </div>
```

- [ ] **Step 3: 설정에 구독 관리 링크 추가**

`src/screens/Settings.tsx` — 기존 "카테고리 · 자동분류 관리" 버튼:

```tsx
        <button onClick={() => nav("/categories")}
          className="w-full flex items-center justify-between bg-white border border-neutral-200 rounded-xl px-4 py-3.5 text-sm mb-3">
          <span>카테고리 · 자동분류 관리</span>
          <i className="ti ti-chevron-right text-neutral-400" aria-hidden="true" />
        </button>
```

바로 아래에 추가:

```tsx
        <button onClick={() => nav("/subscriptions")}
          className="w-full flex items-center justify-between bg-white border border-neutral-200 rounded-xl px-4 py-3.5 text-sm mb-3">
          <span>구독 · 정기결제 관리</span>
          <i className="ti ti-chevron-right text-neutral-400" aria-hidden="true" />
        </button>
```

- [ ] **Step 4: 타입체크**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx tsc --noEmit`
Expected: 에러 없음 (exit 0).

- [ ] **Step 5: 커밋**

```bash
git add src/screens/Home.tsx src/screens/Settings.tsx
git commit -m "feat(v3-p2): 홈 구독 구분 표시 + 설정 구독 관리 링크"
```

---

## Task 5: 전체 검증

**Files:** 없음 (검증만)

- [ ] **Step 1: 테스트 + 타입체크 + 빌드**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx vitest run && npx tsc --noEmit && npm run build`
Expected: 기존 테스트 전부 PASS, 빌드 성공(exit 0).

- [ ] **Step 2: 마이그레이션 적용 안내**

사용자에게 `supabase/phase2-add-subscriptions.sql`를 Supabase SQL 편집기에서 실행하도록 안내한다(에이전트가 적용 불가). 적용 전에는 구독 CRUD가 런타임에서 실패한다.

- [ ] **Step 3: 수동 확인 (마이그레이션 적용 후, 실제 앱)**

dev 서버(`npm run dev`) 후 로그인하여:
- 설정 → "구독 · 정기결제 관리" → 화면 진입.
- 구독 추가(이름·금액·결제일) → 목록·월 합계·연 합계 반영.
- 수정/삭제 동작.
- 홈 "이번 달 쓴 돈" 카드에 `고정 지출(구독) +N / 합계` 블록 표시, 탭 시 구독 화면 이동.
- 구독이 없으면 홈 블록 미표시, 실제 지출 통계는 변화 없음(구독 미포함).

- [ ] **Step 4: 최종 커밋 (필요 시)**

검증 중 수정이 있었으면 커밋. 없으면 스킵.

---

## Self-Review 결과

- **스펙 커버리지:** 데이터 모델·마이그레이션(Task 1), CRUD·훅(Task 2), 편집 시트·관리 화면·라우트(Task 3), 홈 구분 표시·설정 링크(Task 4), 검증·마이그레이션 안내(Task 5) — 스펙 전 항목 대응. 비목표(거래 기록/알림/카테고리)는 미포함(설계대로).
- **플레이스홀더:** 없음. 모든 코드 스텝에 완전한 코드·정확한 import 교체 포함.
- **타입 일관성:** `Subscription {id?, ledgerId, name, amount, day}`가 api CRUD·`useSubscriptions`·`SubscriptionEditSheet`(name/amount/day)·`Subscriptions` 화면·홈 `subsTotal`에서 일관. 라우트 `/subscriptions` 일치. `touch()`는 기존 api.ts 내 함수 재사용.
- **비고:** 새 순수 로직이 없어 단위 테스트 없음(고정수입 패턴과 동일, 스펙 명시). 검증은 타입체크+빌드+수동.
