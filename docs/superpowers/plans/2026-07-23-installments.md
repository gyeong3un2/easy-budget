# 할부 (월별 실제 거래 자동 기록, 가+나) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`).

**Goal:** 할부를 등록하면 매월 납입액이 실제 지출 거래로 자동 기록되고, 지출 시트(가)와 전용 화면(나) 둘 다에서 등록하며, 전용 화면에서 진행률·취소를 관리한다.

**Architecture:** 청구일·회차 로직은 순수 함수(TDD). `installments` 테이블 + 거래 `installmentId`/`installmentSeq`. 앱 부팅 1회 `catchUpInstallments`가 밀린 회차를 멱등 생성.

**Tech Stack:** React 18 + TS, Supabase, Vitest. **DB 마이그레이션 필요.**

**Note:** Node 22: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"`.

**참조 스펙:** `docs/superpowers/specs/2026-07-23-installments-design.md`

---

## Task 1: 순수 로직 `installments.ts` (TDD)

**Files:** Create `src/lib/installments.ts`, `src/lib/installments.test.ts`

- [ ] **Step 1: 실패 테스트**

Create `src/lib/installments.test.ts`:

```typescript
import { describe, test, expect } from "vitest";
import { installmentChargeDate, dueInstallmentSeqs, installmentPaidCount, isInstallmentChargedIn } from "./installments";

describe("installmentChargeDate", () => {
  test("seq만큼 개월 더함", () => {
    expect(installmentChargeDate("2026-05-25", 1)).toBe("2026-05-25");
    expect(installmentChargeDate("2026-05-25", 3)).toBe("2026-07-25");
  });
  test("월말 초과 시 그 달 말일로 클램프", () => {
    expect(installmentChargeDate("2026-01-31", 2)).toBe("2026-02-28");
  });
});

describe("dueInstallmentSeqs", () => {
  test("시작 후 경과 회차 중 미생성분", () => {
    expect(dueInstallmentSeqs("2026-05-01", 12, [], 2026, 7)).toEqual([1, 2, 3]);
    expect(dueInstallmentSeqs("2026-05-01", 12, [1, 2], 2026, 7)).toEqual([3]);
  });
  test("시작 전이면 없음", () => {
    expect(dueInstallmentSeqs("2026-05-01", 12, [], 2026, 4)).toEqual([]);
  });
  test("종료 후엔 전체(미생성분)", () => {
    expect(dueInstallmentSeqs("2026-05-01", 3, [], 2028, 1)).toEqual([1, 2, 3]);
  });
});

describe("installmentPaidCount / isInstallmentChargedIn", () => {
  test("진행 회차", () => {
    expect(installmentPaidCount("2026-05-01", 12, 2026, 7)).toBe(3);
    expect(installmentPaidCount("2026-05-01", 12, 2026, 4)).toBe(0);
    expect(installmentPaidCount("2026-05-01", 3, 2028, 1)).toBe(3);
  });
  test("이번 달 청구 여부", () => {
    expect(isInstallmentChargedIn("2026-05-01", 12, 2026, 7)).toBe(true);
    expect(isInstallmentChargedIn("2026-05-01", 3, 2026, 9)).toBe(false); // 종료(8월까지 3회)
    expect(isInstallmentChargedIn("2026-05-01", 3, 2026, 4)).toBe(false); // 시작 전
  });
});
```

- [ ] **Step 2: 실패 확인** — `npx vitest run src/lib/installments.test.ts` → FAIL(모듈 없음).

- [ ] **Step 3: 구현**

Create `src/lib/installments.ts`:

```typescript
const pad = (n: number) => String(n).padStart(2, "0");

// seq번째 납입일: 시작월 + (seq-1)개월. 일은 유지하되 월말 초과 시 그 달 말일로 클램프.
export function installmentChargeDate(startDate: string, seq: number): string {
  const [y, m, d] = startDate.split("-").map(Number);
  const base = new Date(y, (m - 1) + (seq - 1), 1);
  const yy = base.getFullYear(), mm = base.getMonth();
  const lastDay = new Date(yy, mm + 1, 0).getDate();
  return `${yy}-${pad(mm + 1)}-${pad(Math.min(d, lastDay))}`;
}

function elapsed(startDate: string, year: number, month: number): number {
  const [sy, sm] = startDate.split("-").map(Number);
  return (year - sy) * 12 + (month - sm);
}

// (year,month) 기준 아직 안 만든 납입 회차(1-based).
export function dueInstallmentSeqs(startDate: string, months: number, existingSeqs: number[], year: number, month: number): number[] {
  const dueCount = Math.max(0, Math.min(elapsed(startDate, year, month) + 1, months));
  const have = new Set(existingSeqs);
  const out: number[] = [];
  for (let s = 1; s <= dueCount; s++) if (!have.has(s)) out.push(s);
  return out;
}

// 현재까지 청구된 회차 수(진행률용).
export function installmentPaidCount(startDate: string, months: number, year: number, month: number): number {
  return Math.max(0, Math.min(elapsed(startDate, year, month) + 1, months));
}

// (year,month)에 이 할부가 청구되는가.
export function isInstallmentChargedIn(startDate: string, months: number, year: number, month: number): boolean {
  const e = elapsed(startDate, year, month);
  return e >= 0 && e < months;
}
```

- [ ] **Step 4: 통과 확인** — `npx vitest run src/lib/installments.test.ts` → PASS.

- [ ] **Step 5: 커밋**

```bash
git add src/lib/installments.ts src/lib/installments.test.ts
git commit -m "feat(v3): 할부 청구일·회차 순수 함수 + 테스트"
```

---

## Task 2: 타입 + 마이그레이션

**Files:** Modify `src/types.ts`; Create `supabase/phase3-add-installments.sql`

- [ ] **Step 1: 타입**

`src/types.ts`의 `Transaction`에 필드 2개 추가(`settlement?` 줄 아래):

```typescript
  installmentId?: string;   // 할부 거래면 소속 할부 id
  installmentSeq?: number;  // 몇 번째 납입(1-based)
```

그리고 `Subscription` 아래에 추가:

```typescript
export interface Installment {
  id?: string;
  ledgerId: string;
  name: string;
  monthlyAmount: number;
  months: number;
  startDate: string; // yyyy-mm-dd 첫 납입일
  category: string;
}
```

- [ ] **Step 2: 마이그레이션**

Create `supabase/phase3-add-installments.sql`:

```sql
create table if not exists "installments" (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  name text not null,
  "monthlyAmount" integer not null,
  months integer not null,
  "startDate" date not null,
  category text not null
);
alter table "installments" enable row level security;
create policy "member installments" on "installments"
  for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));

alter table transactions add column if not exists "installmentId" uuid references installments(id) on delete set null;
alter table transactions add column if not exists "installmentSeq" integer;
```

- [ ] **Step 3: 타입체크** — `npx tsc --noEmit` → 통과.

- [ ] **Step 4: 커밋**

```bash
git add src/types.ts supabase/phase3-add-installments.sql
git commit -m "feat(v3): Installment 타입 + 거래 installmentId/Seq + 마이그레이션"
```

---

## Task 3: API (CRUD + catch-up + register)

**Files:** Modify `src/lib/api.ts`

- [ ] **Step 1: import + 헬퍼**

`src/lib/api.ts` import에 `Installment` 추가:

```typescript
import { Transaction, CategoryRule, Ledger, Card, LedgerMember, JoinRequest, Category, IncomeSource, Subscription, Installment } from "../types";
```

할부 로직 import 추가:

```typescript
import { dueInstallmentSeqs, installmentChargeDate } from "./installments";
```

`deleteSubscription` 아래에 추가:

```typescript
export async function getMyMemberId(ledgerId: string): Promise<string | undefined> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return undefined;
  const { data } = await supabase.from("ledger_members").select("id").eq("ledgerId", ledgerId).eq("userId", user.id).maybeSingle();
  return data?.id;
}

export async function listInstallments(ledgerId: string): Promise<Installment[]> {
  const { data } = await supabase.from("installments").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function deleteInstallment(id: string) {
  await supabase.from("installments").delete().eq("id", id); touch();
}

// 부팅/등록 시: 모든 할부의 밀린 회차 거래를 멱등 생성.
export async function catchUpInstallments(ledgerId: string): Promise<void> {
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth() + 1;
  const insts = await listInstallments(ledgerId);
  if (insts.length === 0) return;
  const createdBy = await getMyMemberId(ledgerId);
  const { data } = await supabase.from("transactions")
    .select("installmentId,installmentSeq").eq("ledgerId", ledgerId).not("installmentId", "is", null);
  const bySeq = new Map<string, number[]>();
  for (const r of (data ?? []) as { installmentId: string; installmentSeq: number }[]) {
    const arr = bySeq.get(r.installmentId) ?? [];
    arr.push(r.installmentSeq);
    bySeq.set(r.installmentId, arr);
  }
  const rows: Omit<Transaction, "id" | "createdAt">[] = [];
  for (const it of insts) {
    for (const seq of dueInstallmentSeqs(it.startDate, it.months, bySeq.get(it.id!) ?? [], y, m)) {
      rows.push({
        ledgerId, kind: "expense", amount: it.monthlyAmount,
        description: `${it.name} (할부 ${seq}/${it.months})`, category: it.category,
        rawText: "", date: installmentChargeDate(it.startDate, seq),
        createdBy, participantMemberIds: [],
        installmentId: it.id, installmentSeq: seq,
      });
    }
  }
  if (rows.length) { await supabase.from("transactions").insert(rows); touch(); }
}

// 할부 등록: installment 저장 + 즉시 밀린 회차 보충.
export async function registerInstallment(f: {
  ledgerId: string; name: string; total: number; months: number; startDate: string; category: string;
}): Promise<string> {
  const monthlyAmount = Math.round(f.total / f.months);
  const { data } = await supabase.from("installments")
    .insert({ ledgerId: f.ledgerId, name: f.name, monthlyAmount, months: f.months, startDate: f.startDate, category: f.category })
    .select("id").single();
  const id = (data as { id: string }).id;
  await catchUpInstallments(f.ledgerId);
  return id;
}
```

- [ ] **Step 2: 타입체크** — `npx tsc --noEmit` → 통과.

- [ ] **Step 3: 커밋**

```bash
git add src/lib/api.ts
git commit -m "feat(v3): 할부 API(CRUD·catchUpInstallments·registerInstallment·getMyMemberId)"
```

---

## Task 4: 훅 + 라우트 + 부팅 보충

**Files:** Modify `src/hooks/useLiveData.ts`, `src/App.tsx`

- [ ] **Step 1: 훅**

`src/hooks/useLiveData.ts` import에 `Installment` 추가(types import 줄), 그리고 `useSubscriptions` 아래에 추가:

```typescript
export function useInstallments() {
  const id = useCurrentLedgerId();
  return useTable<Installment>("installments", id);
}
```

- [ ] **Step 2: 라우트 + 부팅 catch-up**

`src/App.tsx` — import 추가:

```tsx
import Installments from "./screens/Installments";
import { catchUpInstallments } from "./lib/api";
import { useEffect } from "react";
```

컴포넌트 본문에서 `const gate = useLedgerGate(...)` 아래에 부팅 보충 effect 추가:

```tsx
  useEffect(() => { if (gate.id) catchUpInstallments(gate.id); }, [gate.id]);
```

`<Route path="/subscriptions" ... />` 아래에 라우트 추가:

```tsx
        <Route path="/installments" element={<Installments />} />
```

- [ ] **Step 3: 타입체크** — Installments 화면이 아직 없어 에러 남(Task 5에서 생성). import만 먼저 두지 말고 Task 5 후 함께 타입체크. **이 태스크 커밋은 Task 5 직후.**

(이 태스크는 Task 5와 함께 타입체크/커밋한다.)

---

## Task 5: 할부 화면 + 등록 시트 (+ Task 4 함께 검증)

**Files:** Create `src/components/InstallmentEditSheet.tsx`, `src/screens/Installments.tsx`

- [ ] **Step 1: `InstallmentEditSheet`**

Create `src/components/InstallmentEditSheet.tsx`:

```tsx
import { useState } from "react";
import CommaInput from "./CommaInput";
import ChipSelect from "./ChipSelect";
import { useCategories } from "../hooks/useLiveData";
import { installmentChargeDate } from "../lib/installments";

const today = () => new Date().toISOString().slice(0, 10);

// 할부 등록 시트 (이름 · 총액 · 개월 · 첫 결제일 · 카테고리)
export default function InstallmentEditSheet({ onClose, onSave }: {
  onClose: () => void;
  onSave: (f: { name: string; total: number; months: number; startDate: string; category: string }) => void | Promise<void>;
}) {
  const categories = useCategories();
  const [name, setName] = useState("");
  const [total, setTotal] = useState(0);
  const [months, setMonths] = useState(3);
  const [startDate, setStartDate] = useState(today());
  const [category, setCategory] = useState("");
  const cat = category || categories[0]?.name || "기타";
  const valid = name.trim() && total > 0 && months >= 2;
  const monthly = months >= 1 ? Math.round(total / months) : 0;
  const endLabel = installmentChargeDate(startDate, months).slice(0, 7);

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <p className="text-[15px] font-medium mb-3">할부 추가</p>

        <label className="block text-[11px] text-neutral-400 mb-1">이름</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 아이폰15" autoFocus
          className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-sm outline-none mb-3" />

        <div className="flex gap-2 mb-3">
          <div className="flex-1">
            <label className="block text-[11px] text-neutral-400 mb-1">총액</label>
            <CommaInput value={total} onCommit={setTotal} placeholder="0"
              className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-sm outline-none" />
          </div>
          <div className="w-24">
            <label className="block text-[11px] text-neutral-400 mb-1">개월</label>
            <input type="number" min={2} max={60} value={months} onChange={(e) => setMonths(Number(e.target.value) || 2)}
              className="w-full px-3 py-2.5 border border-neutral-200 rounded-xl text-sm text-right outline-none" />
          </div>
        </div>

        <label className="block text-[11px] text-neutral-400 mb-1">첫 결제일</label>
        <div className="flex items-center px-3.5 py-2 border border-neutral-200 rounded-xl mb-3 text-sm">
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full outline-none bg-transparent" />
        </div>

        {categories.length > 0 && (
          <>
            <label className="block text-[11px] text-neutral-400 mb-1">분류</label>
            <div className="mb-3">
              <ChipSelect options={categories.map((c) => ({ id: c.name, label: c.name }))}
                isActive={(id) => id === cat} onPick={setCategory} />
            </div>
          </>
        )}

        <div className="bg-[color:var(--bg-accent)] rounded-xl p-2.5 text-center text-[12px] text-[color:var(--text-accent)] mb-3">
          월 {monthly.toLocaleString()}원 · {endLabel} 종료
        </div>

        <button onClick={() => { if (valid) onSave({ name: name.trim(), total, months, startDate, category: cat }); }} disabled={!valid}
          className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">
          <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
        </button>
      </div>
    </div>
  );
}
```

> 주의: `--text-accent`는 CDS 토큰이 아니라 앱 CSS엔 없음 → `text-[color:var(--accent)]` 사용. 위 요약 박스 클래스는 `text-[color:var(--accent)]`로.

- [ ] **Step 2: `Installments` 화면**

Create `src/screens/Installments.tsx`:

```tsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useInstallments, useCategories } from "../hooks/useLiveData";
import { getCurrentLedgerId, registerInstallment, deleteInstallment } from "../lib/api";
import { installmentPaidCount, isInstallmentChargedIn } from "../lib/installments";
import InstallmentEditSheet from "../components/InstallmentEditSheet";
import Header from "../components/Header";

export default function Installments() {
  const nav = useNavigate();
  const insts = useInstallments();
  const categories = useCategories();
  const [adding, setAdding] = useState(false);
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const iconOf = (name: string) => categories.find((c) => c.name === name)?.icon ?? "calendar-repeat";
  const thisMonth = insts.filter((it) => isInstallmentChargedIn(it.startDate, it.months, y, m)).reduce((s, it) => s + it.monthlyAmount, 0);

  return (
    <>
      <Header title="할부" onBack={() => nav(-1)} />
      <div className="p-4">
        <div className="text-center mb-4">
          <p className="text-[13px] text-neutral-500">이번 달 할부금</p>
          <p className="text-3xl font-medium tracking-tight">{thisMonth.toLocaleString()}<span className="text-lg text-neutral-500">원</span></p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-neutral-200">
            <span className="text-[11px] text-neutral-500">진행 중인 할부</span>
            <button className="text-xs text-[color:var(--accent)] flex items-center gap-1" onClick={() => setAdding(true)}>
              <i className="ti ti-plus text-sm" aria-hidden="true" /> 추가
            </button>
          </div>
          {insts.length === 0 && <p className="px-3 py-3 text-xs text-neutral-400">"추가"로 할부를 등록하면 매월 지출로 자동 기록돼요.</p>}
          {insts.map((it) => {
            const paid = installmentPaidCount(it.startDate, it.months, y, m);
            const done = paid >= it.months;
            return (
              <div key={it.id} className="px-3 py-2.5 border-b border-neutral-100 last:border-0">
                <div className="flex items-center gap-2 mb-1.5">
                  <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center shrink-0">
                    <i className={`ti ti-${iconOf(it.category)} text-base text-neutral-500`} aria-hidden="true" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm truncate">{it.name}{done && <span className="text-[10px] text-neutral-400"> · 완료</span>}</p>
                    <p className="text-[11px] text-neutral-400">{paid}/{it.months}개월 · {it.startDate.slice(8)}일</p>
                  </div>
                  <span className="text-sm font-medium">{it.monthlyAmount.toLocaleString()}</span>
                  <button aria-label="할부 취소" onClick={() => { if (confirm(`'${it.name}' 할부를 취소할까요? 이미 기록된 지출은 그대로 남아요.`)) deleteInstallment(it.id!); }}>
                    <i className="ti ti-trash text-neutral-300 text-base" aria-hidden="true" />
                  </button>
                </div>
                <div className="h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${Math.round((paid / it.months) * 100)}%`, background: "var(--accent)" }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {adding && (
        <InstallmentEditSheet
          onClose={() => setAdding(false)}
          onSave={async (f) => {
            const lid = getCurrentLedgerId();
            if (lid) await registerInstallment({ ledgerId: lid, ...f });
            setAdding(false);
          }}
        />
      )}
    </>
  );
}
```

- [ ] **Step 3: 타입체크 + 빌드** — `npx tsc --noEmit && npm run build` → 통과(Task 4 라우트 포함).

- [ ] **Step 4: 커밋 (Task 4+5)**

```bash
git add src/hooks/useLiveData.ts src/App.tsx src/components/InstallmentEditSheet.tsx src/screens/Installments.tsx
git commit -m "feat(v3): 할부 화면·등록 시트 + 라우트 + 부팅 보충 + useInstallments"
```

---

## Task 6: 가 — QuickAddSheet 할부 토글

**Files:** Modify `src/components/QuickAddSheet.tsx`

- [ ] **Step 1: import + 상태**

`src/components/QuickAddSheet.tsx` — api import에 `registerInstallment` 추가:

```typescript
import { addTransaction, getRules, getCurrentLedgerId, getDefaultCard, registerInstallment } from "../lib/api";
```

상태 추가(`const [showDetail, ...` 근처):

```typescript
  const [installmentOn, setInstallmentOn] = useState(false);
  const [months, setMonths] = useState(3);
```

- [ ] **Step 2: save 분기**

`save()`에서 `if (parsed.amount == null || parsed.amount <= 0) return;` 및 `if (!ledgerId) return;` 이후, 기존 `await addTransaction({...})` 앞에 할부 분기 추가:

```typescript
    if (!isIncome && installmentOn && months >= 2) {
      await registerInstallment({ ledgerId, name: parsed.description, total: parsed.amount, months, startDate: date, category });
      onClose();
      return;
    }
```

- [ ] **Step 3: 토글 UI**

카테고리 칩 블록(`{!isIncome && (<div className="mb-2.5"><ChipSelect .../></div>)}`) 바로 아래에 추가:

```tsx
        {!isIncome && (
          <div className="flex items-center justify-between px-3.5 py-2 border border-neutral-200 rounded-xl mb-2.5">
            <span className="flex items-center gap-1.5 text-sm text-neutral-600"><i className="ti ti-calendar-repeat text-base" aria-hidden="true" /> 할부</span>
            <div className="flex items-center gap-2">
              {installmentOn && (
                <span className="flex items-center gap-1 text-xs text-neutral-500">
                  <input type="number" min={2} max={60} value={months} onChange={(e) => setMonths(Number(e.target.value) || 2)}
                    className="w-12 text-right border border-neutral-200 rounded px-1.5 py-1 outline-none" />개월
                  <span className="text-[color:var(--accent)] font-medium">· 월 {Math.round((parsed.amount ?? 0) / months).toLocaleString()}</span>
                </span>
              )}
              <button onClick={() => setInstallmentOn((v) => !v)}
                className={`w-10 h-5 rounded-full relative transition-colors ${installmentOn ? "bg-[color:var(--accent)]" : "bg-neutral-300"}`}>
                <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${installmentOn ? "right-0.5" : "left-0.5"}`} />
              </button>
            </div>
          </div>
        )}
```

- [ ] **Step 4: 저장 버튼 라벨(선택)** — 할부 ON이면 버튼 텍스트를 "저장 (N개월 할부)"로. 기존 저장 버튼의 텍스트 노드를 교체:

```tsx
          <i className="ti ti-check text-lg" aria-hidden="true" /> {!isIncome && installmentOn ? `${months}개월 할부 등록` : "저장"}
```

- [ ] **Step 5: 타입체크 + 빌드** — 통과.

- [ ] **Step 6: 커밋**

```bash
git add src/components/QuickAddSheet.tsx
git commit -m "feat(v3): 지출 입력에 할부 토글(가) — registerInstallment 연결"
```

---

## Task 7: 홈 할부 진입 카드

**Files:** Modify `src/screens/Home.tsx`

- [ ] **Step 1: import + 합계**

`import { fixedTotalForMonth } from "../lib/subscriptions";` 아래에 추가:

```tsx
import { isInstallmentChargedIn } from "../lib/installments";
```

`useSubscriptions` import에 `useInstallments` 추가(hooks import 줄), 그리고 `const subsThisMonth = ...` 아래:

```tsx
  const installments = useInstallments();
  const instThisMonth = installments.filter((it) => isInstallmentChargedIn(it.startDate, it.months, y, m)).reduce((s, it) => s + it.monthlyAmount, 0);
```

- [ ] **Step 2: 진입 카드**

고정 지출 진입 카드(빈/있음 분기) 블록 바로 아래에 추가:

```tsx
      {installments.length > 0 && (
        <button onClick={() => nav("/installments")}
          className="w-full mt-3 bg-white border border-neutral-200 rounded-xl p-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-[10px] bg-[color:var(--bg-accent)] flex items-center justify-center shrink-0">
            <i className="ti ti-calendar-repeat text-lg text-[color:var(--accent)]" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0 text-left">
            <p className="text-[13px] font-medium">할부</p>
            <p className="text-[11px] text-neutral-400">{installments.length}건 · 이번 달</p>
          </div>
          <span className="text-[13px] font-medium">{instThisMonth > 0 ? `${instThisMonth.toLocaleString()}원` : "없음"}</span>
          <i className="ti ti-chevron-right text-neutral-300 text-lg" aria-hidden="true" />
        </button>
      )}
```

- [ ] **Step 3: 타입체크 + 빌드** — 통과.

- [ ] **Step 4: 커밋**

```bash
git add src/screens/Home.tsx
git commit -m "feat(v3): 홈 할부 진입 카드"
```

---

## Task 8: 전체 검증

- [ ] **Step 1:** `npx vitest run && npx tsc --noEmit && npm run build` → 전부 통과.
- [ ] **Step 2(마이그레이션):** 사용자에게 `supabase/phase3-add-installments.sql` 실행 안내.
- [ ] **Step 3(수동, 마이그레이션 후):**
  - 가: 지출 입력에서 "아이폰 120만" + 할부 12개월 토글 저장 → 이번 달 -10만 거래 생김, 홈 쓴 돈·카테고리요약 반영, 할부 화면 1/12.
  - 나: 할부 화면 추가로 등록 → 동일 확인.
  - startDate를 몇 달 전으로 등록 → 부팅 보충으로 여러 회차가 한 번에 생성되는지.
  - 취소 → 과거 거래 남고(할부 표시만 사라짐) 목록에서 제거.

---

## Self-Review

- **스펙 커버리지:** 순수 로직(T1), 스키마(T2), API·catch-up·register(T3), 훅·라우트·부팅(T4), 화면·시트(T5), 가 토글(T6), 홈 카드(T7). 대응 완료.
- **플레이스홀더:** 없음(순수 로직·핵심 API 전체 코드 포함).
- **타입 일관성:** `Installment` 필드·`registerInstallment` 인자·`dueInstallmentSeqs`/`installmentChargeDate`/`installmentPaidCount`/`isInstallmentChargedIn` 시그니처가 api·화면·홈에서 일치. tx `installmentId/Seq`가 insert row와 타입에 존재.
- **비고:** Task4는 화면 없이는 타입 에러 → Task5와 함께 검증/커밋(플랜에 명시). `catchUpInstallments` insert는 배열 bulk insert. 요약 박스는 `--text-accent` 대신 `var(--accent)` 사용.
