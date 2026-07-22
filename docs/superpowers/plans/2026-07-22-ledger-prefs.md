# 가계부 목록 개인화 (기본 + 드래그 순서) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`).

**Goal:** 가계부 스위처에서 기본 가계부 지정(실행 시 자동 열림 + 배지)과 드래그 순서 변경을 지원한다. 둘 다 기기별(localStorage).

**Architecture:** 선택/정렬 로직은 순수 함수(`pickLedgerId`/`orderLedgers`)로 뽑아 TDD. localStorage 헬퍼 + `ensureLedger`가 기본 우선. `useLedgers`가 저장 순서 적용. 스위처는 @dnd-kit로 드래그(핸들 전용), 별로 기본 지정.

**Tech Stack:** React 18 + TS, @dnd-kit, Supabase(변경 없음), Vitest. DB 마이그레이션 없음.

**Note:** Node 22: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"`.

**참조 스펙:** `docs/superpowers/specs/2026-07-22-ledger-prefs-design.md`

---

## Task 1: @dnd-kit 의존성 추가

**Files:** `package.json` (npm)

- [ ] **Step 1: 설치**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npm install @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities`
Expected: 3개 패키지 추가, 에러 없음.

- [ ] **Step 2: 빌드 확인** — `npx tsc --noEmit && npm run build` → 성공.

- [ ] **Step 3: 커밋**

```bash
git add package.json package-lock.json
git commit -m "chore(v3-p2): @dnd-kit 추가(가계부 드래그 정렬용)"
```

---

## Task 2: 순수 로직 `ledgerPrefs.ts` (TDD)

**Files:** Create `src/lib/ledgerPrefs.ts`, `src/lib/ledgerPrefs.test.ts`

- [ ] **Step 1: 실패 테스트**

Create `src/lib/ledgerPrefs.test.ts`:

```typescript
import { describe, test, expect } from "vitest";
import { pickLedgerId, orderLedgers } from "./ledgerPrefs";
import { Ledger } from "../types";

const L = (id: string): Ledger => ({ id, name: id });

describe("pickLedgerId", () => {
  const ls = [L("a"), L("b"), L("c")];
  test("기본이 유효하면 기본", () => expect(pickLedgerId(ls, "b", "c")).toBe("c"));
  test("기본 무효면 현재", () => expect(pickLedgerId(ls, "b", "zzz")).toBe("b"));
  test("기본·현재 무효면 첫 번째", () => expect(pickLedgerId(ls, null, null)).toBe("a"));
  test("빈 목록이면 null", () => expect(pickLedgerId([], "a", "a")).toBeNull());
});

describe("orderLedgers", () => {
  const ls = [L("a"), L("b"), L("c")];
  test("저장 순서대로 정렬", () => {
    expect(orderLedgers(ls, ["c", "a", "b"]).map((l) => l.id)).toEqual(["c", "a", "b"]);
  });
  test("미등록 항목은 원래 순서로 뒤에", () => {
    expect(orderLedgers(ls, ["c"]).map((l) => l.id)).toEqual(["c", "a", "b"]);
  });
  test("빈 순서면 원본 순서", () => {
    expect(orderLedgers(ls, []).map((l) => l.id)).toEqual(["a", "b", "c"]);
  });
});
```

- [ ] **Step 2: 실패 확인** — `npx vitest run src/lib/ledgerPrefs.test.ts` → FAIL(모듈 없음).

- [ ] **Step 3: 구현**

Create `src/lib/ledgerPrefs.ts`:

```typescript
import { Ledger } from "../types";

// 실행 시 열 가계부: 기본 유효→기본, 아니면 현재→현재, 아니면 첫 번째, 없으면 null.
export function pickLedgerId(ledgers: Ledger[], currentId: string | null, defaultId: string | null): string | null {
  if (ledgers.length === 0) return null;
  const has = (id: string | null) => !!id && ledgers.some((l) => l.id === id);
  if (has(defaultId)) return defaultId!;
  if (has(currentId)) return currentId!;
  return ledgers[0].id!;
}

// 저장된 순서(orderIds)대로 정렬. orderIds에 없는 항목은 원래 순서로 뒤에 붙인다.
export function orderLedgers(ledgers: Ledger[], orderIds: string[]): Ledger[] {
  const rank = new Map(orderIds.map((id, i) => [id, i]));
  const known = ledgers.filter((l) => rank.has(l.id!)).sort((a, b) => rank.get(a.id!)! - rank.get(b.id!)!);
  const rest = ledgers.filter((l) => !rank.has(l.id!));
  return [...known, ...rest];
}
```

- [ ] **Step 4: 통과 확인** — `npx vitest run src/lib/ledgerPrefs.test.ts` → PASS.

- [ ] **Step 5: 커밋**

```bash
git add src/lib/ledgerPrefs.ts src/lib/ledgerPrefs.test.ts
git commit -m "feat(v3-p2): pickLedgerId/orderLedgers 순수 함수 + 테스트"
```

---

## Task 3: API 헬퍼 + ensureLedger

**Files:** Modify `src/lib/api.ts`

- [ ] **Step 1: import + 헬퍼 추가**

`src/lib/api.ts` 상단 import에 추가:

```typescript
import { pickLedgerId } from "./ledgerPrefs";
```

`const CUR_KEY = "sb.currentLedgerId";` 아래에 추가:

```typescript
const DEF_KEY = "sb.defaultLedgerId";
const ORDER_KEY = "sb.ledgerOrder";
export function getDefaultLedgerId(): string | null { return localStorage.getItem(DEF_KEY); }
export function setDefaultLedgerId(id: string) { localStorage.setItem(DEF_KEY, id); }
export function clearDefaultLedgerId() { localStorage.removeItem(DEF_KEY); }
export function getLedgerOrder(): string[] { try { return JSON.parse(localStorage.getItem(ORDER_KEY) ?? "[]"); } catch { return []; } }
export function setLedgerOrder(ids: string[]) { localStorage.setItem(ORDER_KEY, JSON.stringify(ids)); }
```

- [ ] **Step 2: ensureLedger 교체**

기존 `ensureLedger` 함수를 교체:

```typescript
export async function ensureLedger(): Promise<string | null> {
  await ensureProfile();
  const ledgers = await listLedgers();
  const chosen = pickLedgerId(ledgers, getCurrentLedgerId(), getDefaultLedgerId());
  if (!chosen) { localStorage.removeItem(CUR_KEY); return null; }
  setCurrentLedger(chosen);
  return chosen;
}
```

- [ ] **Step 3: 타입체크** — `npx tsc --noEmit` → 통과.

- [ ] **Step 4: 커밋**

```bash
git add src/lib/api.ts
git commit -m "feat(v3-p2): 기본 가계부·순서 localStorage 헬퍼 + ensureLedger 기본 우선"
```

---

## Task 4: useLedgers 저장 순서 적용

**Files:** Modify `src/hooks/useLiveData.ts`

- [ ] **Step 1: import 갱신**

상단 import에 `useMemo` 추가(기존 react import 수정):

```typescript
import { useEffect, useMemo, useState } from "react";
```

`getCurrentLedgerId` 등 api import 줄에 `getLedgerOrder` 추가:

```typescript
import { getCurrentLedgerId, setCurrentLedger, getLedger, ensureLedger, getMyProfile, getLedgerOrder } from "../lib/api";
```

그리고 정렬 헬퍼 import 추가:

```typescript
import { orderLedgers } from "../lib/ledgerPrefs";
```

- [ ] **Step 2: useLedgers 교체**

기존 `useLedgers` 함수 전체를 교체:

```typescript
export function useLedgers(): Ledger[] {
  const [raw, setRaw] = useState<Ledger[]>(() => ledgersCache ?? []);
  const [order, setOrder] = useState<string[]>(() => getLedgerOrder());
  useEffect(() => {
    let alive = true;
    const fetchRows = async () => {
      const { data } = await supabase.from("ledgers").select("*").order("createdAt");
      if (!alive) return;
      const arr = (data as Ledger[]) ?? [];
      ledgersCache = arr;
      setRaw(arr);
    };
    if (ledgersCache) setRaw(ledgersCache);
    else fetchRows();
    const onOrder = () => setOrder(getLedgerOrder());
    window.addEventListener("datachange", fetchRows);
    window.addEventListener("ledgerorder", onOrder);
    return () => {
      alive = false;
      window.removeEventListener("datachange", fetchRows);
      window.removeEventListener("ledgerorder", onOrder);
    };
  }, []);
  return useMemo(() => orderLedgers(raw, order), [raw, order]);
}
```

- [ ] **Step 3: 타입체크** — `npx tsc --noEmit` → 통과.

- [ ] **Step 4: 커밋**

```bash
git add src/hooks/useLiveData.ts
git commit -m "feat(v3-p2): useLedgers 저장 순서 적용(ledgerorder 이벤트로 즉시 반영)"
```

---

## Task 5: 스위처 — 드래그 정렬 + 기본 지정/배지

**Files:** Modify `src/components/LedgerSwitcher.tsx` (전체 교체)

- [ ] **Step 1: 전체 교체**

```tsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLedgers, useCurrentLedgerId, useMyProfile, useLedgerMeta } from "../hooks/useLiveData";
import {
  setCurrentLedger, createLedger,
  getDefaultLedgerId, setDefaultLedgerId, clearDefaultLedgerId, setLedgerOrder,
} from "../lib/api";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Ledger } from "../types";
import { LedgerMeta } from "../hooks/useLiveData";
import JoinSheet from "./JoinSheet";

const switchTo = (id: string) => { setCurrentLedger(id); window.dispatchEvent(new Event("ledgerchange")); };

function LedgerRow({ l, info, isCurrent, isDefault, onSwitch, onManage, onToggleDefault }: {
  l: Ledger; info?: LedgerMeta; isCurrent: boolean; isDefault: boolean;
  onSwitch: () => void; onManage: () => void; onToggleDefault: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: l.id! });
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 20 : undefined, opacity: isDragging ? 0.9 : 1 };
  const isOwner = info?.myRole === "owner";
  const count = info?.count ?? 1;
  return (
    <div ref={setNodeRef} style={style}
      className={`flex items-center gap-2 rounded-xl px-2 py-2.5 mb-1.5 border bg-white ${isCurrent ? "border-[color:var(--accent)] bg-[color:var(--bg-accent)]" : "border-neutral-200"}`}>
      <button aria-label="순서 변경" className="p-1 text-neutral-300 touch-none cursor-grab active:cursor-grabbing" {...attributes} {...listeners}>
        <i className="ti ti-grip-vertical text-base" aria-hidden="true" />
      </button>
      <i className={`ti ti-${l.icon ?? "book"} text-lg ${isCurrent ? "text-[color:var(--accent)]" : "text-neutral-500"}`} aria-hidden="true" />
      <button className="flex-1 min-w-0 text-left" onClick={onSwitch}>
        <p className={`text-sm truncate ${isCurrent ? "text-[color:var(--accent)] font-medium" : ""}`}>{l.name}</p>
        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-neutral-500 flex-wrap">
          {isDefault && <span className="text-[10px] text-[color:var(--accent)] bg-[color:var(--bg-accent)] rounded-full px-1.5">기본</span>}
          <span className={`rounded-full px-1.5 py-0.5 ${isOwner ? "text-[color:var(--accent)] bg-white" : "text-neutral-500 bg-neutral-100"}`}>
            {isOwner ? "소유자" : "공유됨"}
          </span>
          <span className="flex items-center gap-0.5"><i className="ti ti-users text-xs" aria-hidden="true" />{count > 1 ? `멤버 ${count}` : "나만"}</span>
          {info && info.pending > 0 && <span className="text-[10px] text-[color:var(--accent)] bg-white rounded-full px-1.5">요청 {info.pending}</span>}
        </div>
      </button>
      <button aria-label={isDefault ? "기본 해제" : "기본으로 설정"} className="p-1" onClick={onToggleDefault}>
        <i className={`ti ti-star text-base ${isDefault ? "text-[color:var(--accent)]" : "text-neutral-300"}`} aria-hidden="true" />
      </button>
      <button aria-label={isCurrent ? "가계부 관리" : "가계부 수정"} className="p-1" onClick={onManage}>
        <i className={`ti ${isCurrent ? "ti-settings" : "ti-edit"} text-neutral-400 text-base`} aria-hidden="true" />
      </button>
    </div>
  );
}

export default function LedgerSwitcher({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const ledgers = useLedgers();
  const currentId = useCurrentLedgerId();
  const meta = useLedgerMeta();
  const me = useMyProfile();
  const [newName, setNewName] = useState("");
  const [join, setJoin] = useState(false);
  const [defaultId, setDefId] = useState<string | null>(getDefaultLedgerId());

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const totalPending = Object.values(meta).reduce((s, m) => s + m.pending, 0);

  const manage = (id: string) => { if (id !== currentId) switchTo(id); nav("/ledger"); onClose(); };
  const toggleDefault = (id: string) => {
    if (defaultId === id) { clearDefaultLedgerId(); setDefId(null); }
    else { setDefaultLedgerId(id); setDefId(id); }
  };
  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const ids = ledgers.map((l) => l.id!);
    const next = arrayMove(ids, ids.indexOf(active.id as string), ids.indexOf(over.id as string));
    setLedgerOrder(next);
    window.dispatchEvent(new Event("ledgerorder"));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <div className="flex items-center justify-between mb-2.5">
          <p className="text-sm font-medium">가계부</p>
          {totalPending > 0 && (
            <span className="flex items-center gap-1 text-[11px] text-neutral-500">
              <i className="ti ti-bell text-sm" aria-hidden="true" /> 대기 요청
              <span className="text-[10px] text-[color:var(--accent)] bg-[color:var(--bg-accent)] rounded-full px-1.5">{totalPending}</span>
            </span>
          )}
        </div>

        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={ledgers.map((l) => l.id!)} strategy={verticalListSortingStrategy}>
            {ledgers.map((l) => (
              <LedgerRow key={l.id} l={l} info={meta[l.id!]} isCurrent={l.id === currentId} isDefault={l.id === defaultId}
                onSwitch={() => { switchTo(l.id!); onClose(); }}
                onManage={() => manage(l.id!)}
                onToggleDefault={() => toggleDefault(l.id!)} />
            ))}
          </SortableContext>
        </DndContext>

        <div className="flex items-center gap-2 mt-2 pt-3 border-t border-neutral-100">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="새 가계부 이름"
            className="flex-1 text-sm border border-neutral-200 rounded-lg px-3 py-2 outline-none" />
          <button className="text-sm text-[color:var(--accent)]"
            onClick={async () => { if (newName) { const id = await createLedger(newName); switchTo(id); setNewName(""); onClose(); } }}>추가</button>
        </div>
        <button className="w-full flex items-center justify-center gap-1.5 mt-2 text-sm text-neutral-600 py-2"
          onClick={() => setJoin(true)}>
          <i className="ti ti-ticket text-base" aria-hidden="true" /> 초대 코드로 참여
        </button>
      </div>
      {join && <JoinSheet defaultName={me.name ?? ""} onClose={() => setJoin(false)} />}
    </div>
  );
}
```

- [ ] **Step 2: 타입체크 + 빌드** — `npx tsc --noEmit && npm run build` → 통과. (`LedgerMeta` export 필요 시 useLiveData에서 이미 export됨 — 확인.)

- [ ] **Step 3: 커밋**

```bash
git add src/components/LedgerSwitcher.tsx
git commit -m "feat(v3-p2): 스위처 드래그 순서 변경 + 기본 지정/배지"
```

---

## Task 6: 전체 검증

- [ ] **Step 1:** `npx vitest run && npx tsc --noEmit && npm run build` → 전부 통과.
- [ ] **Step 2(수동):** 홈 상단 가계부명 탭 → 스위처. 핸들(⋮⋮) 드래그로 순서 바꾸면 유지되는지, 별로 기본 지정 시 "기본" 배지 뜨는지, 앱 새로고침(재실행) 시 기본 가계부로 열리는지, 행 탭으로 전환은 그대로 되는지.

---

## Self-Review

- **스펙 커버리지:** 의존성(T1), 순수 로직(T2), 헬퍼·ensureLedger(T3), useLedgers 정렬(T4), 스위처 DnD·기본(T5) — 스펙 대응.
- **플레이스홀더:** 없음.
- **타입 일관성:** `pickLedgerId`/`orderLedgers` 시그니처가 api·훅 사용처와 일치. localStorage 키(`DEF_KEY`/`ORDER_KEY`) 헬퍼 일관. 이벤트명 `ledgerorder` 스위처(dispatch)↔useLedgers(listen) 일치. `LedgerMeta`는 useLiveData에서 export되어 있음(파일 상단 `export type LedgerMeta`).
- **비고:** 드래그는 핸들(`ti-grip-vertical`)의 `{...listeners}`에서만 시작 → 행 탭(전환)·별·설정 버튼과 충돌 없음. PointerSensor distance 6px로 탭과 구분.
