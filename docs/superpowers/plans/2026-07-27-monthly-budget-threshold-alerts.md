# 월 예산 & 임계치 경고 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 가계부별 월 예산을 정하고, 지출이 임계치(주의%/100%)를 넘으면 홈·캘린더·월별 분석에서 경고한다. 예산 Off면 기존과 동일.

**Architecture:** effective-dated 금액 이력(`budgets`) + 가계부당 1행 설정(`budgetConfig`)을 Supabase에 저장. 순수 계산은 `src/lib/budget.ts`에 모아 단위 테스트. UI는 `BudgetBar`/`BudgetBanner` 프리젠테이션 컴포넌트를 홈·캘린더·분석에서 재사용. 기존 `rules`/`incomeKeywords` 패턴을 그대로 미러.

**Tech Stack:** React + TypeScript + Vite, Supabase(Postgres+RLS), Vitest, Tailwind. (Node 22 via nvm — [[node-version]].)

**참고 스펙:** `docs/superpowers/specs/2026-07-27-monthly-budget-threshold-alerts-design.md`

**브랜치:** 이 작업은 별도 브랜치에서. 시작 전 `claude/pre-feat-budget` 등으로 분기 권장(현재 브랜치는 quick-add 작업 중).

---

## File Structure

**신규**
- `supabase/phase3-add-budgets.sql` — `budgets` + `budgetConfig` 테이블·RLS·백필
- `src/lib/budget.ts` — 순수 계산 함수(예산 조회/상태/속도/하루 허용액)
- `src/lib/budget.test.ts` — 위 단위 테스트
- `src/components/BudgetBar.tsx` — 진행바 + 속도 마커(홈·분석 공용)
- `src/components/BudgetBanner.tsx` — 주의/초과 배너(홈·캘린더 공용)
- `src/components/BudgetEditSheet.tsx` — 월 예산 금액 입력 시트(설정에서 사용)

**수정**
- `src/types.ts` — `Budget`, `BudgetConfig` 타입 추가
- `src/lib/api.ts` — `getBudgets`/`upsertBudget`/`getBudgetConfig`/`upsertBudgetConfig`
- `src/hooks/useLiveData.ts` — `useBudgets`, `useBudgetConfig`
- `src/screens/Settings.tsx` — 예산 섹션(owner)
- `src/screens/Home.tsx` — 히어로 게이지 통합 + 배너
- `src/screens/Calendar.tsx` — 상단 배너
- `src/screens/CategorySummary.tsx` — 예산 대비 줄 + 결과 배지
- `supabase/schema.sql` — 위 테이블 반영
- 기존 테스트 목(`vi.mock("../lib/api")`)에 신규 api 4종 추가

---

## Task 1: DB 마이그레이션 + 타입

**Files:**
- Create: `supabase/phase3-add-budgets.sql`
- Modify: `supabase/schema.sql` (테이블 정의 구역에 append)
- Modify: `src/types.ts`

- [ ] **Step 1: 마이그레이션 SQL 작성**

Create `supabase/phase3-add-budgets.sql`:

```sql
-- 월 예산: 금액 이력(budgets, effective-dated) + 가계부당 설정(budgetConfig)
-- 여러 번 실행해도 안전(idempotent). rules/incomeKeywords 정책 패턴 복제.

create table if not exists "budgets" (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  amount integer not null,
  "effectiveFrom" text not null,
  unique ("ledgerId", "effectiveFrom")
);

alter table "budgets" enable row level security;
drop policy if exists "member budgets" on "budgets";
create policy "member budgets" on "budgets"
  for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));

create table if not exists "budgetConfig" (
  "ledgerId" uuid primary key references ledgers(id) on delete cascade,
  enabled boolean not null default false,
  "warnPct" integer not null default 80
);

alter table "budgetConfig" enable row level security;
drop policy if exists "member budgetConfig" on "budgetConfig";
create policy "member budgetConfig" on "budgetConfig"
  for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));
```

> 참고: 기존 `incomeKeywords`도 `is_ledger_member` 기반 `for all` 정책을 쓴다(멤버면 읽기·쓰기 가능). owner-only 강제는 UI(`useIsOwner`)에서 처리 — 기존 rules/incomeKeywords와 동일한 접근이라 일관성 유지. 백필 불필요(예산은 사용자가 켤 때 생성).

- [ ] **Step 2: schema.sql에 동일 정의 반영**

`supabase/schema.sql`에서 `incomeKeywords` 테이블 정의 블록 바로 아래에 위 SQL의 `create table ... budgets`/`budgetConfig` + 두 정책 블록을 그대로 append.

- [ ] **Step 3: 타입 추가**

`src/types.ts`의 `IncomeKeyword` 인터페이스 바로 아래에 추가:

```ts
export interface Budget {
  id?: string;
  ledgerId?: string;
  amount: number;
  effectiveFrom: string; // "YYYY-MM"
}

export interface BudgetConfig {
  ledgerId?: string;
  enabled: boolean;
  warnPct: number; // 기본 80
}
```

- [ ] **Step 4: 타입체크**

Run: `npx tsc --noEmit`
Expected: 에러 없음 (아직 사용처 없음)

- [ ] **Step 5: Commit**

```bash
git add supabase/phase3-add-budgets.sql supabase/schema.sql src/types.ts
git commit -m "feat(budget): budgets/budgetConfig 테이블·타입 추가"
```

---

## Task 2: 계산 로직 `budget.ts` (TDD)

**Files:**
- Create: `src/lib/budget.ts`
- Test: `src/lib/budget.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

Create `src/lib/budget.test.ts`:

```ts
import { describe, test, expect } from "vitest";
import {
  budgetForMonth,
  budgetStatus,
  pacePosition,
  projectedTotal,
  dailyAllowance,
} from "./budget";
import { Budget } from "../types";

const budgets: Budget[] = [
  { amount: 300000, effectiveFrom: "2026-03" },
  { amount: 500000, effectiveFrom: "2026-04" },
];

describe("budgetForMonth", () => {
  test("effectiveFrom 이하 중 가장 최근 예산", () => {
    expect(budgetForMonth(budgets, 2026, 3)).toBe(300000);
    expect(budgetForMonth(budgets, 2026, 5)).toBe(500000); // 4월 값 유지
  });
  test("effectiveFrom == 조회월(경계)", () => {
    expect(budgetForMonth(budgets, 2026, 4)).toBe(500000);
  });
  test("최초 예산 이전 달이면 null", () => {
    expect(budgetForMonth(budgets, 2026, 2)).toBeNull();
  });
  test("예산 없음이면 null", () => {
    expect(budgetForMonth([], 2026, 4)).toBeNull();
  });
  test("월 두 자리 zero-pad 비교(10월 vs 2월)", () => {
    const b: Budget[] = [{ amount: 100, effectiveFrom: "2026-02" }];
    expect(budgetForMonth(b, 2026, 10)).toBe(100);
  });
});

describe("budgetStatus", () => {
  test("초과: spent >= budget", () => {
    expect(budgetStatus(1000000, 1000000, 80)).toBe("over");
    expect(budgetStatus(1200000, 1000000, 80)).toBe("over");
  });
  test("주의: warnPct 도달, 아직 초과 아님", () => {
    expect(budgetStatus(800000, 1000000, 80)).toBe("warn"); // 정확히 80%
    expect(budgetStatus(999999, 1000000, 80)).toBe("warn");
  });
  test("여유: warnPct 미만", () => {
    expect(budgetStatus(799999, 1000000, 80)).toBe("ok");
  });
});

describe("pacePosition", () => {
  test("현재 달이면 경과 비율(day/daysInMonth)", () => {
    const today = new Date(2026, 6, 24); // 7월 24일 (month는 0-index)
    expect(pacePosition(2026, 7, today)).toBeCloseTo(24 / 31, 5);
  });
  test("다른 달이면 null", () => {
    const today = new Date(2026, 6, 24);
    expect(pacePosition(2026, 6, today)).toBeNull();
    expect(pacePosition(2026, 8, today)).toBeNull();
  });
});

describe("projectedTotal", () => {
  test("현재 달: spent / 경과비율", () => {
    const today = new Date(2026, 6, 24);
    const proj = projectedTotal(620000, 2026, 7, today)!;
    expect(proj).toBe(Math.round(620000 / (24 / 31)));
  });
  test("다른 달이면 null", () => {
    const today = new Date(2026, 6, 24);
    expect(projectedTotal(620000, 2026, 6, today)).toBeNull();
  });
});

describe("dailyAllowance", () => {
  test("현재 달: 남은예산 / 남은일수(오늘 포함)", () => {
    const today = new Date(2026, 6, 24); // 7월 24일, 남은일수 = 31-24+1 = 8
    expect(dailyAllowance(930000, 1500000, 2026, 7, today)).toBe(Math.round(570000 / 8));
  });
  test("초과 상태면 0", () => {
    const today = new Date(2026, 6, 24);
    expect(dailyAllowance(1600000, 1500000, 2026, 7, today)).toBe(0);
  });
  test("다른 달이면 null", () => {
    const today = new Date(2026, 6, 24);
    expect(dailyAllowance(930000, 1500000, 2026, 8, today)).toBeNull();
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/lib/budget.test.ts`
Expected: FAIL — `Failed to resolve import "./budget"` (파일 없음)

- [ ] **Step 3: 최소 구현**

Create `src/lib/budget.ts`:

```ts
import { Budget } from "../types";

// "YYYY-MM" 키 (zero-pad로 문자열 비교가 곧 시간순 비교가 되게).
function ym(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

// 그 달에 적용되는 예산: effectiveFrom <= 조회월 중 가장 최근. 없으면 null.
export function budgetForMonth(budgets: Budget[], year: number, month: number): number | null {
  const key = ym(year, month);
  const applicable = budgets
    .filter((b) => b.effectiveFrom <= key)
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
  return applicable.length ? applicable[0].amount : null;
}

// 임계치 상태 (색/배너 결정).
export function budgetStatus(spent: number, budget: number, warnPct: number): "ok" | "warn" | "over" {
  if (budget <= 0) return "ok";
  if (spent >= budget) return "over";
  if (spent >= (budget * warnPct) / 100) return "warn";
  return "ok";
}

// 이번 달이 today와 같은 달일 때만 경과 비율(0~1), 그 외 null.
export function pacePosition(year: number, month: number, today: Date): number | null {
  if (today.getFullYear() !== year || today.getMonth() + 1 !== month) return null;
  const daysInMonth = new Date(year, month, 0).getDate();
  return today.getDate() / daysInMonth;
}

// 이 속도면 월말 예상액 = spent / 경과비율. 현재 달만, 그 외 null.
export function projectedTotal(spent: number, year: number, month: number, today: Date): number | null {
  const pace = pacePosition(year, month, today);
  if (pace == null || pace === 0) return null;
  return Math.round(spent / pace);
}

// 하루 허용액 = max(0, budget - spent) / 남은일수(오늘 포함). 현재 달만, 그 외 null.
export function dailyAllowance(spent: number, budget: number, year: number, month: number, today: Date): number | null {
  if (pacePosition(year, month, today) == null) return null;
  const daysInMonth = new Date(year, month, 0).getDate();
  const daysLeft = Math.max(1, daysInMonth - today.getDate() + 1);
  return Math.round(Math.max(0, budget - spent) / daysLeft);
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npx vitest run src/lib/budget.test.ts`
Expected: PASS (5 describe 전부 통과)

- [ ] **Step 5: Commit**

```bash
git add src/lib/budget.ts src/lib/budget.test.ts
git commit -m "feat(budget): 예산 계산 로직 + 단위 테스트"
```

---

## Task 3: API + 기존 테스트 목 보강

**Files:**
- Modify: `src/lib/api.ts` (incomeKeywords API 블록 아래에 추가)
- Modify: 기존 테스트 목 — `src/components/QuickAddSheet.test.tsx:13` 부근의 `vi.mock("../lib/api")`

- [ ] **Step 1: API 함수 추가**

`src/lib/api.ts`에서 `deleteIncomeKeyword` 함수 정의 바로 아래에 추가:

```ts
// 예산 -----------------------------------------------------------
export async function getBudgets(ledgerId: string): Promise<Budget[]> {
  const { data } = await supabase.from("budgets").select("*").eq("ledgerId", ledgerId).order("effectiveFrom");
  return (data as Budget[]) ?? [];
}
export async function upsertBudget(ledgerId: string, amount: number, effectiveFrom: string) {
  await supabase.from("budgets").upsert({ ledgerId, amount, effectiveFrom }, { onConflict: "ledgerId,effectiveFrom" });
  touch();
}
export async function getBudgetConfig(ledgerId: string): Promise<BudgetConfig> {
  const { data } = await supabase.from("budgetConfig").select("*").eq("ledgerId", ledgerId).maybeSingle();
  return (data as BudgetConfig) ?? { ledgerId, enabled: false, warnPct: 80 };
}
export async function upsertBudgetConfig(ledgerId: string, cfg: { enabled: boolean; warnPct: number }) {
  await supabase.from("budgetConfig").upsert({ ledgerId, ...cfg }, { onConflict: "ledgerId" });
  touch();
}
```

- [ ] **Step 2: import 보강**

`src/lib/api.ts` 상단의 types import에 `Budget`, `BudgetConfig` 추가. 예: 기존 `import { ... IncomeKeyword ... } from "../types";` 목록에 두 타입을 끼워 넣는다.

- [ ] **Step 3: 기존 테스트 목에 신규 api 추가**

`src/components/QuickAddSheet.test.tsx`의 `vi.mock("../lib/api", () => ({ ... }))` 객체 안에 아래 줄들을 추가(누락 시 다른 컴포넌트가 이 목을 재사용할 때 깨질 수 있음):

```ts
  getBudgets: vi.fn().mockResolvedValue([]),
  getBudgetConfig: vi.fn().mockResolvedValue({ enabled: false, warnPct: 80 }),
  upsertBudget: vi.fn().mockResolvedValue(undefined),
  upsertBudgetConfig: vi.fn().mockResolvedValue(undefined),
```

- [ ] **Step 4: 전체 테스트 + 타입체크**

Run: `npx vitest run && npx tsc --noEmit`
Expected: 기존 테스트 전부 PASS, 타입 에러 없음

- [ ] **Step 5: Commit**

```bash
git add src/lib/api.ts src/components/QuickAddSheet.test.tsx
git commit -m "feat(budget): 예산 API 4종 + 테스트 목 보강"
```

---

## Task 4: 라이브 훅

**Files:**
- Modify: `src/hooks/useLiveData.ts` (`useInstallments` 아래에 추가)

- [ ] **Step 1: 훅 추가**

`src/hooks/useLiveData.ts` 파일 끝(`useInstallments` 함수 다음)에 추가:

```ts
export function useBudgets() {
  const id = useCurrentLedgerId();
  return useTable<Budget>("budgets", id, "effectiveFrom");
}
export function useBudgetConfig(): BudgetConfig {
  const id = useCurrentLedgerId();
  const rows = useTable<BudgetConfig>("budgetConfig", id);
  return rows[0] ?? { enabled: false, warnPct: 80 };
}
```

- [ ] **Step 2: import 보강**

`src/hooks/useLiveData.ts` 상단 types import에 `Budget`, `BudgetConfig` 추가.

- [ ] **Step 3: 타입체크**

Run: `npx tsc --noEmit`
Expected: 에러 없음

- [ ] **Step 4: Commit**

```bash
git add src/hooks/useLiveData.ts
git commit -m "feat(budget): useBudgets/useBudgetConfig 훅"
```

---

## Task 5: 프리젠테이션 컴포넌트 `BudgetBar` + `BudgetBanner`

**Files:**
- Create: `src/components/BudgetBar.tsx`
- Create: `src/components/BudgetBanner.tsx`

- [ ] **Step 1: BudgetBar 작성**

Create `src/components/BudgetBar.tsx`:

```tsx
// 예산 진행바 + 속도 마커. status로 색이 바뀌고, pace(0~1)가 주어지면 세로 마커 표시.
export default function BudgetBar({
  spent,
  budget,
  status,
  pace,
}: {
  spent: number;
  budget: number;
  status: "ok" | "warn" | "over";
  pace?: number | null;
}) {
  const pct = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
  const color = status === "over" ? "var(--up)" : status === "warn" ? "#f59e0b" : "var(--accent)";
  return (
    <div className="relative h-3 rounded-full bg-[color:var(--line)]">
      <div className="h-3 rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: color }} />
      {pace != null && (
        <div
          className="absolute -top-1 w-0.5 h-5 rounded-sm bg-[color:var(--sub)]"
          style={{ left: `${Math.min(100, Math.round(pace * 100))}%` }}
          aria-label="오늘 적정선"
        />
      )}
    </div>
  );
}
```

- [ ] **Step 2: BudgetBanner 작성**

Create `src/components/BudgetBanner.tsx`:

```tsx
// 주의/초과 배너. status가 ok면 아무것도 렌더하지 않음.
export default function BudgetBanner({
  status,
  overBy,
  pct,
}: {
  status: "ok" | "warn" | "over";
  overBy: number; // 초과액(원), over일 때만 사용
  pct: number;    // 사용률(%)
}) {
  if (status === "ok") return null;
  const over = status === "over";
  return (
    <div
      className="flex items-center gap-2 rounded-[14px] px-3.5 py-3 anim-enter"
      style={{ background: over ? "#fdecee" : "#fef1dc" }}
    >
      <i className="ti ti-alert-triangle text-lg shrink-0" style={{ color: over ? "var(--up)" : "#b06f00" }} aria-hidden="true" />
      <span className="text-[13px] font-semibold" style={{ color: over ? "#c0303b" : "#b06f00" }}>
        {over ? `예산을 ${overBy.toLocaleString()}원 넘었어요` : `이번 달 예산의 ${pct}%를 썼어요`}
      </span>
    </div>
  );
}
```

- [ ] **Step 3: 타입체크**

Run: `npx tsc --noEmit`
Expected: 에러 없음

- [ ] **Step 4: Commit**

```bash
git add src/components/BudgetBar.tsx src/components/BudgetBanner.tsx
git commit -m "feat(budget): BudgetBar/BudgetBanner 컴포넌트"
```

---

## Task 6: 설정 예산 섹션 + 금액 입력 시트

**Files:**
- Create: `src/components/BudgetEditSheet.tsx`
- Modify: `src/screens/Settings.tsx`

- [ ] **Step 1: BudgetEditSheet 작성**

Create `src/components/BudgetEditSheet.tsx`:

```tsx
import { useState } from "react";
import BottomSheet from "./BottomSheet";
import CommaInput from "./CommaInput";

// 월 예산 금액 입력 시트. onSave(amount)로 이번 달 effectiveFrom upsert를 상위에서 처리.
export default function BudgetEditSheet({
  initial,
  onSave,
  onClose,
}: {
  initial: number;
  onSave: (amount: number) => void;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState(initial);
  return (
    <BottomSheet
      onClose={onClose}
      footer={
        <button
          disabled={amount <= 0}
          onClick={() => onSave(amount)}
          className="w-full rounded-xl bg-[color:var(--accent)] text-white py-3.5 text-sm font-semibold disabled:opacity-40"
        >
          저장
        </button>
      }
    >
      <p className="text-[15px] font-bold mb-1">이번 달 예산</p>
      <p className="text-[12px] text-[color:var(--sub)] mb-4">이번 달부터 적용돼요. 이전 달 예산은 그대로 유지됩니다.</p>
      <div className="flex items-center gap-1 border-b border-[color:var(--line)] pb-2">
        <CommaInput value={amount} onCommit={setAmount} placeholder="0" className="flex-1 text-[22px] font-bold outline-none bg-transparent" />
        <span className="text-[15px] text-[color:var(--sub)] font-semibold">원</span>
      </div>
    </BottomSheet>
  );
}
```

- [ ] **Step 2: Settings에 예산 섹션 추가**

`src/screens/Settings.tsx`:

(a) import 추가:
```tsx
import { useBudgets, useBudgetConfig } from "../hooks/useLiveData";
import { useCurrentLedgerId } from "../hooks/useLiveData";
import { getBudgets as _gb } from "../lib/api"; // (미사용 시 생략 가능)
import { upsertBudget, upsertBudgetConfig } from "../lib/api";
import { budgetForMonth } from "../lib/budget";
import BudgetEditSheet from "../components/BudgetEditSheet";
```
> 이미 `useLiveData`에서 다른 훅을 import 중이면 한 줄로 합칠 것. 위는 필요한 심볼 목록.

(b) 컴포넌트 상단 상태:
```tsx
const ledgerId = useCurrentLedgerId();
const budgets = useBudgets();
const cfg = useBudgetConfig();
const now = new Date();
const curBudget = budgetForMonth(budgets, now.getFullYear(), now.getMonth() + 1);
const [budgetSheetOpen, setBudgetSheetOpen] = useState(false);

const applyAmount = async (amount: number) => {
  if (!ledgerId) return;
  const eff = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  await upsertBudget(ledgerId, amount, eff);
  if (!cfg.enabled) await upsertBudgetConfig(ledgerId, { enabled: true, warnPct: cfg.warnPct });
  setBudgetSheetOpen(false);
};
const toggleEnabled = async () => {
  if (!ledgerId) return;
  if (!cfg.enabled) {
    if (curBudget == null) { setBudgetSheetOpen(true); return; } // 금액부터 받기
    await upsertBudgetConfig(ledgerId, { enabled: true, warnPct: cfg.warnPct });
  } else {
    await upsertBudgetConfig(ledgerId, { enabled: false, warnPct: cfg.warnPct });
  }
};
const setWarn = async (p: number) => {
  if (ledgerId) await upsertBudgetConfig(ledgerId, { enabled: cfg.enabled, warnPct: p });
};
```

(c) "고정 수입" 섹션 카드 위에 예산 섹션 마크업 추가(owner만). 기존 카드 스타일(`bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] shadow-card`)을 따른다:
```tsx
{isOwner && (
  <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] shadow-card p-4 mb-3 anim-enter">
    <div className="flex items-center justify-between">
      <span className="text-[15px] font-semibold">월 예산 사용</span>
      <button
        role="switch"
        aria-checked={cfg.enabled}
        onClick={toggleEnabled}
        className={`w-11 h-6 rounded-full relative transition-colors ${cfg.enabled ? "bg-[color:var(--accent)]" : "bg-[color:var(--line)]"}`}
      >
        <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${cfg.enabled ? "right-0.5" : "left-0.5"}`} />
      </button>
    </div>
    <p className="text-[12px] text-[color:var(--sub)] mt-1.5">홈·월별 분석이 예산 기준으로 표시돼요.</p>
    {cfg.enabled && (
      <>
        <button onClick={() => setBudgetSheetOpen(true)} className="w-full flex items-center justify-between border-t border-[color:var(--line)] mt-3 pt-3 text-left">
          <span className="text-[14px] text-[color:var(--sub)]">월 예산</span>
          <span className="text-[16px] font-semibold">{(curBudget ?? 0).toLocaleString()}원 <i className="ti ti-chevron-right text-[color:var(--faint)] text-sm" /></span>
        </button>
        <div className="mt-3">
          <p className="text-[14px] text-[color:var(--sub)] mb-2">주의 알림 기준</p>
          <div className="flex gap-1.5">
            {[70, 80, 90].map((p) => (
              <button key={p} onClick={() => setWarn(p)}
                className={`flex-1 py-1.5 rounded-full text-[12px] font-medium ${cfg.warnPct === p ? "bg-[color:var(--bg-accent)] text-[color:var(--accent)]" : "bg-[color:var(--line)] text-[color:var(--sub)]"}`}>
                {p}%
              </button>
            ))}
          </div>
        </div>
        <p className="text-[11px] text-[color:var(--faint)] mt-3">{now.getMonth() + 1}월부터 적용 · 이전 달 예산은 유지</p>
      </>
    )}
  </div>
)}
{budgetSheetOpen && (
  <BudgetEditSheet initial={curBudget ?? 0} onSave={applyAmount} onClose={() => setBudgetSheetOpen(false)} />
)}
```

- [ ] **Step 3: 타입체크 + 테스트**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 에러 없음, 기존 테스트 PASS

- [ ] **Step 4: 브라우저 검증**

preview_start(name) 후 설정 화면: (1) 토글 Off→On 시 금액 시트가 뜨는지, (2) 금액 저장하면 On + 값 표시, (3) 70/80/90 선택 반영, (4) Off로 되돌리면 값은 남고 enabled만 false.

- [ ] **Step 5: Commit**

```bash
git add src/components/BudgetEditSheet.tsx src/screens/Settings.tsx
git commit -m "feat(budget): 설정 예산 섹션 + 금액 입력 시트"
```

---

## Task 7: 홈 히어로 게이지 통합 + 배너

**Files:**
- Modify: `src/screens/Home.tsx`

- [ ] **Step 1: import + 파생값 추가**

`src/screens/Home.tsx` 상단 import에 추가:
```tsx
import { useBudgets, useBudgetConfig } from "../hooks/useLiveData";
import { budgetForMonth, budgetStatus, pacePosition, dailyAllowance } from "../lib/budget";
import BudgetBar from "../components/BudgetBar";
import BudgetBanner from "../components/BudgetBanner";
```

컴포넌트 본문(`spent` 계산부 근처, 반환문 이전)에 추가:
```tsx
const budgets = useBudgets();
const budgetCfg = useBudgetConfig();
const budget = budgetForMonth(budgets, y, m);
const budgetOn = budgetCfg.enabled && budget != null;
const bStatus = budgetOn ? budgetStatus(spent, budget!, budgetCfg.warnPct) : "ok";
const remaining = budgetOn ? budget! - spent : 0;
const bPace = budgetOn ? pacePosition(y, m, now) : null;
const bDaily = budgetOn ? dailyAllowance(spent, budget!, y, m, now) : null;
const bPct = budgetOn && budget! > 0 ? Math.round((spent / budget!) * 100) : 0;
```
> `now`는 Home에서 이미 사용 중(카드 알림). 없으면 `const now = new Date();` 추가. `y`, `m`은 이미 이번 달 값으로 존재.

- [ ] **Step 2: 히어로 교체**

`{/* 히어로: 이번 달 쓴 돈 */}` 블록(`src/screens/Home.tsx:103`부터 시작하는 `<div className="text-center pt-3 pb-2 anim-enter">…</div>`)을 다음으로 감싸 분기:

```tsx
{budgetOn ? (
  <div className="anim-enter">
    <BudgetBanner status={bStatus} overBy={Math.max(0, spent - budget!)} pct={bPct} />
    <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] shadow-card p-4 mt-3">
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-[color:var(--sub)]">{bStatus === "over" ? "이번 달 초과" : "이번 달 남은 예산"}</span>
        <span className="text-[13px] text-[color:var(--sub)]">수입 {income.toLocaleString()}원</span>
      </div>
      <p className="text-[30px] font-extrabold tracking-tight leading-none mt-1.5 tabular-nums"
         style={{ color: bStatus === "over" ? "var(--up)" : undefined }}>
        <AnimatedNumber value={bStatus === "over" ? spent - budget! : Math.max(0, remaining)} />
        <span className="text-lg font-semibold text-[color:var(--sub)]">원</span>
      </p>
      <div className="mt-3">
        <BudgetBar spent={spent} budget={budget!} status={bStatus} pace={bPace} />
      </div>
      <div className="flex items-center justify-between mt-2 text-[12px] text-[color:var(--sub)]">
        <span>{budget!.toLocaleString()}원 중 {spent.toLocaleString()}원 사용</span>
        <span>{bPct}%</span>
      </div>
      {bDaily != null && bStatus !== "over" && (
        <p className="text-[12px] text-[color:var(--sub)] border-t border-[color:var(--line)] mt-3 pt-3">
          남은 예산으로 하루 약 <b className="text-[color:var(--ink)]">{bDaily.toLocaleString()}원</b>
        </p>
      )}
    </div>
  </div>
) : (
  <div className="text-center pt-3 pb-2 anim-enter">
    {/* 기존 "이번 달 쓴 돈" 히어로 마크업 그대로 유지 */}
  </div>
)}
```
> 기존 히어로 마크업(103~그 블록 끝)은 삭제하지 말고 `else` 쪽 `<div className="text-center pt-3 pb-2 anim-enter">` 안으로 그대로 옮긴다. (income 변수는 `src/screens/Home.tsx:28`에 이미 있음.)

- [ ] **Step 3: 타입체크 + 테스트**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 에러 없음, 기존 테스트 PASS

- [ ] **Step 4: 브라우저 검증**

- 예산 Off → 홈이 기존 "이번 달 쓴 돈"과 동일한지(변화 0).
- 설정에서 예산 켜고 금액 입력 → 홈이 남은 예산 카드로 바뀌고 속도 마커 보이는지.
- 지출을 warnPct·100% 넘게 넣어 주황/빨강 + 배너 전환 확인.

- [ ] **Step 5: Commit**

```bash
git add src/screens/Home.tsx
git commit -m "feat(budget): 홈 히어로 예산 게이지 통합 + 배너"
```

---

## Task 8: 캘린더 상단 배너

**Files:**
- Modify: `src/screens/Calendar.tsx`

- [ ] **Step 1: import + 파생값**

`src/screens/Calendar.tsx` 상단 import에 추가:
```tsx
import { useBudgets, useBudgetConfig } from "../hooks/useLiveData";
import { budgetForMonth, budgetStatus } from "../lib/budget";
import BudgetBanner from "../components/BudgetBanner";
```
컴포넌트 본문(그 달 `y`,`m`과 `monthlyTotal` 사용부 근처)에 추가:
```tsx
const budgets = useBudgets();
const budgetCfg = useBudgetConfig();
const budget = budgetForMonth(budgets, y, m);
const spentThisMonth = monthlyTotal(txs, y, m);
const bStatus = budgetCfg.enabled && budget != null ? budgetStatus(spentThisMonth, budget, budgetCfg.warnPct) : "ok";
const bPct = budget && budget > 0 ? Math.round((spentThisMonth / budget) * 100) : 0;
```
> `monthlyTotal`은 이미 `src/screens/Calendar.tsx:3`에서 import 중.

- [ ] **Step 2: 배너 렌더**

캘린더 월 그리드 위(달력 컨테이너 바로 앞)에:
```tsx
{budgetCfg.enabled && budget != null && bStatus !== "ok" && (
  <div className="px-4 pt-3">
    <BudgetBanner status={bStatus} overBy={Math.max(0, spentThisMonth - budget)} pct={bPct} />
  </div>
)}
```
> 배치는 그 화면의 실제 wrapper padding에 맞춰 조정(중복 패딩이 생기면 `px-4 pt-3` 제거).

- [ ] **Step 3: 타입체크 + 브라우저 검증**

Run: `npx tsc --noEmit`
브라우저: 예산 켠 상태로 지출이 주의/초과인 달에서 캘린더 상단 배너, 여유인 달·예산 Off면 배너 없음. 월 이동 시 그 달 예산 기준으로 갱신되는지.

- [ ] **Step 4: Commit**

```bash
git add src/screens/Calendar.tsx
git commit -m "feat(budget): 캘린더 상단 예산 경고 배너"
```

---

## Task 9: 월별 분석 예산 줄 + 결과 배지

**Files:**
- Modify: `src/screens/CategorySummary.tsx`

- [ ] **Step 1: import + 파생값**

`src/screens/CategorySummary.tsx` 상단 import에 추가:
```tsx
import { useBudgets, useBudgetConfig } from "../hooks/useLiveData";
import { budgetForMonth, budgetStatus, pacePosition } from "../lib/budget";
import BudgetBar from "../components/BudgetBar";
```
컴포넌트 본문(`total`, `sel` 정의 이후)에 추가:
```tsx
const budgets = useBudgets();
const budgetCfg = useBudgetConfig();
const selBudget = budgetForMonth(budgets, sel.y, sel.m);
const budgetOn = budgetCfg.enabled && selBudget != null;
const selStatus = budgetOn ? budgetStatus(total, selBudget!, budgetCfg.warnPct) : "ok";
const selPct = budgetOn && selBudget! > 0 ? Math.round((total / selBudget!) * 100) : 0;
const selPace = budgetOn ? pacePosition(sel.y, sel.m, new Date()) : null;
const withinBudget = budgetOn && total < selBudget!;
```

- [ ] **Step 2: 결과 배지(히어로 총액 옆)**

히어로 카드의 `{sel.m}월 지출` 총액 `<p>` 블록 아래(대략 `src/screens/CategorySummary.tsx:96`)에 배지 삽입:
```tsx
{budgetOn && (
  <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full mt-2"
    style={{ background: withinBudget ? "#e7f7ef" : "#fdecee", color: withinBudget ? "#0a7f4e" : "#c0303b" }}>
    <i className={`ti ${withinBudget ? "ti-check" : "ti-alert-triangle"} text-[11px]`} aria-hidden="true" />
    {withinBudget ? "예산 내" : "예산 초과"}
  </span>
)}
```

- [ ] **Step 3: 예산 대비 줄**

같은 히어로 카드 안, 6개월 추이 네비게이션(`이전 6개월` 버튼 줄) **앞**에 삽입:
```tsx
{budgetOn && (
  <div className="mt-3">
    <div className="flex items-center justify-between mb-1.5">
      <span className="text-[12px] text-[color:var(--sub)]">예산 {selBudget!.toLocaleString()}원</span>
      <span className="text-[12px] font-medium" style={{ color: selStatus === "over" ? "var(--up)" : selStatus === "warn" ? "#b06f00" : "var(--accent)" }}>{selPct}% 사용</span>
    </div>
    <BudgetBar spent={total} budget={selBudget!} status={selStatus} pace={selPace} />
  </div>
)}
```

- [ ] **Step 4: 타입체크 + 브라우저 검증**

Run: `npx tsc --noEmit`
브라우저: 분석 화면에서 예산 대비 줄·배지가 보이고, 과거 달로 이동하면 그 달 effective 예산으로 바뀌고 속도 마커는 이번 달에서만 보이는지. 예산 Off면 줄·배지 숨김.

- [ ] **Step 5: Commit**

```bash
git add src/screens/CategorySummary.tsx
git commit -m "feat(budget): 월별 분석 예산 대비 줄 + 결과 배지"
```

---

## Task 10: 컴포넌트 테스트 + 최종 검증

**Files:**
- Create: `src/components/BudgetBanner.test.tsx`

- [ ] **Step 1: BudgetBanner 테스트 작성**

Create `src/components/BudgetBanner.test.tsx`:

```tsx
import { describe, test, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import BudgetBanner from "./BudgetBanner";

describe("BudgetBanner", () => {
  test("ok면 아무것도 렌더 안 함", () => {
    const { container } = render(<BudgetBanner status="ok" overBy={0} pct={50} />);
    expect(container.firstChild).toBeNull();
  });
  test("warn이면 사용률 문구", () => {
    render(<BudgetBanner status="warn" overBy={0} pct={88} />);
    expect(screen.getByText(/88%/)).toBeTruthy();
  });
  test("over면 초과액 문구", () => {
    render(<BudgetBanner status="over" overBy={120000} pct={108} />);
    expect(screen.getByText(/120,000원 넘었어요/)).toBeTruthy();
  });
});
```
> `@testing-library/react`는 기존 컴포넌트 테스트(`QuickAddSheet.test.tsx`, `ChipSelect.test.tsx`)에서 이미 사용 중 — 별도 설치 불필요. 렌더 패턴이 다르면 기존 테스트를 참고해 맞출 것.

- [ ] **Step 2: 테스트 실행**

Run: `npx vitest run src/components/BudgetBanner.test.tsx`
Expected: PASS (3건)

- [ ] **Step 3: 전체 스위트 + 타입체크 + 빌드**

Run: `npx vitest run && npx tsc --noEmit && npx vite build`
Expected: 전부 통과, 빌드 성공

- [ ] **Step 4: 회귀 브라우저 검증(예산 Off = 변화 0)**

preview_start(name) 후, 예산을 켜지 않은 상태로 홈·캘린더·월별 분석을 열어 **기존과 동일**한지 스크린샷으로 확인. 이후 예산 On 흐름 전체(설정→홈→캘린더→분석)를 한 번 통과.

- [ ] **Step 5: Commit**

```bash
git add src/components/BudgetBanner.test.tsx
git commit -m "test(budget): BudgetBanner 렌더 테스트"
```

---

## Self-Review 결과

- **Spec 커버리지**: 데이터모델(T1)·계산(T2)·API(T3)·훅(T4)·컴포넌트(T5)·설정(T6)·홈(T7)·캘린더(T8)·분석(T9)·테스트(T10) — 스펙 각 절이 태스크로 매핑됨. effective-dated(T2 budgetForMonth), On시 금액필수(T6 toggleEnabled), Off=변화0(T7 분기, T10 회귀검증) 모두 포함.
- **플레이스홀더**: 코드 블록 모두 실제 구현. UI 통합만 "기존 마크업 그대로 옮김"으로 참조 — 삭제가 아닌 이동임을 명시.
- **타입 일관성**: `budgetForMonth`/`budgetStatus`/`pacePosition`/`projectedTotal`/`dailyAllowance` 시그니처가 T2 정의와 T5~T9 호출부에서 일치. `BudgetConfig{enabled,warnPct}`, `Budget{amount,effectiveFrom}` 일관.
- **DB 정책 주의**: RLS는 기존 incomeKeywords와 동일하게 멤버 `for all`; owner-only는 UI에서. 스펙의 "owner만 편집"은 UI 레벨 제약임을 T1 주석에 명시.

## 미해결 / 실행 중 판단할 것
- 홈·분석의 기존 마크업 이동은 라인 번호가 유동적이니, 실행 시 해당 블록을 먼저 읽고 옮길 것.
- warn 색 `#f59e0b`·배너 배경색은 하드코딩(디자인 변수 없음). [[future-design-upgrade]] 시 토큰화 검토.
