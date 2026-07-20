# Simple Budget v2 (카드·여러 가계부·담당자) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** MVP에 (A) 여러 가계부, (B) 카드 타입 + 신용카드 정산 추적, (C) 지출 담당자 태깅을 로컬 구조 그대로 추가한다.

**Architecture:** Dexie 스키마를 v2로 올리고(마이그레이션 포함) 새 store(ledgers/cards/members)와 Transaction 확장 필드를 추가한다. 순수 로직(결제주기 계산)은 UI와 분리해 TDD한다. 실시간 공유(v3)는 이 계획 범위 밖.

**Tech Stack:** 기존과 동일 (React + Vite + TS + Tailwind + Dexie + Vitest). Node 22 필수 — 모든 명령 앞에 `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"`.

**전제:** v1 MVP가 이미 구현·커밋되어 있고 테스트 19개 통과 상태.

---

## 파일 구조 변경

```
src/
├── types.ts               # (수정) Ledger/Card/Member 타입, Transaction 확장
├── lib/
│   ├── db.ts              # (수정) v2 스키마 + 마이그레이션 + store 함수
│   ├── billing.ts         # (신규) 신용카드 결제주기 계산 (순수)
│   └── defaults.ts        # (수정) 기본 가계부 이름 상수
├── hooks/
│   └── useLiveData.ts     # (수정) 현재 가계부로 스코프
├── components/
│   ├── QuickAddSheet.tsx  # (수정) 카드 칩 + 담당자 칩
│   └── LedgerSwitcher.tsx # (신규) 가계부 전환/관리 시트
└── screens/
    ├── Home.tsx           # (수정) 가계부 이름 헤더, 현재 가계부 수입
    ├── Transactions.tsx   # (수정) 담당자 표시·필터, 정산 상태
    ├── Cards.tsx          # (신규) 카드별 사용액·결제예정·더 넣을 돈
    └── Settings.tsx       # (수정) 카드/구성원 관리, 수입=현재 가계부
tests/
├── billing.test.ts        # (신규)
└── db.test.ts             # (수정) 시드가 기본 가계부 생성
```

---

# Phase A: 여러 가계부

## Task A1: 타입 확장

**Files:** Modify `src/types.ts`, `src/lib/defaults.ts`

- [ ] **Step 1: types.ts 수정**

`src/types.ts` 전체를 다음으로 교체:
```ts
export type PayerType = "me" | "shared" | "member";
export type Settlement = "pending" | "paid" | "prefunded";
export type CardType = "credit" | "check";

export interface Transaction {
  id?: number;
  ledgerId: number;
  amount: number;
  description: string;
  category: string;
  rawText: string;
  date: string;          // yyyy-mm-dd
  createdAt: number;
  cardId?: number;
  payerType: PayerType;  // 기본 "me"
  payerMemberId?: number;
  settlement?: Settlement; // 신용카드일 때만 의미
}

export interface CategoryRule {
  id?: number;
  keyword: string;
  category: string;
  source: "default" | "user";
}

export interface Settings {
  id?: number;           // 항상 1
  currentLedgerId?: number;
}

export interface Category {
  name: string;
  icon: string;
  color: string;
}

export interface Ledger {
  id?: number;
  name: string;
  monthlyIncome: number;
  createdAt: number;
}

export interface Card {
  id?: number;
  name: string;
  type: CardType;
  color: string;         // tabler 색 키
  isDefault: boolean;
  paymentDay: number;      // 1-31 (신용)
  cycleStartDay: number;   // 1-31 (신용)
  paymentMonthOffset: number; // 창 종료월 + N 의 결제일 (신용, 보통 1)
}

export interface Member {
  id?: number;
  ledgerId: number;
  name: string;
}
```

- [ ] **Step 2: defaults.ts에 기본 가계부 이름 상수 추가**

`src/lib/defaults.ts` 맨 아래에 추가:
```ts
export const DEFAULT_LEDGER_NAME = "기본 가계부";
```

- [ ] **Step 3: Commit**

```bash
export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"
git add src/types.ts src/lib/defaults.ts && git commit -q -m "feat(v2): extend types for ledgers, cards, members"
```

---

## Task A2: DB v2 스키마 + 마이그레이션 + store 함수

**Files:** Modify `src/lib/db.ts`, `tests/db.test.ts`

- [ ] **Step 1: db.test.ts에 기본 가계부 시드 테스트 추가**

`tests/db.test.ts`의 `describe("db", ...)` 안에 테스트 추가:
```ts
  it("seedDefaults: 기본 가계부가 생기고 currentLedgerId가 설정된다", async () => {
    const { getSettings, listLedgers } = await import("../src/lib/db");
    const ledgers = await listLedgers();
    expect(ledgers).toHaveLength(1);
    expect(ledgers[0].name).toBe("기본 가계부");
    const s = await getSettings();
    expect(s.currentLedgerId).toBe(ledgers[0].id);
  });

  it("addTransaction은 ledgerId로 스코프된다", async () => {
    const { addTransaction, listTransactions, getCurrentLedgerId } = await import("../src/lib/db");
    const lid = await getCurrentLedgerId();
    await addTransaction({
      ledgerId: lid!, amount: 5000, description: "스벅", category: "카페/간식",
      rawText: "스벅 5천", date: "2026-07-20", createdAt: Date.now(), payerType: "me",
    });
    const txs = await listTransactions(lid!);
    expect(txs).toHaveLength(1);
    const other = await listTransactions(lid! + 999);
    expect(other).toHaveLength(0);
  });
```

- [ ] **Step 2: 실패 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx vitest run tests/db.test.ts`
Expected: FAIL — `listLedgers`/`getCurrentLedgerId` 미정의, `listTransactions` 시그니처 불일치.

- [ ] **Step 3: db.ts 전체 교체**

`src/lib/db.ts`:
```ts
import Dexie, { Table } from "dexie";
import { Transaction, CategoryRule, Settings, Ledger, Card, Member } from "../types";
import { DEFAULT_RULES, DEFAULT_LEDGER_NAME } from "./defaults";

export class BudgetDB extends Dexie {
  transactions!: Table<Transaction, number>;
  rules!: Table<CategoryRule, number>;
  settings!: Table<Settings, number>;
  ledgers!: Table<Ledger, number>;
  cards!: Table<Card, number>;
  members!: Table<Member, number>;

  constructor() {
    super("simple-budget");
    this.version(1).stores({
      transactions: "++id, date, category",
      rules: "++id, keyword, source",
      settings: "id",
    });
    this.version(2)
      .stores({
        transactions: "++id, date, category, ledgerId, cardId",
        rules: "++id, keyword, source",
        settings: "id",
        ledgers: "++id",
        cards: "++id, isDefault",
        members: "++id, ledgerId",
      })
      .upgrade(async (tx) => {
        const s: any = await tx.table("settings").get(1);
        const income = s?.monthlyIncome ?? 0;
        const ledgerId = await tx.table("ledgers").add({
          name: DEFAULT_LEDGER_NAME, monthlyIncome: income, createdAt: Date.now(),
        });
        await tx.table("transactions").toCollection().modify((t: any) => {
          t.ledgerId = ledgerId;
          if (t.payerType == null) t.payerType = "me";
        });
        await tx.table("settings").update(1, { currentLedgerId: ledgerId });
      });
  }
}

export const db = new BudgetDB();

export async function seedDefaults(): Promise<void> {
  if ((await db.rules.count()) === 0) await db.rules.bulkAdd(DEFAULT_RULES as CategoryRule[]);
  let s = await db.settings.get(1);
  if (!s) { await db.settings.put({ id: 1 }); s = await db.settings.get(1); }
  if ((await db.ledgers.count()) === 0) {
    const lid = await db.ledgers.add({ name: DEFAULT_LEDGER_NAME, monthlyIncome: 0, createdAt: Date.now() });
    await db.settings.update(1, { currentLedgerId: lid });
  } else if (s!.currentLedgerId == null) {
    const first = await db.ledgers.orderBy("id").first();
    if (first) await db.settings.update(1, { currentLedgerId: first.id });
  }
}

// --- settings / current ledger ---
export async function getSettings(): Promise<Settings> {
  return (await db.settings.get(1)) ?? { id: 1 };
}
export async function getCurrentLedgerId(): Promise<number | undefined> {
  return (await db.settings.get(1))?.currentLedgerId;
}
export async function setCurrentLedger(ledgerId: number) {
  return db.settings.update(1, { currentLedgerId: ledgerId });
}

// --- ledgers ---
export function listLedgers() {
  return db.ledgers.orderBy("id").toArray();
}
export function getLedger(id: number) {
  return db.ledgers.get(id);
}
export function createLedger(name: string) {
  return db.ledgers.add({ name, monthlyIncome: 0, createdAt: Date.now() });
}
export function renameLedger(id: number, name: string) {
  return db.ledgers.update(id, { name });
}
export function setLedgerIncome(id: number, monthlyIncome: number) {
  return db.ledgers.update(id, { monthlyIncome });
}
export async function deleteLedger(id: number) {
  await db.transaction("rw", db.ledgers, db.transactions, db.members, db.settings, async () => {
    await db.transactions.where("ledgerId").equals(id).delete();
    await db.members.where("ledgerId").equals(id).delete();
    await db.ledgers.delete(id);
    const s = await db.settings.get(1);
    if (s?.currentLedgerId === id) {
      const first = await db.ledgers.orderBy("id").first();
      await db.settings.update(1, { currentLedgerId: first?.id });
    }
  });
}

// --- transactions (ledger-scoped) ---
export function addTransaction(t: Transaction) {
  return db.transactions.add(t);
}
export async function listTransactions(ledgerId: number) {
  const arr = await db.transactions.where("ledgerId").equals(ledgerId).sortBy("date");
  return arr.reverse();
}
export function updateTransaction(id: number, patch: Partial<Transaction>) {
  return db.transactions.update(id, patch);
}
export function deleteTransaction(id: number) {
  return db.transactions.delete(id);
}

// --- rules (global) ---
export function getRules() {
  return db.rules.toArray();
}
export function addUserRule(keyword: string, category: string) {
  return db.rules.add({ keyword, category, source: "user" });
}

// --- cards (global) ---
export function listCards() {
  return db.cards.toArray();
}
export async function getDefaultCard(): Promise<Card | undefined> {
  return (await db.cards.filter((c) => c.isDefault).first()) ?? (await db.cards.toCollection().first());
}
export async function addCard(card: Omit<Card, "id">) {
  if (card.isDefault) await db.cards.toCollection().modify({ isDefault: false });
  return db.cards.add(card as Card);
}
export async function updateCard(id: number, patch: Partial<Card>) {
  if (patch.isDefault) await db.cards.toCollection().modify({ isDefault: false });
  return db.cards.update(id, patch);
}
export function deleteCard(id: number) {
  return db.cards.delete(id);
}

// --- members (ledger-scoped) ---
export function listMembers(ledgerId: number) {
  return db.members.where("ledgerId").equals(ledgerId).toArray();
}
export function addMember(ledgerId: number, name: string) {
  return db.members.add({ ledgerId, name });
}
export function deleteMember(id: number) {
  return db.members.delete(id);
}

// --- backup ---
export async function exportJSON(): Promise<string> {
  const [transactions, rules, settings, ledgers, cards, members] = await Promise.all([
    db.transactions.toArray(), db.rules.toArray(), db.settings.toArray(),
    db.ledgers.toArray(), db.cards.toArray(), db.members.toArray(),
  ]);
  return JSON.stringify({ transactions, rules, settings, ledgers, cards, members }, null, 2);
}
export async function importJSON(json: string): Promise<void> {
  const d = JSON.parse(json);
  await db.transaction("rw", db.transactions, db.rules, db.settings, db.ledgers, db.cards, db.members, async () => {
    await Promise.all([
      db.transactions.clear(), db.rules.clear(), db.settings.clear(),
      db.ledgers.clear(), db.cards.clear(), db.members.clear(),
    ]);
    await db.transactions.bulkAdd(d.transactions ?? []);
    await db.rules.bulkAdd(d.rules ?? []);
    await db.settings.bulkAdd(d.settings ?? []);
    await db.ledgers.bulkAdd(d.ledgers ?? []);
    await db.cards.bulkAdd(d.cards ?? []);
    await db.members.bulkAdd(d.members ?? []);
  });
}
```

- [ ] **Step 4: 통과 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx vitest run tests/db.test.ts`
Expected: PASS (기존 3 + 신규 2 = 5 tests).

- [ ] **Step 5: Commit**

```bash
export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"
git add src/lib/db.ts tests/db.test.ts && git commit -q -m "feat(v2): Dexie v2 schema + migration + ledger/card/member stores"
```

---

## Task A3: 현재 가계부로 데이터 스코프

**Files:** Modify `src/hooks/useLiveData.ts`, `src/components/QuickAddSheet.tsx`

- [ ] **Step 1: useLiveData.ts 교체**

`src/hooks/useLiveData.ts`:
```ts
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../lib/db";

export function useCurrentLedgerId() {
  return useLiveQuery(async () => (await db.settings.get(1))?.currentLedgerId, []);
}
export function useCurrentLedger() {
  return useLiveQuery(async () => {
    const lid = (await db.settings.get(1))?.currentLedgerId;
    return lid != null ? db.ledgers.get(lid) : undefined;
  }, []);
}
export function useTransactions() {
  return useLiveQuery(async () => {
    const lid = (await db.settings.get(1))?.currentLedgerId;
    if (lid == null) return [];
    const arr = await db.transactions.where("ledgerId").equals(lid).sortBy("date");
    return arr.reverse();
  }, []) ?? [];
}
export function useLedgers() {
  return useLiveQuery(() => db.ledgers.orderBy("id").toArray(), []) ?? [];
}
export function useCards() {
  return useLiveQuery(() => db.cards.toArray(), []) ?? [];
}
export function useMembers() {
  return useLiveQuery(async () => {
    const lid = (await db.settings.get(1))?.currentLedgerId;
    return lid != null ? db.members.where("ledgerId").equals(lid).toArray() : [];
  }, []) ?? [];
}
```

- [ ] **Step 2: QuickAddSheet에서 현재 가계부 id 세팅**

`src/components/QuickAddSheet.tsx`의 `import` 줄에 `getCurrentLedgerId`를 추가하고, `save()`에서 ledgerId를 채운다. 파일에서 다음 두 곳을 수정:

기존:
```ts
import { addTransaction, getRules, addUserRule } from "../lib/db";
```
변경:
```ts
import { addTransaction, getRules, addUserRule, getCurrentLedgerId } from "../lib/db";
```

기존 `save()`의 `addTransaction` 호출:
```ts
    await addTransaction({
      amount: parsed.amount,
      description: parsed.description,
      category,
      rawText: text,
      date: new Date().toISOString().slice(0, 10),
      createdAt: Date.now(),
    });
```
변경:
```ts
    const ledgerId = await getCurrentLedgerId();
    if (ledgerId == null) return;
    await addTransaction({
      ledgerId,
      amount: parsed.amount,
      description: parsed.description,
      category,
      rawText: text,
      date: new Date().toISOString().slice(0, 10),
      createdAt: Date.now(),
      payerType: "me",
    });
```

- [ ] **Step 3: 빌드 확인 (Transactions.tsx가 listTransactions 시그니처로 깨지면 A4에서 정리)**

Transactions.tsx는 `useTransactions()`(인자 없음)를 쓰므로 영향 없음. 빌드:
Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npm run build 2>&1 | grep -E "built in|error|Error"`
Expected: `built in ...` (성공).

- [ ] **Step 4: Commit**

```bash
export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"
git add src/hooks/useLiveData.ts src/components/QuickAddSheet.tsx && git commit -q -m "feat(v2): scope transactions/income to current ledger"
```

---

## Task A4: 가계부 전환·관리 UI + 홈/설정 연결

**Files:** Create `src/components/LedgerSwitcher.tsx`; Modify `src/screens/Home.tsx`, `src/screens/Settings.tsx`

- [ ] **Step 1: LedgerSwitcher 컴포넌트**

`src/components/LedgerSwitcher.tsx`:
```tsx
import { useState } from "react";
import { useLedgers, useCurrentLedgerId } from "../hooks/useLiveData";
import { setCurrentLedger, createLedger, renameLedger, deleteLedger } from "../lib/db";

export default function LedgerSwitcher({ onClose }: { onClose: () => void }) {
  const ledgers = useLedgers();
  const currentId = useCurrentLedgerId();
  const [newName, setNewName] = useState("");

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <p className="text-sm font-medium mb-2.5">가계부</p>
        {ledgers.map((l) => (
          <div key={l.id} className="flex items-center gap-2 py-2">
            <button className={`flex-1 text-left text-sm ${l.id === currentId ? "text-[color:var(--accent)] font-medium" : ""}`}
              onClick={async () => { await setCurrentLedger(l.id!); onClose(); }}>
              {l.id === currentId && <i className="ti ti-check mr-1" aria-hidden="true" />}{l.name}
            </button>
            <button aria-label="이름 수정" onClick={async () => {
              const name = prompt("가계부 이름", l.name);
              if (name) await renameLedger(l.id!, name);
            }}><i className="ti ti-edit text-neutral-400 text-base" aria-hidden="true" /></button>
            {ledgers.length > 1 && (
              <button aria-label="삭제" onClick={async () => {
                if (confirm(`'${l.name}' 가계부와 그 내역을 모두 삭제할까요?`)) await deleteLedger(l.id!);
              }}><i className="ti ti-trash text-neutral-300 text-base" aria-hidden="true" /></button>
            )}
          </div>
        ))}
        <div className="flex items-center gap-2 mt-2 pt-3 border-t border-neutral-100">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="새 가계부 이름"
            className="flex-1 text-sm border border-neutral-200 rounded-lg px-3 py-2 outline-none" />
          <button className="text-sm text-[color:var(--accent)]"
            onClick={async () => { if (newName) { await createLedger(newName); setNewName(""); } }}>추가</button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Home 헤더를 가계부 이름 + 전환으로**

`src/screens/Home.tsx`에서 상단 import에 다음 추가:
```ts
import { useState } from "react";
import { useCurrentLedger } from "../hooks/useLiveData";
import LedgerSwitcher from "../components/LedgerSwitcher";
```
`useIncome` 사용을 `useCurrentLedger`로 바꾼다. 기존:
```ts
  const txs = useTransactions();
  const income = useIncome();
```
변경:
```ts
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const txs = useTransactions();
  const ledger = useCurrentLedger();
  const income = ledger?.monthlyIncome ?? 0;
```
그리고 `import { useTransactions, useIncome }`에서 `useIncome`을 제거해 `import { useTransactions }`로 만든다.

헤더 블록 기존:
```tsx
      <div className="flex items-center justify-between mb-3">
        <span className="text-[15px] font-medium">{m}월</span>
        <button aria-label="설정" onClick={() => nav("/settings")}>
          <i className="ti ti-settings text-xl text-neutral-400" aria-hidden="true" />
        </button>
      </div>
```
변경:
```tsx
      <div className="flex items-center justify-between mb-3">
        <button className="flex items-center gap-1 text-[15px] font-medium" onClick={() => setSwitcherOpen(true)}>
          {ledger?.name ?? "가계부"} · {m}월 <i className="ti ti-chevron-down text-base text-neutral-400" aria-hidden="true" />
        </button>
        <button aria-label="설정" onClick={() => nav("/settings")}>
          <i className="ti ti-settings text-xl text-neutral-400" aria-hidden="true" />
        </button>
      </div>
```
그리고 컴포넌트 최상위 `return (`의 최상단 `<div className="p-4">` 바로 다음 줄에 스위처를 렌더:
```tsx
      {switcherOpen && <LedgerSwitcher onClose={() => setSwitcherOpen(false)} />}
```

- [ ] **Step 3: Settings 수입을 현재 가계부 수입으로**

`src/screens/Settings.tsx`에서 import 수정:
기존:
```ts
import { db, setMonthlyIncome, addUserRule, exportJSON, importJSON } from "../lib/db";
```
변경:
```ts
import { db, setLedgerIncome, addUserRule, exportJSON, importJSON, getCurrentLedgerId } from "../lib/db";
```
income live query 기존:
```ts
  const income = useLiveQuery(async () => (await db.settings.get(1))?.monthlyIncome ?? 0, []) ?? 0;
```
변경:
```ts
  const income = useLiveQuery(async () => {
    const lid = (await db.settings.get(1))?.currentLedgerId;
    return lid != null ? (await db.ledgers.get(lid))?.monthlyIncome ?? 0 : 0;
  }, []) ?? 0;
```
수입 입력 onBlur 기존:
```tsx
          onBlur={(e) => setMonthlyIncome(Number(e.target.value) || 0)}
```
변경:
```tsx
          onBlur={async (e) => {
            const lid = await getCurrentLedgerId();
            if (lid != null) await setLedgerIncome(lid, Number(e.target.value) || 0);
          }}
```

- [ ] **Step 4: 빌드 + 수동 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npm run build 2>&1 | grep -E "built in|error|Error"`
Expected: 성공. `npm run dev`로: 홈 헤더 탭 → 가계부 시트 → 추가/전환 시 내역·수입이 가계부별로 분리됨 확인.

- [ ] **Step 5: Commit**

```bash
export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"
git add -A && git commit -q -m "feat(v2-A): ledger switcher, per-ledger income"
```

---

# Phase B: 카드 타입 + 신용카드 정산

## Task B1: 결제주기 계산 (TDD)

**Files:** Create `src/lib/billing.ts`, `tests/billing.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

`tests/billing.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { cardBill } from "../src/lib/billing";
import { Card, Transaction } from "../src/types";

const credit: Card = {
  id: 1, name: "신한", type: "credit", color: "blue", isDefault: true,
  paymentDay: 1, cycleStartDay: 15, paymentMonthOffset: 1,
};
const check: Card = {
  id: 2, name: "체크", type: "check", color: "green", isDefault: false,
  paymentDay: 1, cycleStartDay: 1, paymentMonthOffset: 1,
};

const tx = (date: string, amount: number, settlement?: "pending" | "paid" | "prefunded"): Transaction => ({
  ledgerId: 1, amount, date, description: "", rawText: "", createdAt: 0,
  category: "기타", cardId: 1, payerType: "me", settlement,
});

describe("cardBill", () => {
  const today = new Date(2026, 2, 20); // 2026-03-20 (월 index 2 = 3월)

  it("체크카드는 결제예정 없음, 이번 달 사용액만", () => {
    const txs = [{ ...tx("2026-03-05", 10000), cardId: 2 }];
    const bill = cardBill(check, txs, today);
    expect(bill.nextPaymentDate).toBeNull();
    expect(bill.monthlyUsage).toBe(10000);
    expect(bill.needToDeposit).toBe(0);
  });

  it("신용카드: 다음 결제일과 창 합계 (3/15~4/14 → 5/1 결제)", () => {
    const txs = [
      tx("2026-03-16", 30000),          // 창 안 (pending)
      tx("2026-04-10", 20000),          // 창 안 (pending)
      tx("2026-03-10", 99000),          // 이전 창 (제외)
    ];
    const bill = cardBill(credit, txs, today);
    expect(bill.nextPaymentDate).toBe("2026-05-01");
    expect(bill.billAmount).toBe(50000);
    expect(bill.needToDeposit).toBe(50000);
  });

  it("바로결제(paid)는 결제예정액에서 제외, 선입금은 더 넣을 돈에서만 제외", () => {
    const txs = [
      tx("2026-03-16", 30000, "pending"),
      tx("2026-03-20", 20000, "prefunded"),
      tx("2026-03-25", 10000, "paid"),
    ];
    const bill = cardBill(credit, txs, today);
    expect(bill.billAmount).toBe(50000);     // pending + prefunded (paid 제외)
    expect(bill.needToDeposit).toBe(30000);  // pending 만
  });

  it("monthlyUsage는 달력 기준 카드별 합계", () => {
    const txs = [tx("2026-03-01", 1000), tx("2026-03-31", 2000), tx("2026-02-28", 9000)];
    expect(cardBill(credit, txs, today).monthlyUsage).toBe(3000);
  });
});
```

- [ ] **Step 2: 실패 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx vitest run tests/billing.test.ts`
Expected: FAIL — `cardBill` 미정의.

- [ ] **Step 3: billing.ts 구현**

`src/lib/billing.ts`:
```ts
import { Card, Transaction } from "../types";

export interface CardBill {
  monthlyUsage: number;
  nextPaymentDate: string | null;
  billAmount: number;    // pending + prefunded (paid 제외)
  needToDeposit: number; // pending 만
}

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function clampDay(year: number, monthIdx: number, day: number): Date {
  const last = new Date(year, monthIdx + 1, 0).getDate();
  return new Date(year, monthIdx, Math.min(day, last));
}
function parse(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// cycleStartDay로 시작하는 창: [start(month), start(nextMonth)-1일]
function windowFor(year: number, monthIdx: number, card: Card): { start: Date; end: Date; paymentDate: Date } {
  const start = clampDay(year, monthIdx, card.cycleStartDay);
  const nextStart = clampDay(year, monthIdx + 1, card.cycleStartDay);
  const end = new Date(nextStart.getFullYear(), nextStart.getMonth(), nextStart.getDate() - 1);
  const paymentDate = clampDay(end.getFullYear(), end.getMonth() + card.paymentMonthOffset, card.paymentDay);
  return { start, end, paymentDate };
}

export function cardBill(card: Card, allTxs: Transaction[], today: Date): CardBill {
  const txs = allTxs.filter((t) => t.cardId === card.id);

  const monthlyUsage = txs
    .filter((t) => {
      const d = parse(t.date);
      return d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth();
    })
    .reduce((s, t) => s + t.amount, 0);

  if (card.type === "check") {
    return { monthlyUsage, nextPaymentDate: null, billAmount: 0, needToDeposit: 0 };
  }

  // today 주변 창들 중 결제일이 오늘 이후인 가장 가까운 창
  const candidates = [-2, -1, 0, 1].map((off) =>
    windowFor(today.getFullYear(), today.getMonth() + off, card),
  );
  const upcoming = candidates
    .filter((w) => w.paymentDate.getTime() >= today.getTime())
    .sort((a, b) => a.paymentDate.getTime() - b.paymentDate.getTime())[0];

  if (!upcoming) return { monthlyUsage, nextPaymentDate: null, billAmount: 0, needToDeposit: 0 };

  const inWindow = txs.filter((t) => {
    const d = parse(t.date);
    return d.getTime() >= upcoming.start.getTime() && d.getTime() <= upcoming.end.getTime();
  });
  const billAmount = inWindow
    .filter((t) => t.settlement !== "paid")
    .reduce((s, t) => s + t.amount, 0);
  const needToDeposit = inWindow
    .filter((t) => (t.settlement ?? "pending") === "pending")
    .reduce((s, t) => s + t.amount, 0);

  return { monthlyUsage, nextPaymentDate: iso(upcoming.paymentDate), billAmount, needToDeposit };
}
```

- [ ] **Step 4: 통과 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx vitest run tests/billing.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"
git add src/lib/billing.ts tests/billing.test.ts && git commit -q -m "feat(v2-B): credit-card billing cycle calculation"
```

---

## Task B2: 입력 시트에 카드 칩

**Files:** Modify `src/components/QuickAddSheet.tsx`

- [ ] **Step 1: 카드 선택 상태 추가**

`src/components/QuickAddSheet.tsx` 상단 import에 추가:
```ts
import { listCards, getDefaultCard } from "../lib/db";
import { Card } from "../types";
```
컴포넌트 상태에 추가 (기존 `const [override, ...]` 아래):
```ts
  const [cards, setCards] = useState<Card[]>([]);
  const [cardId, setCardId] = useState<number | undefined>(undefined);
```
`useEffect` 안에 카드 로딩 추가 (기존 `getRules().then(setRules);` 옆):
```ts
    listCards().then(setCards);
    getDefaultCard().then((c) => setCardId(c?.id));
```
`save()`의 `addTransaction` 인자에 `cardId,`를 추가하고, 신용카드면 `settlement: "pending"`을 넣는다. 기존 객체에 다음 두 줄 추가:
```ts
      cardId,
      settlement: cards.find((c) => c.id === cardId)?.type === "credit" ? "pending" : undefined,
```

- [ ] **Step 2: 카드 칩 UI**

카테고리 칩 `div`(`flex gap-2 justify-center flex-wrap mb-4`) 바로 아래에 카드 칩 줄 추가 (카드가 있을 때만):
```tsx
        {cards.length > 0 && (
          <div className="flex gap-2 justify-center flex-wrap mb-4">
            {cards.map((c) => (
              <button key={c.id} onClick={() => setCardId(c.id)}
                className={`text-xs rounded-full px-3 py-1.5 border flex items-center gap-1 ${cardId === c.id ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>
                <i className="ti ti-credit-card text-sm" aria-hidden="true" />{c.name}
              </button>
            ))}
          </div>
        )}
```

- [ ] **Step 3: 빌드 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npm run build 2>&1 | grep -E "built in|error|Error"`
Expected: 성공.

- [ ] **Step 4: Commit**

```bash
export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"
git add src/components/QuickAddSheet.tsx && git commit -q -m "feat(v2-B): card chip in quick-add sheet"
```

---

## Task B3: 카드 화면 (사용액·결제예정·더 넣을 돈) + 정산 상태 변경

**Files:** Create `src/screens/Cards.tsx`; Modify `src/App.tsx`, `src/components/BottomNav.tsx`

- [ ] **Step 1: Cards 화면**

`src/screens/Cards.tsx`:
```tsx
import { useNavigate } from "react-router-dom";
import { useCards, useTransactions } from "../hooks/useLiveData";
import { updateTransaction } from "../lib/db";
import { cardBill } from "../lib/billing";
import { Settlement } from "../types";

const NEXT: Record<Settlement, Settlement> = { pending: "prefunded", prefunded: "paid", paid: "pending" };
const LABEL: Record<Settlement, string> = { pending: "미정", prefunded: "선입금", paid: "바로결제" };

export default function Cards() {
  const nav = useNavigate();
  const cards = useCards();
  const txs = useTransactions();
  const today = new Date();

  return (
    <div className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <button aria-label="뒤로" onClick={() => nav(-1)}><i className="ti ti-arrow-left text-neutral-500" aria-hidden="true" /></button>
        <span className="text-[15px] font-medium">카드</span>
      </div>

      {cards.length === 0 && <p className="text-sm text-neutral-400 mt-4">설정에서 카드를 추가해보세요.</p>}

      {cards.map((c) => {
        const bill = cardBill(c, txs, today);
        return (
          <div key={c.id} className="bg-white border border-neutral-200 rounded-xl p-4 mb-3">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-lg bg-[color:var(--bg-accent)] flex items-center justify-center">
                <i className="ti ti-credit-card text-[color:var(--accent)]" aria-hidden="true" />
              </div>
              <span className="text-sm font-medium">{c.name}</span>
              <span className="text-[11px] text-neutral-400">{c.type === "credit" ? "신용" : "체크"}</span>
              {c.isDefault && <span className="text-[10px] text-[color:var(--accent)] bg-[color:var(--bg-accent)] rounded-full px-2 py-0.5 ml-auto">기본</span>}
            </div>
            <div className="flex justify-between text-xs mb-1.5"><span className="text-neutral-500">이번 달 사용액</span><span className="font-medium">{bill.monthlyUsage.toLocaleString()}</span></div>
            {c.type === "credit" && (
              <>
                <div className="flex justify-between text-xs mb-1.5"><span className="text-neutral-500">다음 결제예정</span><span className="font-medium">{bill.nextPaymentDate ?? "-"} · {bill.billAmount.toLocaleString()}</span></div>
                <div className="flex justify-between text-xs"><span className="text-neutral-500">통장에 더 넣을 돈</span><span className="font-medium text-[color:var(--accent)]">{bill.needToDeposit.toLocaleString()}</span></div>
              </>
            )}
          </div>
        );
      })}

      {cards.some((c) => c.type === "credit") && (
        <div className="bg-white border border-neutral-200 rounded-xl p-4 mt-1">
          <p className="text-[13px] text-neutral-500 mb-2">신용카드 지출 정산 (탭해서 상태 변경)</p>
          {txs.filter((t) => t.cardId && cards.find((c) => c.id === t.cardId)?.type === "credit").map((t) => (
            <div key={t.id} className="flex items-center gap-2 py-1.5 text-xs">
              <span className="flex-1">{t.date.slice(5)} {t.description || t.category}</span>
              <span className="text-neutral-500">{t.amount.toLocaleString()}</span>
              <button className="rounded-full px-2 py-1 bg-neutral-100"
                onClick={() => updateTransaction(t.id!, { settlement: NEXT[t.settlement ?? "pending"] })}>
                {LABEL[t.settlement ?? "pending"]}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: 라우트 + 홈에서 진입**

`src/App.tsx`에 라우트 추가:
```tsx
import Cards from "./screens/Cards";
```
`<Routes>` 안에 추가:
```tsx
        <Route path="/cards" element={<Cards />} />
```

`src/screens/Home.tsx`의 설정 톱니 버튼 옆(헤더 오른쪽)에 카드 바로가기 추가. 기존 헤더 우측 버튼을 다음으로 교체:
```tsx
        <div className="flex items-center gap-3">
          <button aria-label="카드" onClick={() => nav("/cards")}>
            <i className="ti ti-credit-card text-xl text-neutral-400" aria-hidden="true" />
          </button>
          <button aria-label="설정" onClick={() => nav("/settings")}>
            <i className="ti ti-settings text-xl text-neutral-400" aria-hidden="true" />
          </button>
        </div>
```

- [ ] **Step 3: 빌드 + 수동 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npm run build 2>&1 | grep -E "built in|error|Error"`
Expected: 성공. `npm run dev`로 카드 화면에서 사용액·결제예정·더 넣을 돈 표시 및 정산 상태 토글 확인.

- [ ] **Step 4: Commit**

```bash
export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"
git add -A && git commit -q -m "feat(v2-B): cards screen with bill/deposit + settlement toggle"
```

---

## Task B4: 설정에서 카드 관리

**Files:** Modify `src/screens/Settings.tsx`

- [ ] **Step 1: 카드 관리 UI 추가**

`src/screens/Settings.tsx` import에 추가:
```ts
import { useCards } from "../hooks/useLiveData";
import { addCard, updateCard, deleteCard } from "../lib/db";
```
컴포넌트 상단(기존 `const rules = ...` 근처)에 추가:
```ts
  const cards = useCards();
```
카테고리 사전 블록과 백업 버튼 사이에 카드 관리 블록 추가:
```tsx
      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden mb-3">
        <p className="px-3 py-2.5 text-[11px] text-neutral-500 border-b border-neutral-200">카드</p>
        {cards.map((c) => (
          <div key={c.id} className="px-3 py-2 border-b border-neutral-100 last:border-0 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-medium">{c.name}</span>
              <select value={c.type} onChange={(e) => updateCard(c.id!, { type: e.target.value as "credit" | "check" })} className="text-xs">
                <option value="credit">신용</option>
                <option value="check">체크</option>
              </select>
              <label className="flex items-center gap-1 text-neutral-500">
                <input type="checkbox" checked={c.isDefault} onChange={() => updateCard(c.id!, { isDefault: true })} />기본
              </label>
              <button aria-label="삭제" className="ml-auto" onClick={() => deleteCard(c.id!)}><i className="ti ti-trash text-neutral-300" aria-hidden="true" /></button>
            </div>
            {c.type === "credit" && (
              <div className="flex items-center gap-2 mt-1 text-neutral-500">
                결제일<input type="number" defaultValue={c.paymentDay} className="w-12 border border-neutral-200 rounded px-1" onBlur={(e) => updateCard(c.id!, { paymentDay: Number(e.target.value) })} />
                시작일<input type="number" defaultValue={c.cycleStartDay} className="w-12 border border-neutral-200 rounded px-1" onBlur={(e) => updateCard(c.id!, { cycleStartDay: Number(e.target.value) })} />
                +월<input type="number" defaultValue={c.paymentMonthOffset} className="w-10 border border-neutral-200 rounded px-1" onBlur={(e) => updateCard(c.id!, { paymentMonthOffset: Number(e.target.value) })} />
              </div>
            )}
          </div>
        ))}
        <button className="px-3 py-2 text-xs text-[color:var(--accent)] flex items-center gap-1"
          onClick={() => {
            const name = prompt("카드 이름");
            if (name) addCard({ name, type: "credit", color: "blue", isDefault: cards.length === 0, paymentDay: 1, cycleStartDay: 1, paymentMonthOffset: 1 });
          }}>
          <i className="ti ti-plus text-sm" aria-hidden="true" /> 카드 추가
        </button>
      </div>
```

- [ ] **Step 2: 빌드 + 수동 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npm run build 2>&1 | grep -E "built in|error|Error"`
Expected: 성공. `npm run dev`로 카드 추가·타입 변경·결제주기 설정·기본 지정 확인.

- [ ] **Step 3: Commit**

```bash
export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"
git add src/screens/Settings.tsx && git commit -q -m "feat(v2-B): card management in settings"
```

---

# Phase C: 지출 담당자 태깅

## Task C1: 입력 시트에 담당자 칩

**Files:** Modify `src/components/QuickAddSheet.tsx`

- [ ] **Step 1: 담당자 상태 추가**

`src/components/QuickAddSheet.tsx`의 db import 줄을 아래 최종 형태로 만든다(A3·B2에서 이미 추가된 것들에 `listMembers`만 더함):
```ts
import { addTransaction, getRules, addUserRule, getCurrentLedgerId, listCards, getDefaultCard, listMembers } from "../lib/db";
```
types import 줄도 아래 최종 형태로 만든다(B2에서 추가한 `Card`에 `PayerType`을 더함):
```ts
import { CategoryRule, Card, PayerType } from "../types";
```

상태 추가:
```ts
  const [members, setMembers] = useState<{ id?: number; name: string }[]>([]);
  const [payerType, setPayerType] = useState<PayerType>("me");
  const [payerMemberId, setPayerMemberId] = useState<number | undefined>(undefined);
```
`useEffect`에 멤버 로딩 추가:
```ts
    getCurrentLedgerId().then((lid) => { if (lid != null) listMembers(lid).then(setMembers); });
```
`save()`의 addTransaction 인자에 추가:
```ts
      payerType,
      payerMemberId: payerType === "member" ? payerMemberId : undefined,
```
(기존에 있던 `payerType: "me"` 줄은 제거하고 위 `payerType` 상태값으로 대체한다.)

- [ ] **Step 2: 담당자 칩 UI**

카드 칩 블록 아래에 추가:
```tsx
        <div className="flex gap-2 justify-center flex-wrap mb-4">
          <button onClick={() => setPayerType("me")}
            className={`text-xs rounded-full px-3 py-1.5 border ${payerType === "me" ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>나</button>
          <button onClick={() => setPayerType("shared")}
            className={`text-xs rounded-full px-3 py-1.5 border ${payerType === "shared" ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>공동</button>
          {members.map((mm) => (
            <button key={mm.id} onClick={() => { setPayerType("member"); setPayerMemberId(mm.id); }}
              className={`text-xs rounded-full px-3 py-1.5 border ${payerType === "member" && payerMemberId === mm.id ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>{mm.name}</button>
          ))}
        </div>
```

- [ ] **Step 3: 빌드 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npm run build 2>&1 | grep -E "built in|error|Error"`
Expected: 성공.

- [ ] **Step 4: Commit**

```bash
export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"
git add src/components/QuickAddSheet.tsx && git commit -q -m "feat(v2-C): payer chip in quick-add sheet"
```

---

## Task C2: 내역 담당자 표시·필터 + 설정 구성원 관리

**Files:** Modify `src/screens/Transactions.tsx`, `src/screens/Settings.tsx`

- [ ] **Step 1: 내역에 담당자 배지 + 필터**

`src/screens/Transactions.tsx` import에 추가:
```ts
import { useMembers } from "../hooks/useLiveData";
```
상태·데이터 추가 (기존 `const [q, setQ] = ...` 아래):
```ts
  const members = useMembers();
  const [payerFilter, setPayerFilter] = useState<string>("all"); // all | me | shared | member:<id>
```
`filtered` 계산을 담당자 필터까지 반영하도록 교체:
```ts
  const filtered = txs.filter((t) => {
    const textOk = t.description.includes(q) || t.category.includes(q);
    let payerOk = true;
    if (payerFilter === "me") payerOk = t.payerType === "me";
    else if (payerFilter === "shared") payerOk = t.payerType === "shared";
    else if (payerFilter.startsWith("member:")) payerOk = t.payerType === "member" && t.payerMemberId === Number(payerFilter.slice(7));
    return textOk && payerOk;
  });
  const payerLabel = (t: typeof txs[number]) =>
    t.payerType === "me" ? "나" : t.payerType === "shared" ? "공동" : members.find((mm) => mm.id === t.payerMemberId)?.name ?? "구성원";
```
검색창 `div` 바로 아래에 필터 칩 추가:
```tsx
      <div className="flex gap-1.5 flex-wrap mb-2">
        {[["all", "전체"], ["me", "나"], ["shared", "공동"], ...members.map((mm) => [`member:${mm.id}`, mm.name] as [string, string])].map(([v, label]) => (
          <button key={v} onClick={() => setPayerFilter(v)}
            className={`text-xs rounded-full px-2.5 py-1 border ${payerFilter === v ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-500"}`}>{label}</button>
        ))}
      </div>
```
각 거래 행의 설명 아래(카테고리 버튼 옆)에 담당자 배지를 추가. 기존 `<p className="text-sm">{t.description || "(내용 없음)"}</p>` 를 다음으로 교체:
```tsx
                <p className="text-sm">{t.description || "(내용 없음)"} <span className="text-[10px] text-neutral-400">· {payerLabel(t)}</span></p>
```

- [ ] **Step 2: 설정에 구성원 관리**

`src/screens/Settings.tsx` import에 추가:
```ts
import { useMembers } from "../hooks/useLiveData";
import { addMember, deleteMember, getCurrentLedgerId } from "../lib/db";
```
(주의: `getCurrentLedgerId`가 A4에서 이미 import되어 있으면 중복 추가하지 말 것.)
상단에 추가:
```ts
  const members = useMembers();
  const [memberName, setMemberName] = useState("");
```
카드 관리 블록 아래에 구성원 블록 추가:
```tsx
      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden mb-3">
        <p className="px-3 py-2.5 text-[11px] text-neutral-500 border-b border-neutral-200">구성원 (이 가계부)</p>
        {members.map((mm) => (
          <div key={mm.id} className="flex justify-between items-center px-3 py-2 text-xs border-b border-neutral-100 last:border-0">
            <span>{mm.name}</span>
            <button aria-label="삭제" onClick={() => deleteMember(mm.id!)}><i className="ti ti-trash text-neutral-300" aria-hidden="true" /></button>
          </div>
        ))}
        <div className="flex items-center gap-2 px-3 py-2">
          <input value={memberName} onChange={(e) => setMemberName(e.target.value)} placeholder="이름 (예: 배우자)"
            className="flex-1 text-xs border border-neutral-200 rounded px-2 py-1 outline-none" />
          <button className="text-xs text-[color:var(--accent)]"
            onClick={async () => { const lid = await getCurrentLedgerId(); if (lid != null && memberName) { await addMember(lid, memberName); setMemberName(""); } }}>추가</button>
        </div>
      </div>
```

- [ ] **Step 3: 빌드 + 수동 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npm run build 2>&1 | grep -E "built in|error|Error"`
Expected: 성공. `npm run dev`로: 설정에서 구성원 추가 → 입력 시트에 담당자 칩 → 내역에서 담당자 배지·필터 확인.

- [ ] **Step 4: Commit**

```bash
export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"
git add -A && git commit -q -m "feat(v2-C): payer badges/filter in history, member management"
```

---

# 마무리

## Task Z: 전체 점검

- [ ] **Step 1: 전체 테스트**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx vitest run`
Expected: parser(7) + categorizer(4) + aggregate(5) + db(5) + billing(4) = 25 PASS.

- [ ] **Step 2: 마이그레이션 실전 확인**

기존 v1 데이터가 있는 브라우저에서 `npm run dev` → 앱이 뜨면서 기존 지출이 "기본 가계부"로 이관됐는지, 수입이 유지됐는지 확인. (fake-indexeddb 유닛테스트로는 커버 안 되는 실 업그레이드 경로)

- [ ] **Step 3: 프로덕션 빌드**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npm run build`
Expected: 성공.

- [ ] **Step 4: 최종 커밋**

```bash
export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"
git add -A && git commit -q -m "chore(v2): full test pass, build ok" --allow-empty
```

## 완료 기준

- 테스트 25개 통과, 프로덕션 빌드 성공.
- 여러 가계부 생성·전환, 가계부별 내역·수입 분리.
- 카드 신용/체크 구분, 신용카드 결제예정액·통장에 더 넣을 돈 계산, 정산 상태 토글.
- 지출 담당자(나/함께/구성원) 태깅·필터.
- 기존 v1 데이터가 "기본 가계부"로 정상 마이그레이션.

## v3 (이 계획 밖)

실시간 공유는 서버·계정·동기화가 필요한 별도 대형 단계. 착수 시 별도 기획서·계획서 작성. v2-C의 로컬 구성원이 실제 계정으로 승격되는 방향.
