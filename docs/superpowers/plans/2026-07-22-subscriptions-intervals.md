# 고정 지출 주기 확장 (매월/매년/N개월) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`).

**Goal:** 고정 지출을 매월뿐 아니라 매년·N개월마다 반복되도록 확장한다. "이번 달 청구되는 것만" 합산해 홈/화면에 표시한다. 할부는 제외(다음 스펙).

**Architecture:** 청구 판정을 순수 함수(`chargedInMonth`/`fixedTotalForMonth`/`intervalLabel`)로 뽑아 TDD. 데이터 모델은 `day` → `intervalMonths` + `startDate`. 편집 시트에 주기 세그먼트 추가.

**Tech Stack:** React 18 + TS, Tailwind, Supabase, Vitest.

**Note:** Node 22: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"`. 마이그레이션은 사용자가 Supabase에서 재실행해야 함(테이블 스키마 변경).

**참조 스펙:** `docs/superpowers/specs/2026-07-22-subscriptions-design.md`

---

## Task 1: 청구 판정 순수 함수 (TDD)

**Files:** Create `src/lib/subscriptions.ts`, `src/lib/subscriptions.test.ts`

- [ ] **Step 1: 실패 테스트**

Create `src/lib/subscriptions.test.ts`:

```typescript
import { describe, test, expect } from "vitest";
import { chargedInMonth, fixedTotalForMonth, intervalLabel } from "./subscriptions";
import { Subscription } from "../types";

const sub = (p: Partial<Subscription>): Subscription => ({
  ledgerId: "l", name: "x", amount: 1000, intervalMonths: 1, startDate: "2026-01-15", ...p,
});

describe("chargedInMonth", () => {
  test("매월: 시작 이후 모든 달 true, 시작 이전 false", () => {
    const s = sub({ intervalMonths: 1, startDate: "2026-03-10" });
    expect(chargedInMonth(s, 2026, 3)).toBe(true);
    expect(chargedInMonth(s, 2026, 4)).toBe(true);
    expect(chargedInMonth(s, 2027, 1)).toBe(true);
    expect(chargedInMonth(s, 2026, 2)).toBe(false);
  });
  test("매년: 같은 달만 true", () => {
    const s = sub({ intervalMonths: 12, startDate: "2026-03-10" });
    expect(chargedInMonth(s, 2026, 3)).toBe(true);
    expect(chargedInMonth(s, 2027, 3)).toBe(true);
    expect(chargedInMonth(s, 2026, 4)).toBe(false);
  });
  test("분기(3개월): 연 경계 넘어도 정확", () => {
    const s = sub({ intervalMonths: 3, startDate: "2026-11-05" });
    expect(chargedInMonth(s, 2026, 11)).toBe(true);
    expect(chargedInMonth(s, 2027, 2)).toBe(true);
    expect(chargedInMonth(s, 2027, 5)).toBe(true);
    expect(chargedInMonth(s, 2027, 1)).toBe(false);
  });
});

describe("fixedTotalForMonth", () => {
  test("이번 달 청구되는 것만 합산", () => {
    const subs = [
      sub({ amount: 10000, intervalMonths: 1, startDate: "2026-01-01" }),
      sub({ amount: 50000, intervalMonths: 12, startDate: "2026-03-01" }),
      sub({ amount: 30000, intervalMonths: 3, startDate: "2026-01-01" }),
    ];
    expect(fixedTotalForMonth(subs, 2026, 7)).toBe(40000);
  });
  test("빈 배열 → 0", () => {
    expect(fixedTotalForMonth([], 2026, 7)).toBe(0);
  });
});

describe("intervalLabel", () => {
  test("1→매월, 12→매년, 기타→N개월마다", () => {
    expect(intervalLabel(sub({ intervalMonths: 1 }))).toBe("매월");
    expect(intervalLabel(sub({ intervalMonths: 12 }))).toBe("매년");
    expect(intervalLabel(sub({ intervalMonths: 3 }))).toBe("3개월마다");
  });
});
```

- [ ] **Step 2: 실패 확인** — `npx vitest run src/lib/subscriptions.test.ts` → FAIL (모듈 없음).

- [ ] **Step 3: 구현**

Create `src/lib/subscriptions.ts`:

```typescript
import { Subscription } from "../types";

// (year,month)에 이 항목이 청구되는가? startDate에서 intervalMonths씩 더한 달 중 하나면 true.
export function chargedInMonth(sub: Subscription, year: number, month: number): boolean {
  const [sy, sm] = sub.startDate.split("-").map(Number);
  const diff = (year - sy) * 12 + (month - sm);
  return diff >= 0 && diff % sub.intervalMonths === 0;
}

// 이번 달 실제 청구되는 고정 지출 합계.
export function fixedTotalForMonth(subs: Subscription[], year: number, month: number): number {
  return subs.filter((s) => chargedInMonth(s, year, month)).reduce((a, s) => a + s.amount, 0);
}

// 주기 라벨.
export function intervalLabel(sub: Subscription): string {
  if (sub.intervalMonths === 1) return "매월";
  if (sub.intervalMonths === 12) return "매년";
  return `${sub.intervalMonths}개월마다`;
}
```

- [ ] **Step 4: 통과 확인** — `npx vitest run src/lib/subscriptions.test.ts` → PASS.

- [ ] **Step 5: 커밋**

```bash
git add src/lib/subscriptions.ts src/lib/subscriptions.test.ts
git commit -m "feat(v3-p2): 고정 지출 청구 판정 순수 함수 + 테스트"
```

---

## Task 2: 타입 + 마이그레이션 재작성

**Files:** Modify `src/types.ts`, `supabase/phase2-add-subscriptions.sql`

- [ ] **Step 1: 타입 변경**

`src/types.ts`의 `Subscription`을 교체:

```typescript
export interface Subscription {
  id?: string;
  ledgerId: string;
  name: string;
  amount: number;          // 1회 청구액
  intervalMonths: number;  // 1=매월, 3=분기, 12=매년, N=직접
  startDate: string;       // yyyy-mm-dd, 기준 결제일
}
```

- [ ] **Step 2: 마이그레이션 재작성**

`supabase/phase2-add-subscriptions.sql` 전체 교체:

```sql
-- 고정 지출(정기). 매월/매년/N개월 주기. 실제 거래는 만들지 않고 홈에 투영만 함.
create table if not exists "subscriptions" (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  name text not null,
  amount integer not null,
  "intervalMonths" integer not null default 1,
  "startDate" date not null
);
alter table "subscriptions" enable row level security;
create policy "member subscriptions" on "subscriptions"
  for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));
```

- [ ] **Step 3: 타입체크** — `npx tsc --noEmit` → api/screen에서 `day` 사용으로 **에러가 남** (Task 3에서 해소). 이 시점 에러는 예상된 것.

- [ ] **Step 4: 커밋**

```bash
git add src/types.ts supabase/phase2-add-subscriptions.sql
git commit -m "feat(v3-p2): Subscription 모델을 주기(intervalMonths+startDate)로 확장"
```

---

## Task 3: API addSubscription 시그니처 변경

**Files:** Modify `src/lib/api.ts`

- [ ] **Step 1: 교체**

`src/lib/api.ts`의 `addSubscription`을 교체:

```typescript
export async function addSubscription(ledgerId: string, name: string, amount: number, intervalMonths: number, startDate: string) {
  await supabase.from("subscriptions").insert({ ledgerId, name, amount, intervalMonths, startDate }); touch();
}
```

(`list`/`update`/`delete`는 변경 없음 — `update`는 `Partial<Subscription>`이라 그대로 동작.)

- [ ] **Step 2: 커밋** (타입체크는 화면 수정 후 Task 5에서 통과)

```bash
git add src/lib/api.ts
git commit -m "feat(v3-p2): addSubscription 시그니처 (intervalMonths, startDate)"
```

---

## Task 4: 편집 시트 주기 지원

**Files:** Modify `src/components/SubscriptionEditSheet.tsx` (전체 교체)

- [ ] **Step 1: 전체 교체**

```tsx
import { useState } from "react";
import CommaInput from "./CommaInput";

const pad = (n: number) => String(n).padStart(2, "0");
type Mode = "monthly" | "yearly" | "custom";

// 고정 지출 항목 추가/수정 시트 (이름 · 금액 · 주기 · 기준 결제일)
export default function SubscriptionEditSheet({
  title, initialName, initialAmount, initialIntervalMonths, initialStartDate, onClose, onSave,
}: {
  title: string;
  initialName: string;
  initialAmount: number;
  initialIntervalMonths: number;
  initialStartDate: string;
  onClose: () => void;
  onSave: (name: string, amount: number, intervalMonths: number, startDate: string) => void | Promise<void>;
}) {
  const now = new Date();
  const curY = now.getFullYear();
  const curM = now.getMonth() + 1;
  const [, sm, sd] = initialStartDate.split("-").map(Number);

  const initMode: Mode = initialIntervalMonths === 1 ? "monthly" : initialIntervalMonths === 12 ? "yearly" : "custom";
  const [name, setName] = useState(initialName);
  const [amount, setAmount] = useState(initialAmount);
  const [mode, setMode] = useState<Mode>(initMode);
  const [day, setDay] = useState(sd || 1);
  const [month, setMonth] = useState(initMode === "yearly" ? (sm || 1) : curM);
  const [intervalN, setIntervalN] = useState(initMode === "custom" ? initialIntervalMonths : 2);
  const [customDate, setCustomDate] = useState(initMode === "custom" ? initialStartDate : `${curY}-${pad(curM)}-${pad(sd || 1)}`);

  function compute(): { intervalMonths: number; startDate: string } {
    if (mode === "monthly") return { intervalMonths: 1, startDate: `${curY}-${pad(curM)}-${pad(day)}` };
    if (mode === "yearly") return { intervalMonths: 12, startDate: `${curY}-${pad(month)}-${pad(day)}` };
    return { intervalMonths: intervalN, startDate: customDate };
  }

  const valid =
    !!name.trim() && amount > 0 &&
    (mode === "monthly" ? day >= 1 && day <= 31
      : mode === "yearly" ? month >= 1 && month <= 12 && day >= 1 && day <= 31
      : intervalN >= 2 && /^\d{4}-\d{2}-\d{2}$/.test(customDate));

  const seg = (mm: Mode) =>
    `flex-1 text-center text-xs py-1.5 rounded-lg ${mode === mm ? "bg-white font-medium text-[color:var(--accent)] border border-[color:var(--accent)]" : "text-neutral-500"}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <p className="text-[15px] font-medium mb-3">{title}</p>

        <label className="block text-[11px] text-neutral-400 mb-1">이름</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 넷플릭스, 월세, 용돈" autoFocus
          className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-sm outline-none mb-3" />

        <label className="block text-[11px] text-neutral-400 mb-1">금액</label>
        <CommaInput value={amount} onCommit={setAmount} placeholder="0"
          className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-sm text-right outline-none mb-3" />

        <label className="block text-[11px] text-neutral-400 mb-1">주기</label>
        <div className="flex gap-1 bg-neutral-100 rounded-xl p-1 mb-3">
          <button className={seg("monthly")} onClick={() => setMode("monthly")}>매월</button>
          <button className={seg("yearly")} onClick={() => setMode("yearly")}>매년</button>
          <button className={seg("custom")} onClick={() => setMode("custom")}>직접</button>
        </div>

        {mode === "monthly" && (
          <div className="flex items-center gap-1.5 text-sm mb-4">
            매월
            <input type="number" min={1} max={31} value={day} onChange={(e) => setDay(Number(e.target.value) || 1)}
              className="w-14 text-right border border-neutral-200 rounded px-2 py-1.5 outline-none" />
            일
          </div>
        )}
        {mode === "yearly" && (
          <div className="flex items-center gap-1.5 text-sm mb-4 flex-wrap">
            매년
            <input type="number" min={1} max={12} value={month} onChange={(e) => setMonth(Number(e.target.value) || 1)}
              className="w-14 text-right border border-neutral-200 rounded px-2 py-1.5 outline-none" />
            월
            <input type="number" min={1} max={31} value={day} onChange={(e) => setDay(Number(e.target.value) || 1)}
              className="w-14 text-right border border-neutral-200 rounded px-2 py-1.5 outline-none" />
            일
          </div>
        )}
        {mode === "custom" && (
          <div className="mb-4">
            <div className="flex items-center gap-1.5 text-sm mb-2">
              <input type="number" min={2} max={60} value={intervalN} onChange={(e) => setIntervalN(Number(e.target.value) || 2)}
                className="w-14 text-right border border-neutral-200 rounded px-2 py-1.5 outline-none" />
              개월마다
            </div>
            <div className="flex items-center justify-between text-sm border border-neutral-200 rounded-xl px-3.5 py-2">
              <span className="text-neutral-500">기준 결제일</span>
              <input type="date" value={customDate} onChange={(e) => setCustomDate(e.target.value)} className="text-right outline-none" />
            </div>
          </div>
        )}

        <button onClick={() => { if (valid) { const c = compute(); onSave(name.trim(), amount, c.intervalMonths, c.startDate); } }} disabled={!valid}
          className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">
          <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: 커밋** (타입체크는 Task 5 후)

```bash
git add src/components/SubscriptionEditSheet.tsx
git commit -m "feat(v3-p2): 고정 지출 편집 시트 주기(매월/매년/직접) 지원"
```

---

## Task 5: 관리 화면 주기 반영

**Files:** Modify `src/screens/Subscriptions.tsx` (전체 교체)

- [ ] **Step 1: 전체 교체**

```tsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { addSubscription, updateSubscription, deleteSubscription } from "../lib/api";
import { useSubscriptions, useCurrentLedgerId } from "../hooks/useLiveData";
import { fixedTotalForMonth, intervalLabel, chargedInMonth } from "../lib/subscriptions";
import SubscriptionEditSheet from "../components/SubscriptionEditSheet";
import Header from "../components/Header";

const pad = (n: number) => String(n).padStart(2, "0");
type Editing = { id?: string; name: string; amount: number; intervalMonths: number; startDate: string } | null;

export default function Subscriptions() {
  const nav = useNavigate();
  const lid = useCurrentLedgerId();
  const subs = useSubscriptions();
  const [editing, setEditing] = useState<Editing>(null);

  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const thisMonth = fixedTotalForMonth(subs, y, m);
  const today = `${y}-${pad(m)}-${pad(now.getDate())}`;

  return (
    <>
      <Header title="고정 지출" onBack={() => nav(-1)} />
      <div className="p-4">
        <div className="text-center mb-4">
          <p className="text-[13px] text-neutral-500">이번 달 고정 지출</p>
          <p className="text-3xl font-medium tracking-tight">
            {thisMonth.toLocaleString()}<span className="text-lg text-neutral-500">원</span>
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-neutral-200">
            <span className="text-[11px] text-neutral-500">매월 나가는 돈</span>
            <button className="text-xs text-[color:var(--accent)] flex items-center gap-1"
              onClick={() => setEditing({ name: "", amount: 0, intervalMonths: 1, startDate: today })}>
              <i className="ti ti-plus text-sm" aria-hidden="true" /> 추가
            </button>
          </div>
          {subs.length === 0 && <p className="px-3 py-3 text-xs text-neutral-400">"추가"로 넷플릭스·월세·용돈 등 매월 나가는 돈을 등록하세요.</p>}
          {subs.map((s) => {
            const due = chargedInMonth(s, y, m);
            return (
              <div key={s.id} className={`flex items-center gap-2 px-3 py-2.5 text-sm border-b border-neutral-100 last:border-0 ${due ? "" : "opacity-55"}`}>
                <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center shrink-0">
                  <i className="ti ti-repeat text-base text-neutral-500" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="truncate">{s.name}</p>
                  <p className="text-[11px] text-neutral-400">{intervalLabel(s)}{due ? "" : " · 이번 달 아님"}</p>
                </div>
                <span className="text-sm font-medium">{s.amount.toLocaleString()}</span>
                <button aria-label="수정" onClick={() => setEditing({ id: s.id, name: s.name, amount: s.amount, intervalMonths: s.intervalMonths, startDate: s.startDate })}>
                  <i className="ti ti-edit text-neutral-400 text-base" aria-hidden="true" />
                </button>
                <button aria-label="삭제" onClick={() => deleteSubscription(s.id!)}>
                  <i className="ti ti-trash text-neutral-300 text-base" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {editing && (
        <SubscriptionEditSheet
          title={editing.id == null ? "고정 지출 추가" : "고정 지출 수정"}
          initialName={editing.name}
          initialAmount={editing.amount}
          initialIntervalMonths={editing.intervalMonths}
          initialStartDate={editing.startDate}
          onClose={() => setEditing(null)}
          onSave={async (name, amount, intervalMonths, startDate) => {
            if (editing.id == null) { if (lid) await addSubscription(lid, name, amount, intervalMonths, startDate); }
            else await updateSubscription(editing.id, { name, amount, intervalMonths, startDate });
            setEditing(null);
          }}
        />
      )}
    </>
  );
}
```

- [ ] **Step 2: 타입체크** — `npx tsc --noEmit` (Home 제외 나머지 정합). Home의 `subsTotal`이 남아 있으면 에러 → Task 6에서 해소. 이 시점 Home 에러만 남는 게 정상.

- [ ] **Step 3: 커밋**

```bash
git add src/screens/Subscriptions.tsx
git commit -m "feat(v3-p2): 고정 지출 화면 주기 라벨/이번 달 청구 반영"
```

---

## Task 6: 홈 — 이번 달 청구분 반영

**Files:** Modify `src/screens/Home.tsx`

- [ ] **Step 1: import 추가**

`import { fixedTotalForMonth } from "../lib/subscriptions";` 를 다른 lib import 옆에 추가.

- [ ] **Step 2: 합계 계산 교체**

기존:

```tsx
  const subscriptions = useSubscriptions();
  const subsTotal = subscriptions.reduce((s, x) => s + x.amount, 0);
```

교체:

```tsx
  const subscriptions = useSubscriptions();
  const subsThisMonth = fixedTotalForMonth(subscriptions, y, m);
```

- [ ] **Step 3: 합계 줄 교체**

기존 "고정 지출 포함" 줄의 `subsTotal` → `subsThisMonth`:

```tsx
        {subsThisMonth > 0 && (
          <p className="text-[11px] text-neutral-400 mt-2 pt-2 border-t border-neutral-100">
            고정 지출 포함 <span className="text-neutral-600 font-medium">{(spent + subsThisMonth).toLocaleString()}원</span>
          </p>
        )}
```

- [ ] **Step 4: 진입 카드 교체**

기존 진입 카드 블록(`{subsTotal > 0 ? (...) : (...)}`) 전체를 교체:

```tsx
      {subscriptions.length > 0 ? (
        <button onClick={() => nav("/subscriptions")}
          className="w-full mt-3 bg-white border border-neutral-200 rounded-xl p-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-[10px] bg-[color:var(--bg-accent)] flex items-center justify-center shrink-0">
            <i className="ti ti-repeat text-lg text-[color:var(--accent)]" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0 text-left">
            <p className="text-[13px] font-medium">고정 지출</p>
            <p className="text-[11px] text-neutral-400">{subscriptions.length}건 · 이번 달 청구</p>
          </div>
          <span className="text-[13px] font-medium">{subsThisMonth > 0 ? `${subsThisMonth.toLocaleString()}원` : "없음"}</span>
          <i className="ti ti-chevron-right text-neutral-300 text-lg" aria-hidden="true" />
        </button>
      ) : (
        <button onClick={() => nav("/subscriptions")}
          className="w-full mt-3 bg-white border border-dashed border-neutral-300 rounded-xl p-3.5 flex items-center gap-3">
          <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center shrink-0">
            <i className="ti ti-plus text-lg text-[color:var(--accent)]" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0 text-left">
            <p className="text-[13px] font-medium text-[color:var(--accent)]">고정 지출 추가</p>
            <p className="text-[11px] text-neutral-400">넷플릭스·월세·용돈 등 매월 나가는 돈</p>
          </div>
          <i className="ti ti-chevron-right text-neutral-300 text-lg" aria-hidden="true" />
        </button>
      )}
```

- [ ] **Step 5: 타입체크 + 빌드** — `npx tsc --noEmit && npm run build` → 통과.

- [ ] **Step 6: 커밋**

```bash
git add src/screens/Home.tsx
git commit -m "feat(v3-p2): 홈 고정 지출 이번 달 청구분 반영"
```

---

## Task 7: 전체 검증

- [ ] **Step 1:** `npx vitest run && npx tsc --noEmit && npm run build` → 전부 통과.
- [ ] **Step 2:** 사용자에게 `supabase/phase2-add-subscriptions.sql` **재실행** 안내(스키마 변경). 기존에 이전 버전을 적용했다면 `drop table subscriptions;` 후 재생성 또는 컬럼 조정 필요.
- [ ] **Step 3(수동, 마이그레이션 후):** 매월/매년/N개월 항목 추가 → 목록 라벨·이번 달 청구 여부(옅음)·이번 달 합계, 홈 합계 줄·진입 카드 확인.

---

## Self-Review

- **스펙 커버리지:** 청구 판정(Task 1), 모델·마이그레이션(Task 2), API(Task 3), 편집 주기(Task 4), 화면(Task 5), 홈(Task 6) — 스펙 대응. 할부 제외 유지.
- **플레이스홀더:** 없음.
- **타입 일관성:** `Subscription{intervalMonths,startDate}`가 함수/ api/ 편집시트/ 화면/ 홈에서 일관. `addSubscription(…, intervalMonths, startDate)` 시그니처 일치. 중간 태스크의 타입 에러는 명시적으로 예고(Task 2/3/4 → Task 5/6에서 해소).
- **비고:** 편집 시트 `seg`는 `label` 인자 없이 mode만 받아 unused 파라미터 없음.
