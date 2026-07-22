# 거래 수정 UI 분리 (TxEditSheet) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 거래 수정을 자연어 재파싱 대신 금액·내용·카테고리 등 독립 필드로 편집하는 전용 컴포넌트(`TxEditSheet`)로 분리하고, `QuickAddSheet`는 자연어 추가 전용으로 단순화한다.

**Architecture:** 저장 필드 조립을 순수 함수 `buildTxEditFields`로 뽑아 단위 테스트한다. 칩 선택 UI(`ChipSelect`)와 폼 메타 로딩(`useTxFormMeta`)을 공통화해 추가·수정 컴포넌트가 공유한다. `TxDetailSheet`와 `Transactions`의 수정 진입점이 `TxEditSheet`를 연다.

**Tech Stack:** React 18 + TypeScript, Tailwind, Vitest + @testing-library/react (jsdom), Supabase.

**Note:** 이 브랜치(`claude/v3-supabase`)에서 직접 작업한다. 별도 워크트리 없음. 테스트/타입체크는 Node 22 필요: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"`.

**참조 스펙:** `docs/superpowers/specs/2026-07-22-tx-edit-sheet-design.md`

---

## File Structure

- Create: `src/lib/buildTxEditFields.ts` — 수정 폼 상태 → `Partial<Transaction>` 패치 조립 (순수 함수).
- Create: `src/lib/buildTxEditFields.test.ts` — 위 함수 단위 테스트.
- Create: `src/hooks/useTxFormMeta.ts` — 카드·멤버·내 memberId 로딩 훅 (추가·수정 공용).
- Create: `src/components/ChipSelect.tsx` — pill 스타일 선택 UI (단일/다중 무관, presentational).
- Create: `src/components/ChipSelect.test.tsx` — 렌더/클릭 테스트.
- Create: `src/components/TxEditSheet.tsx` — 구조화 수정 폼 바텀시트.
- Modify: `src/components/TxDetailSheet.tsx` — 수정 시 `QuickAddSheet` 대신 `TxEditSheet`.
- Modify: `src/screens/Transactions.tsx` — 행의 수정 버튼이 `TxEditSheet`를 열도록.
- Modify: `src/components/QuickAddSheet.tsx` — `editTx` 분기 제거, `useTxFormMeta`·`ChipSelect` 채택.

---

## Task 1: `buildTxEditFields` 순수 함수

수정 폼 상태에서 `updateTransaction`에 넘길 패치를 조립한다. 수입/지출 분기, settlement 파생 규칙을 여기에 격리한다.

**Files:**
- Create: `src/lib/buildTxEditFields.ts`
- Test: `src/lib/buildTxEditFields.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

Create `src/lib/buildTxEditFields.test.ts`:

```typescript
import { describe, test, expect } from "vitest";
import { buildTxEditFields } from "./buildTxEditFields";
import { Card } from "../types";

const credit: Card = { id: "c1", ledgerId: "l1", name: "신용", type: "credit" } as Card;
const debit: Card = { id: "c2", ledgerId: "l1", name: "체크", type: "debit" } as Card;

const base = {
  kind: "expense" as const,
  amount: 5000,
  description: "점심",
  category: "식비",
  date: "2026-07-22",
  cardId: undefined as string | undefined,
  participantIds: ["m1"],
  cards: [credit, debit],
  prevSettlement: undefined as "pending" | "prefunded" | "paid" | undefined,
};

describe("buildTxEditFields", () => {
  test("지출 + 신용카드: 기존 settlement 보존", () => {
    const f = buildTxEditFields({ ...base, cardId: "c1", prevSettlement: "paid" });
    expect(f.settlement).toBe("paid");
    expect(f.cardId).toBe("c1");
    expect(f.category).toBe("식비");
    expect(f.participantMemberIds).toEqual(["m1"]);
  });

  test("지출 + 신용카드, 기존 settlement 없음: pending 기본값", () => {
    const f = buildTxEditFields({ ...base, cardId: "c1", prevSettlement: undefined });
    expect(f.settlement).toBe("pending");
  });

  test("지출 + 체크카드: settlement 없음", () => {
    const f = buildTxEditFields({ ...base, cardId: "c2", prevSettlement: "paid" });
    expect(f.settlement).toBeUndefined();
  });

  test("수입: category '수입', 카드·참여자 비움, settlement 없음", () => {
    const f = buildTxEditFields({ ...base, kind: "income", cardId: "c1", prevSettlement: "paid" });
    expect(f.category).toBe("수입");
    expect(f.cardId).toBeUndefined();
    expect(f.participantMemberIds).toEqual([]);
    expect(f.settlement).toBeUndefined();
    expect(f.amount).toBe(5000);
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx vitest run src/lib/buildTxEditFields.test.ts`
Expected: FAIL — `buildTxEditFields` is not defined / 모듈 없음.

- [ ] **Step 3: 최소 구현**

Create `src/lib/buildTxEditFields.ts`:

```typescript
import { Card, Settlement, Transaction, TxKind } from "../types";

export interface TxEditState {
  kind: TxKind;
  amount: number;
  description: string;
  category: string;
  date: string;
  cardId?: string;
  participantIds: string[];
  cards: Card[];
  prevSettlement?: Settlement;
}

// 수정 폼 상태 → updateTransaction용 패치. 자연어 파싱 없이 값을 그대로 조립한다.
// settlement은 사용자 입력이 아니라 선택 카드 종류에서 파생된다(신용카드면 기존 값 보존).
export function buildTxEditFields(s: TxEditState): Partial<Transaction> {
  const isIncome = s.kind === "income";
  const card = s.cards.find((c) => c.id === s.cardId);
  return {
    kind: s.kind,
    amount: s.amount,
    description: s.description,
    category: isIncome ? "수입" : s.category,
    date: s.date,
    cardId: isIncome ? undefined : s.cardId,
    participantMemberIds: isIncome ? [] : s.participantIds,
    settlement: !isIncome && card?.type === "credit" ? (s.prevSettlement ?? "pending") : undefined,
  };
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx vitest run src/lib/buildTxEditFields.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: 커밋**

```bash
git add src/lib/buildTxEditFields.ts src/lib/buildTxEditFields.test.ts
git commit -m "feat(v3-p2): buildTxEditFields 순수 함수 + 테스트"
```

---

## Task 2: `ChipSelect` 공통 컴포넌트

카테고리/카드/참여자 선택에 공용으로 쓰는 pill 선택 UI. 단일/다중 여부는 부모가 `isActive`/`onPick`으로 결정한다.

**Files:**
- Create: `src/components/ChipSelect.tsx`
- Test: `src/components/ChipSelect.test.tsx`

- [ ] **Step 1: 실패하는 테스트 작성**

Create `src/components/ChipSelect.test.tsx`:

```tsx
import { describe, test, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ChipSelect from "./ChipSelect";

describe("ChipSelect", () => {
  test("옵션을 렌더하고 클릭 시 onPick(id) 호출", () => {
    const onPick = vi.fn();
    render(
      <ChipSelect
        options={[{ id: "a", label: "식비" }, { id: "b", label: "교통" }]}
        isActive={(id) => id === "a"}
        onPick={onPick}
      />,
    );
    expect(screen.getByText("식비")).toBeInTheDocument();
    fireEvent.click(screen.getByText("교통"));
    expect(onPick).toHaveBeenCalledWith("b");
  });

  test("활성 옵션에 accent 스타일 적용", () => {
    render(
      <ChipSelect
        options={[{ id: "a", label: "식비" }]}
        isActive={() => true}
        onPick={() => {}}
      />,
    );
    expect(screen.getByText("식비").className).toContain("var(--accent)");
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx vitest run src/components/ChipSelect.test.tsx`
Expected: FAIL — 모듈 없음.

- [ ] **Step 3: 최소 구현**

Create `src/components/ChipSelect.tsx`:

```tsx
// pill 스타일 선택 UI. 단일/다중 선택 상태는 부모가 isActive/onPick으로 관리한다.
export interface ChipOption {
  id: string;
  label: string;
  icon?: string;
}

export default function ChipSelect({
  options,
  isActive,
  onPick,
}: {
  options: ChipOption[];
  isActive: (id: string) => boolean;
  onPick: (id: string) => void;
}) {
  return (
    <div className="flex gap-1.5 justify-center flex-wrap">
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onPick(o.id)}
          className={`text-xs rounded-full px-2.5 py-1 border flex items-center gap-1 ${
            isActive(o.id)
              ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]"
              : "border-neutral-200 text-neutral-600"
          }`}
        >
          {o.icon && <i className={`ti ti-${o.icon} text-sm`} aria-hidden="true" />}
          {o.label}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx vitest run src/components/ChipSelect.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 5: 커밋**

```bash
git add src/components/ChipSelect.tsx src/components/ChipSelect.test.tsx
git commit -m "feat(v3-p2): ChipSelect 공통 선택 컴포넌트 + 테스트"
```

---

## Task 3: `useTxFormMeta` 훅

카드·멤버·내 memberId 로딩을 추출한다. 얇은 IO 래퍼라 단위 테스트 없이 타입체크 + 소비 컴포넌트로 검증한다 (코드베이스에 훅 테스트 인프라 없음, mocking 비용 대비 가치 낮음).

**Files:**
- Create: `src/hooks/useTxFormMeta.ts`

- [ ] **Step 1: 구현**

Create `src/hooks/useTxFormMeta.ts`:

```typescript
import { useEffect, useState } from "react";
import { getCurrentLedgerId, listCards, listLedgerMembers } from "../lib/api";
import { supabase } from "../lib/supabase";
import { Card, LedgerMember } from "../types";

// 거래 입력 폼(추가/수정)이 공유하는 메타데이터 로딩.
// 자동 분류 규칙(getRules)·기본 카드(getDefaultCard)는 추가 전용이라 여기 넣지 않는다.
export function useTxFormMeta() {
  const [cards, setCards] = useState<Card[]>([]);
  const [members, setMembers] = useState<LedgerMember[]>([]);
  const [myMemberId, setMyMemberId] = useState<string | undefined>();

  useEffect(() => {
    const lid = getCurrentLedgerId();
    if (!lid) return;
    listCards(lid).then(setCards);
    listLedgerMembers(lid).then(async (ms) => {
      setMembers(ms);
      const { data: { user } } = await supabase.auth.getUser();
      setMyMemberId(ms.find((m) => m.userId === user?.id)?.id);
    });
  }, []);

  return { cards, members, myMemberId };
}
```

- [ ] **Step 2: 타입체크**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx tsc --noEmit`
Expected: 에러 없음 (exit 0).

- [ ] **Step 3: 커밋**

```bash
git add src/hooks/useTxFormMeta.ts
git commit -m "feat(v3-p2): useTxFormMeta 폼 메타 로딩 훅"
```

---

## Task 4: `TxEditSheet` 컴포넌트

구조화 수정 폼. `buildTxEditFields`, `ChipSelect`, `useTxFormMeta`, `CommaInput`을 조합한다.

**Files:**
- Create: `src/components/TxEditSheet.tsx`

- [ ] **Step 1: 구현**

Create `src/components/TxEditSheet.tsx`:

```tsx
import { useState } from "react";
import { useCategories } from "../hooks/useLiveData";
import { useTxFormMeta } from "../hooks/useTxFormMeta";
import { updateTransaction } from "../lib/api";
import { buildTxEditFields } from "../lib/buildTxEditFields";
import { Transaction, TxKind } from "../types";
import CommaInput from "./CommaInput";
import ChipSelect from "./ChipSelect";

// 기존 거래를 각 필드로 편집하는 구조화 폼. 자연어 파싱 없음(추가 흐름은 QuickAddSheet).
export default function TxEditSheet({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const categories = useCategories();
  const { cards, members, myMemberId } = useTxFormMeta();
  const [kind, setKind] = useState<TxKind>(tx.kind);
  const [amount, setAmount] = useState(tx.amount);
  const [description, setDescription] = useState(tx.description);
  const [category, setCategory] = useState(tx.category);
  const [date, setDate] = useState(tx.date);
  const [cardId, setCardId] = useState<string | undefined>(tx.cardId);
  const [participantIds, setParticipantIds] = useState<string[]>(tx.participantMemberIds ?? []);
  const isIncome = kind === "income";

  async function save() {
    if (amount <= 0) return;
    const fields = buildTxEditFields({
      kind, amount, description, category, date, cardId, participantIds,
      cards, prevSettlement: tx.settlement,
    });
    await updateTransaction(tx.id!, fields);
    onClose();
  }

  const tab = (active: boolean, color: string) =>
    `flex-1 text-center text-xs py-1.5 rounded-full ${active ? `bg-white font-medium ${color}` : "text-neutral-400"}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <p className="text-center text-sm font-medium mb-2.5">내역 수정</p>

        <div className="flex gap-1 bg-neutral-100 rounded-full p-1 mb-2.5">
          <button className={tab(!isIncome, "text-red-500")} onClick={() => setKind("expense")}>지출</button>
          <button className={tab(isIncome, "text-[color:var(--accent)]")} onClick={() => setKind("income")}>수입</button>
        </div>

        <label className="block text-[11px] text-neutral-400 mb-1">금액</label>
        <div className="flex items-baseline gap-1 border border-[color:var(--accent)] rounded-xl px-3.5 py-2.5 mb-2.5">
          <CommaInput value={amount} onCommit={setAmount} placeholder="0" className="flex-1 text-[15px] outline-none text-right bg-transparent" />
          <span className="text-sm text-neutral-500">원</span>
        </div>

        <label className="block text-[11px] text-neutral-400 mb-1">내용</label>
        <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="내용"
          className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-[15px] outline-none mb-2.5" />

        {!isIncome && categories.length > 0 && (
          <>
            <label className="block text-[11px] text-neutral-400 mb-1">분류</label>
            <div className="mb-2.5">
              <ChipSelect options={categories.map((c) => ({ id: c.name, label: c.name }))}
                isActive={(id) => id === category} onPick={setCategory} />
            </div>
          </>
        )}

        <label className="block text-[11px] text-neutral-400 mb-1">날짜</label>
        <div className="flex items-center px-3.5 py-2 border border-neutral-200 rounded-xl mb-2.5 text-sm">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full outline-none bg-transparent" />
        </div>

        {!isIncome && cards.length > 0 && (
          <>
            <label className="block text-[11px] text-neutral-400 mb-1">카드</label>
            <div className="mb-2.5">
              <ChipSelect options={cards.map((c) => ({ id: c.id!, label: c.name, icon: "credit-card" }))}
                isActive={(id) => id === cardId}
                onPick={(id) => setCardId((cur) => (cur === id ? undefined : id))} />
            </div>
          </>
        )}

        {!isIncome && members.length > 0 && (
          <>
            <label className="block text-[11px] text-neutral-400 mb-1">함께한 사람</label>
            <div className="mb-3">
              <ChipSelect options={members.map((m) => ({ id: m.id!, label: m.id === myMemberId ? "나" : (m.nickname ?? "") }))}
                isActive={(id) => participantIds.includes(id)}
                onPick={(id) => setParticipantIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))} />
            </div>
          </>
        )}

        <div className="flex gap-2">
          <button onClick={onClose} className="px-4 rounded-xl py-3 text-sm font-medium text-neutral-500 bg-neutral-100">취소</button>
          <button onClick={save} disabled={amount <= 0}
            className="flex-1 flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">
            <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: 타입체크**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx tsc --noEmit`
Expected: 에러 없음 (exit 0). 특히 `Card.id`, `LedgerMember.id`가 optional이면 `!`로 처리됨 확인.

- [ ] **Step 3: 커밋**

```bash
git add src/components/TxEditSheet.tsx
git commit -m "feat(v3-p2): TxEditSheet 구조화 수정 폼"
```

---

## Task 5: 수정 진입점을 TxEditSheet로 연결

`TxDetailSheet`의 수정 버튼과 `Transactions` 행의 연필 버튼이 `TxEditSheet`를 열도록 교체한다.

**Files:**
- Modify: `src/components/TxDetailSheet.tsx`
- Modify: `src/screens/Transactions.tsx`

- [ ] **Step 1: TxDetailSheet 교체**

`src/components/TxDetailSheet.tsx`에서 import 교체:

```tsx
// 변경 전
import QuickAddSheet from "./QuickAddSheet";
// 변경 후
import TxEditSheet from "./TxEditSheet";
```

그리고 편집 분기 교체 (현재 `if (editing) return <QuickAddSheet editTx={tx} onClose={onClose} />;`):

```tsx
if (editing) return <TxEditSheet tx={tx} onClose={onClose} />;
```

- [ ] **Step 2: Transactions 행 수정 버튼 교체**

`src/screens/Transactions.tsx`:

import에 추가 (이미 `TxDetailSheet` import 있음):

```tsx
import TxEditSheet from "../components/TxEditSheet";
```

시트 렌더 부분 (현재 `{editTx && <QuickAddSheet editTx={editTx} onClose={() => setEditTx(null)} />}`)를 교체:

```tsx
{editTx && <TxEditSheet tx={editTx} onClose={() => setEditTx(null)} />}
```

`QuickAddSheet` import가 `Transactions.tsx`에서 더 이상 쓰이지 않으면 해당 import 줄을 제거한다.

- [ ] **Step 3: 타입체크**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx tsc --noEmit`
Expected: 에러 없음. `QuickAddSheet` 미사용 import가 남아 있으면 제거.

- [ ] **Step 4: 커밋**

```bash
git add src/components/TxDetailSheet.tsx src/screens/Transactions.tsx
git commit -m "feat(v3-p2): 수정 진입점을 TxEditSheet로 연결"
```

---

## Task 6: QuickAddSheet 단순화 (자연어 추가 전용)

`editTx` prop과 관련 분기를 제거하고, 카드·멤버 로딩을 `useTxFormMeta`로, 칩 UI를 `ChipSelect`로 교체한다. 자연어 파싱·자동 분류·기본 카드 선택은 유지한다.

**Files:**
- Modify: `src/components/QuickAddSheet.tsx`

- [ ] **Step 1: 전체 교체**

`src/components/QuickAddSheet.tsx` 전체를 아래로 교체:

```tsx
import { useEffect, useMemo, useRef, useState } from "react";
import { parseExpense } from "../lib/parser";
import { categorize } from "../lib/categorizer";
import { addTransaction, getRules, getCurrentLedgerId, getDefaultCard } from "../lib/api";
import { useCategories } from "../hooks/useLiveData";
import { useTxFormMeta } from "../hooks/useTxFormMeta";
import { CategoryRule, TxKind } from "../types";
import ChipSelect from "./ChipSelect";

const today = () => new Date().toISOString().slice(0, 10);

export default function QuickAddSheet({ onClose, initialDate }: { onClose: () => void; initialDate?: string }) {
  const categories = useCategories();
  const { cards, members, myMemberId } = useTxFormMeta();
  const [kind, setKind] = useState<TxKind>("expense");
  const [text, setText] = useState("");
  const [date, setDate] = useState(initialDate ?? today());
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const [override, setOverride] = useState<string | null>(null);
  const [cardId, setCardId] = useState<string | undefined>();
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [showDetail, setShowDetail] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const lid = getCurrentLedgerId();
    if (lid) {
      getRules(lid).then(setRules);
      getDefaultCard(lid).then((c) => setCardId(c?.id));
    }
    inputRef.current?.focus();
  }, []);

  // 멤버가 로드되면 '나'를 기본 참여자로 선택
  useEffect(() => {
    if (myMemberId) setParticipantIds([myMemberId]);
  }, [myMemberId]);

  const parsed = useMemo(() => parseExpense(text), [text]);
  const autoCategory = useMemo(() => categorize(parsed.description, rules), [parsed.description, rules]);
  const category = override ?? autoCategory;
  const isIncome = kind === "income";

  const dateLabel = date === today() ? "오늘" : date.slice(5).replace("-", "/");
  const cardName = cards.find((c) => c.id === cardId)?.name;
  const whoLabel = participantIds.map((id) => members.find((m) => m.id === id)?.nickname).filter(Boolean).join("·");
  const detailSummary = (isIncome
    ? [dateLabel]
    : [dateLabel, cards.length ? (cardName ?? "카드 없음") : null, whoLabel || "참여자 없음"]
  ).filter(Boolean).join(" · ");

  async function save() {
    if (parsed.amount == null || parsed.amount <= 0) return;
    const ledgerId = getCurrentLedgerId();
    if (!ledgerId) return;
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

  const tab = (active: boolean, color: string) =>
    `flex-1 text-center text-xs py-1.5 rounded-full ${active ? `bg-white font-medium ${color}` : "text-neutral-400"}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />

        <div className="flex gap-1 bg-neutral-100 rounded-full p-1 mb-2.5">
          <button className={tab(!isIncome, "text-red-500")} onClick={() => setKind("expense")}>지출</button>
          <button className={tab(isIncome, "text-[color:var(--accent)]")} onClick={() => setKind("income")}>수입</button>
        </div>

        <input ref={inputRef} value={text} onChange={(e) => { setText(e.target.value); setOverride(null); }}
          placeholder={isIncome ? "급여 300만" : "스벅 5천"}
          className="w-full px-3.5 py-2.5 border border-[color:var(--accent)] rounded-xl text-[15px] outline-none mb-2" />

        <div className="text-center mb-2.5">
          <span className="text-2xl font-medium">{(parsed.amount ?? 0).toLocaleString()}</span>
          <span className="text-sm text-neutral-500">원</span>
        </div>

        {!isIncome && (
          <div className="mb-2.5">
            <ChipSelect options={categories.map((c) => ({ id: c.name, label: c.name }))}
              isActive={(id) => id === category} onPick={setOverride} />
          </div>
        )}

        <button onClick={() => setShowDetail((v) => !v)}
          className="w-full flex items-center justify-center gap-1 text-xs py-1.5 mb-1 min-w-0">
          <span className="text-neutral-400 shrink-0">상세</span>
          {!showDetail && <span className="text-neutral-500 truncate">· {detailSummary}</span>}
          <i className={`ti ti-chevron-${showDetail ? "up" : "down"} text-sm text-neutral-400 shrink-0`} aria-hidden="true" />
        </button>

        {showDetail && (
          <div className="mb-2">
            <div className="flex items-center justify-between px-3.5 py-2 bg-white border border-neutral-200 rounded-xl mb-2 text-sm">
              <span className="text-neutral-500">날짜</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="text-right outline-none" />
            </div>
            {!isIncome && cards.length > 0 && (
              <div className="mb-2">
                <ChipSelect options={cards.map((c) => ({ id: c.id!, label: c.name, icon: "credit-card" }))}
                  isActive={(id) => id === cardId} onPick={setCardId} />
              </div>
            )}
            {!isIncome && (
              <ChipSelect options={members.map((m) => ({ id: m.id!, label: m.id === myMemberId ? "나" : (m.nickname ?? "") }))}
                isActive={(id) => participantIds.includes(id)}
                onPick={(id) => setParticipantIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))} />
            )}
          </div>
        )}

        <button onClick={save} disabled={!parsed.amount}
          className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium mt-1">
          <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
        </button>
      </div>
    </div>
  );
}
```

> 주의: 기존 카드 칩은 선택된 카드를 다시 눌러도 해제되지 않았다(단일 지정). 위 코드는 그 동작을 유지한다(`onPick={setCardId}`). 참여자만 토글이다.

- [ ] **Step 2: 타입체크**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx tsc --noEmit`
Expected: 에러 없음. `supabase`, `updateTransaction`, `listCards`, `listLedgerMembers`, `Card`, `Transaction`, `LedgerMember` 등 미사용 import가 남지 않았는지 확인.

- [ ] **Step 3: 커밋**

```bash
git add src/components/QuickAddSheet.tsx
git commit -m "refactor(v3-p2): QuickAddSheet 자연어 추가 전용으로 단순화 (editTx 제거, 공통 컴포넌트 채택)"
```

---

## Task 7: 전체 검증

**Files:** 없음 (검증만)

- [ ] **Step 1: 전체 테스트**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx vitest run`
Expected: 모든 테스트 PASS (parser, buildTxEditFields, ChipSelect).

- [ ] **Step 2: 타입체크 + 빌드**

Run: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"; npx tsc --noEmit && npm run build`
Expected: 빌드 성공.

- [ ] **Step 3: 수동 확인 (실제 앱)**

dev 서버(`npm run dev`) 후 로그인하여:
- 내용에 숫자가 있는 지출(예: 내용 "아이폰15", 금액 30000)을 추가 → 저장 확인.
- 그 거래를 탭 → 상세 → 수정 → **금액 30,000 / 내용 "아이폰15"가 각각 올바르게** 채워지는지 확인. 금액만 50000으로 바꿔 저장 → 내용 유지되는지 확인.
- 내역 행의 연필 아이콘으로도 동일하게 수정 시트가 열리는지 확인.
- 수입 거래 수정 시 카드·참여자·분류 필드가 숨겨지는지 확인.
- 추가(QuickAddSheet)에서 자연어 입력·카테고리 칩·상세(날짜/카드/참여자)가 정상 동작하는지 확인.

- [ ] **Step 4: 최종 커밋 (필요 시)**

검증 중 수정이 있었으면 커밋. 없으면 스킵.

---

## Self-Review 결과

- **스펙 커버리지:** TxEditSheet 필드/동작(Task 4), settlement 파생·수입 분기(Task 1), ChipSelect·useTxFormMeta 공통화(Task 2·3), 진입점 연결(Task 5), QuickAddSheet 단순화(Task 6) — 스펙 전 항목 대응.
- **플레이스홀더:** 없음. 모든 코드 스텝에 완전한 코드 포함.
- **타입 일관성:** `buildTxEditFields`의 `TxEditState`가 Task 4의 호출 인자와 일치. `ChipOption`(id/label/icon)이 Task 4·6의 `options` 매핑과 일치. `useTxFormMeta` 반환 `{cards, members, myMemberId}`이 Task 4·6 사용처와 일치.
- **비고:** `Card.id`/`LedgerMember.id`가 optional일 수 있어 `!` 단언 사용(기존 QuickAddSheet 패턴과 동일). Task별 타입체크로 조기 검출.
