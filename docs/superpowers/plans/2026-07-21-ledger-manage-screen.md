# 가계부 관리 화면 (Ledger Manage Screen) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 가계부 정보(이름 + 이모지)와 구성원 관리를 하나의 전용 화면 `/ledger`로 모으고, 설정 화면·전환 시트를 그에 맞게 정리한다.

**Architecture:** `ledgers` 테이블에 `icon` 컬럼을 추가하고 `renameLedger`를 `updateLedger({name?, icon?})`로 일반화한다. 새 `LedgerManage` 스크린(정보/멤버/위험구역 3섹션)을 만들고, 기존 `Settings`의 멤버 블록을 그리로 옮긴다. `LedgerSwitcher`는 전환/생성/참여만 남긴다.

**Tech Stack:** React 18 + TypeScript, Vite, react-router-dom, Tailwind, Supabase JS, Tabler 아이콘 웹폰트.

---

## 참고: 실행 환경

- Node 22 필요 (셸 기본 node는 너무 낮음). `nvm use 22` 또는 nvm 경로의 node 사용.
- 테스트: `npx vitest run`. 타입/빌드: `npx tsc --noEmit` 및 `npx vite build`.
- 이 변경은 UI/데이터 배선 중심이라 자동 테스트는 API 계층(`updateLedger`)에만 얇게 추가하고, 나머지는 타입체크 + 수동 검증으로 확인한다.

## 파일 구조

- 신규 `supabase/phase2-add-ledger-icon.sql` — `ledgers.icon` 컬럼 마이그레이션.
- 수정 `src/types.ts` — `Ledger.icon?: string`.
- 수정 `src/lib/api.ts` — `renameLedger` → `updateLedger`.
- 신규 `src/components/EmojiPickerSheet.tsx` — 프리셋 이모지 그리드 바텀시트.
- 신규 `src/screens/LedgerManage.tsx` — 정보/멤버/위험구역 3섹션.
- 수정 `src/App.tsx` — `/ledger` 라우트.
- 수정 `src/screens/Settings.tsx` — 멤버 블록 제거, "가계부 관리 ›" 행 추가.
- 수정 `src/components/LedgerSwitcher.tsx` — rename/삭제 제거, 이모지 표시.
- 수정 `src/screens/Home.tsx` — 헤더에 이모지 표시.
- 수정 `tests/` — `updateLedger` 관련 얇은 테스트(있으면 API 테스트 파일에, 없으면 신규).

---

### Task 1: `ledgers.icon` 마이그레이션 SQL

**Files:**
- Create: `supabase/phase2-add-ledger-icon.sql`

- [ ] **Step 1: 마이그레이션 파일 작성**

```sql
-- 가계부에 이모지 아이콘 컬럼 추가 (구분용, nullable)
-- 기존 행은 icon = null 이며 UI에서 기본 이모지(📒)로 폴백한다.
-- RLS: ledgers 의 기존 update 정책이 owner 의 행 수정을 이미 허용하므로 추가 정책 불필요.
alter table ledgers add column if not exists icon text;
```

- [ ] **Step 2: 커밋**

```bash
git add supabase/phase2-add-ledger-icon.sql
git commit -m "feat(v3-p2): add ledgers.icon column migration"
```

> 참고: 이 SQL은 사람이 Supabase SQL 에디터에서 실행해야 실제 반영된다. 코드 배포 전 실행 순서는 플랜 마지막의 "적용 순서" 참조.

---

### Task 2: `Ledger` 타입에 `icon` 추가

**Files:**
- Modify: `src/types.ts:37-42`

- [ ] **Step 1: 타입 수정**

`src/types.ts`의 `Ledger` 인터페이스를 다음으로 교체:

```ts
export interface Ledger {
  id?: string;
  name: string;
  icon?: string;      // 이모지, null이면 UI에서 기본값(📒) 폴백
  ownerId?: string;
  createdAt?: string;
}
```

- [ ] **Step 2: 타입체크**

Run: `npx tsc --noEmit`
Expected: 통과 (아직 icon 사용처 없음).

- [ ] **Step 3: 커밋**

```bash
git add src/types.ts
git commit -m "feat(v3-p2): add icon to Ledger type"
```

---

### Task 3: `renameLedger` → `updateLedger` 일반화

**Files:**
- Modify: `src/lib/api.ts:43-44`
- Test: `tests/api-ledger.test.ts` (신규)

- [ ] **Step 1: 실패하는 테스트 작성**

`tests/api-ledger.test.ts` 생성. `updateLedger`가 `supabase.from("ledgers").update(patch).eq("id", id)`를 호출하는지 검증한다. Supabase 클라이언트를 모킹한다.

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

const update = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
const from = vi.fn().mockReturnValue({ update });

vi.mock("../src/lib/supabase", () => ({
  supabase: { from: (...a: unknown[]) => from(...a) },
}));

import { updateLedger } from "../src/lib/api";

describe("updateLedger", () => {
  beforeEach(() => { from.mockClear(); update.mockClear(); });

  it("updates only the provided fields on the ledgers table", async () => {
    await updateLedger("led-1", { name: "새이름", icon: "🏠" });
    expect(from).toHaveBeenCalledWith("ledgers");
    expect(update).toHaveBeenCalledWith({ name: "새이름", icon: "🏠" });
  });

  it("supports partial patch (name only)", async () => {
    await updateLedger("led-1", { name: "이름만" });
    expect(update).toHaveBeenCalledWith({ name: "이름만" });
  });
});
```

- [ ] **Step 2: 테스트 실행 → 실패 확인**

Run: `npx vitest run tests/api-ledger.test.ts`
Expected: FAIL — `updateLedger`가 존재하지 않아 import 에러.

- [ ] **Step 3: 최소 구현**

`src/lib/api.ts`의 `renameLedger`를 다음으로 교체 (`deleteLedger`는 유지):

```ts
export async function updateLedger(id: string, patch: { name?: string; icon?: string }) {
  await supabase.from("ledgers").update(patch).eq("id", id); touch();
}
```

- [ ] **Step 4: 테스트 실행 → 통과 확인**

Run: `npx vitest run tests/api-ledger.test.ts`
Expected: PASS (2 tests).

> 이 시점에 `LedgerSwitcher.tsx`의 `renameLedger` import가 깨진다. Task 6에서 정리하므로, 지금 타입체크는 아직 실패할 수 있다. 커밋은 진행하되 Task 6까지 `tsc` 완전 통과는 보류.

- [ ] **Step 5: 커밋**

```bash
git add src/lib/api.ts tests/api-ledger.test.ts
git commit -m "feat(v3-p2): generalize renameLedger to updateLedger(name?, icon?)"
```

---

### Task 4: `EmojiPickerSheet` 컴포넌트

**Files:**
- Create: `src/components/EmojiPickerSheet.tsx`

- [ ] **Step 1: 컴포넌트 작성**

기존 바텀시트 패턴(`IncomeSourceEditSheet`)을 따른다: `fixed inset-0 z-50 bg-black/40 flex items-end`, 안쪽 흰 카드 `rounded-t-2xl`, 상단 그랩바.

```tsx
// 가계부 이모지 선택 바텀시트. 프리셋 그리드에서 하나 고르면 onPick 호출 후 닫힘.
const PRESET = ["📒", "🏠", "👛", "💳", "✈️", "🍚", "🛒", "🎁", "📚", "🚗", "🏦", "💰", "🎮", "🏥", "🐶", "❤️"];

export default function EmojiPickerSheet({
  current,
  onPick,
  onClose,
}: {
  current?: string;
  onPick: (emoji: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <p className="text-[15px] font-medium mb-3">이모지 선택</p>
        <div className="grid grid-cols-8 gap-2">
          {PRESET.map((e) => (
            <button
              key={e}
              onClick={() => { onPick(e); onClose(); }}
              className={`aspect-square rounded-xl text-2xl flex items-center justify-center border ${
                e === current ? "border-[color:var(--accent)] bg-[color:var(--bg-accent)]" : "border-neutral-200"
              }`}
            >
              {e}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: 타입체크**

Run: `npx tsc --noEmit`
Expected: 이 파일 관련 에러 없음 (Task 3의 LedgerSwitcher 에러는 아직 남아있을 수 있음).

- [ ] **Step 3: 커밋**

```bash
git add src/components/EmojiPickerSheet.tsx
git commit -m "feat(v3-p2): add EmojiPickerSheet preset grid"
```

---

### Task 5: `LedgerManage` 스크린

**Files:**
- Create: `src/screens/LedgerManage.tsx`
- Modify: `src/App.tsx:1-39`

기존 `Settings.tsx:89-157`의 멤버/참여요청/위험구역 로직을 이식한다. 데이터 훅과 API 함수는 동일하다.

- [ ] **Step 1: 스크린 작성**

```tsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  updateLedger, updateMyNickname, approveJoin, rejectJoin,
  deleteLedger, leaveLedger, removeMember, transferOwnership,
} from "../lib/api";
import {
  useMembers, useMyMembership, useCurrentLedger, useCurrentLedgerId, usePendingRequests,
} from "../hooks/useLiveData";
import Header from "../components/Header";
import InviteSheet from "../components/InviteSheet";
import EmojiPickerSheet from "../components/EmojiPickerSheet";

export default function LedgerManage() {
  const nav = useNavigate();
  const ledger = useCurrentLedger();
  const members = useMembers();
  const mine = useMyMembership();
  const cur = useCurrentLedgerId();
  const pending = usePendingRequests();
  const [invite, setInvite] = useState(false);
  const [emoji, setEmoji] = useState(false);

  return (
    <>
      <Header title="가계부 관리" onBack={() => nav("/settings")} />
      <div className="p-4">
        {/* 섹션 1 — 가계부 정보 */}
        <div className="bg-white border border-neutral-200 rounded-xl p-4 mb-3">
          <p className="text-[11px] text-neutral-500 mb-2">가계부 정보</p>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setEmoji(true)}
              className="w-12 h-12 rounded-xl border border-neutral-200 text-2xl flex items-center justify-center shrink-0"
              aria-label="이모지 변경"
            >
              {ledger?.icon ?? "📒"}
            </button>
            <input
              key={ledger?.id}
              defaultValue={ledger?.name ?? ""}
              placeholder="가계부 이름"
              className="flex-1 text-sm outline-none border-b border-transparent focus:border-neutral-300"
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (cur && v && v !== ledger?.name) updateLedger(cur, { name: v });
              }}
            />
          </div>
        </div>

        {/* 섹션 2 — 멤버 */}
        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden mb-3">
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-neutral-200">
            <span className="text-[11px] text-neutral-500">멤버 (이 가계부)</span>
            {cur && (
              <button className="text-xs text-[color:var(--accent)] flex items-center gap-1" onClick={() => setInvite(true)}>
                <i className="ti ti-user-plus text-sm" aria-hidden="true" /> 초대
              </button>
            )}
          </div>
          {members.map((m) => (
            <div key={m.id} className="flex items-center gap-2 px-3 py-2 text-sm border-b border-neutral-100 last:border-0">
              {m.id === mine?.id ? (
                <input defaultValue={m.nickname} key={m.id}
                  className="flex-1 outline-none border-b border-transparent focus:border-neutral-300"
                  onBlur={(e) => e.target.value.trim() && updateMyNickname(m.id!, e.target.value.trim())} />
              ) : (
                <span className="flex-1">{m.nickname}</span>
              )}
              {m.role === "owner" && <span className="text-[10px] text-[color:var(--accent)] bg-[color:var(--bg-accent)] rounded-full px-2 py-0.5">소유자</span>}
              {m.id === mine?.id && <span className="text-[10px] text-neutral-400">나</span>}
              {mine?.role === "owner" && m.id !== mine.id && cur && (
                <>
                  <button aria-label="소유권 이양"
                    onClick={() => { if (confirm(`${m.nickname}에게 소유권을 넘길까요?`)) transferOwnership(cur, m.userId); }}>
                    <i className="ti ti-crown text-neutral-400 text-base" aria-hidden="true" />
                  </button>
                  <button aria-label="내보내기"
                    onClick={() => { if (confirm(`${m.nickname}을(를) 내보낼까요?`)) removeMember(m.id!); }}>
                    <i className="ti ti-user-minus text-neutral-300 text-base" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          ))}
          {pending.length > 0 && (
            <div className="border-t border-neutral-100">
              <p className="px-3 py-2 text-[11px] text-neutral-500">참여 요청 {pending.length}</p>
              {pending.map((r) => (
                <div key={r.id} className="px-3 py-2 border-b border-neutral-100 last:border-0">
                  <p className="text-sm">{r.nickname} <span className="text-[11px] text-neutral-400">· {r.name ?? ""}</span></p>
                  <p className="text-[11px] text-neutral-400 mb-1.5">{r.email}</p>
                  <div className="flex gap-2">
                    <button onClick={() => approveJoin(r.id!)} className="text-xs text-[color:var(--accent)] border border-[color:var(--accent)] rounded-full px-3 py-1">수락</button>
                    <button onClick={() => rejectJoin(r.id!)} className="text-xs text-neutral-500 border border-neutral-200 rounded-full px-3 py-1">거절</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {/* 섹션 3 — 위험 구역 */}
          {mine && cur && (
            <div className="border-t border-neutral-100 px-3 py-2.5">
              {mine.role === "owner" ? (
                members.length === 1 ? (
                  <button className="text-xs text-red-500"
                    onClick={async () => { if (confirm("이 가계부와 그 내역을 모두 삭제할까요?")) { await deleteLedger(cur); window.location.reload(); } }}>
                    가계부 삭제
                  </button>
                ) : (
                  <p className="text-xs text-neutral-400">나가려면 먼저 다른 멤버에게 소유권을 넘기세요.</p>
                )
              ) : (
                <button className="text-xs text-red-500"
                  onClick={async () => { if (confirm("이 가계부에서 나갈까요?")) { await leaveLedger(mine.id!); window.location.reload(); } }}>
                  가계부 나가기
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {invite && cur && <InviteSheet ledgerId={cur} onClose={() => setInvite(false)} />}
      {emoji && (
        <EmojiPickerSheet
          current={ledger?.icon}
          onPick={(e) => { if (cur) updateLedger(cur, { icon: e }); }}
          onClose={() => setEmoji(false)}
        />
      )}
    </>
  );
}
```

- [ ] **Step 2: `/ledger` 라우트 등록**

`src/App.tsx` import 블록에 추가:

```tsx
import LedgerManage from "./screens/LedgerManage";
```

`<Routes>` 안 `<Route path="/settings" ... />` 아래에 추가:

```tsx
        <Route path="/ledger" element={<LedgerManage />} />
```

- [ ] **Step 3: 타입체크**

Run: `npx tsc --noEmit`
Expected: `LedgerManage`/`App` 관련 에러 없음. (LedgerSwitcher 에러는 Task 6에서 해소)

- [ ] **Step 4: 커밋**

```bash
git add src/screens/LedgerManage.tsx src/App.tsx
git commit -m "feat(v3-p2): add LedgerManage screen (info + members + danger) at /ledger"
```

---

### Task 6: `LedgerSwitcher` 정리 (rename/삭제 제거 + 이모지)

**Files:**
- Modify: `src/components/LedgerSwitcher.tsx`

- [ ] **Step 1: import에서 renameLedger/deleteLedger 제거**

`src/components/LedgerSwitcher.tsx:3`을 다음으로 교체:

```tsx
import { setCurrentLedger, createLedger } from "../lib/api";
```

- [ ] **Step 2: 가계부 목록 행 교체 (이름 수정·삭제 버튼 제거, 이모지 추가)**

`ledgers.map(...)` 블록(`src/components/LedgerSwitcher.tsx:20-36`)을 다음으로 교체:

```tsx
        {ledgers.map((l) => (
          <div key={l.id} className="flex items-center gap-2 py-2">
            <button className={`flex-1 text-left text-sm ${l.id === currentId ? "text-[color:var(--accent)] font-medium" : ""}`}
              onClick={() => { switchTo(l.id!); onClose(); }}>
              {l.id === currentId && <i className="ti ti-check mr-1" aria-hidden="true" />}
              {l.icon ?? "📒"} {l.name}
            </button>
          </div>
        ))}
```

- [ ] **Step 3: 타입체크**

Run: `npx tsc --noEmit`
Expected: PASS — 이제 `renameLedger` 잔여 참조가 사라져 전체 통과.

- [ ] **Step 4: 커밋**

```bash
git add src/components/LedgerSwitcher.tsx
git commit -m "feat(v3-p2): switcher = switch/create/join only, show ledger emoji"
```

---

### Task 7: `Settings` 정리 (멤버 블록 제거 + 관리 링크 추가)

**Files:**
- Modify: `src/screens/Settings.tsx`

- [ ] **Step 1: 멤버 블록 제거**

`src/screens/Settings.tsx:89-157`의 멤버 카드 전체(`<div className="bg-white ... mb-3">` ~ 닫는 `</div>`, 멤버·참여요청·나가기/삭제 포함)를 삭제한다.

- [ ] **Step 2: "가계부 관리 ›" 링크 행 추가**

카테고리 링크 버튼(`src/screens/Settings.tsx:83-87`) 바로 아래에 추가:

```tsx
        <button onClick={() => nav("/ledger")}
          className="w-full flex items-center justify-between bg-white border border-neutral-200 rounded-xl px-4 py-3.5 text-sm mb-3">
          <span>가계부 관리 (정보 · 구성원)</span>
          <i className="ti ti-chevron-right text-neutral-400" aria-hidden="true" />
        </button>
```

- [ ] **Step 3: 미사용 import/훅/상태 정리**

멤버 블록 제거로 `Settings.tsx`에서 더 이상 쓰지 않는 것들을 제거한다. 정리 후 남는 import은 아래와 같아야 한다:

```tsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getCurrentLedgerId,
  addIncomeSource, updateIncomeSource, deleteIncomeSource,
  updateMyName,
} from "../lib/api";
import { useIncomeSources, useMyProfile } from "../hooks/useLiveData";
import { useAuth } from "../lib/auth";
import Header from "../components/Header";
import IncomeSourceEditSheet from "../components/IncomeSourceEditSheet";
```

컴포넌트 본문에서 제거할 것: `useMembers`, `useMyMembership`, `useCurrentLedgerId`, `usePendingRequests` 호출과 그 변수(`members`, `mine`, `cur`, `pending`), `invite` 상태와 `InviteSheet` 렌더. `me`, `incomeSources`, `editingSrc`, `saveSource`, `signOut`는 유지.

> 주의: `getCurrentLedgerId`는 `saveSource` 안에서 여전히 사용하므로 남긴다. `nav`는 카테고리/가계부 관리 링크에서 사용하므로 남긴다.

- [ ] **Step 4: 타입체크 (미사용 변수 없어야 함)**

Run: `npx tsc --noEmit`
Expected: PASS — 미사용 import/변수 에러 없음.

- [ ] **Step 5: 커밋**

```bash
git add src/screens/Settings.tsx
git commit -m "feat(v3-p2): move members out of Settings, add 가계부 관리 link"
```

---

### Task 8: `Home` 헤더에 이모지 표시

**Files:**
- Modify: `src/screens/Home.tsx:36-38`

- [ ] **Step 1: 헤더 타이틀에 이모지 추가**

`Home.tsx`의 헤더 `left` 버튼 내용을 다음으로 교체:

```tsx
          <button className="flex items-center gap-1 text-[15px] font-medium" onClick={() => setSwitcherOpen(true)}>
            {ledger?.icon ?? "📒"} {ledger?.name ?? "가계부"} · {m}월 <i className="ti ti-chevron-down text-base text-neutral-400" aria-hidden="true" />
          </button>
```

- [ ] **Step 2: 타입체크**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: 커밋**

```bash
git add src/screens/Home.tsx
git commit -m "feat(v3-p2): show ledger emoji in Home header"
```

---

### Task 9: 전체 검증

- [ ] **Step 1: 테스트 + 타입 + 빌드**

Run: `npx vitest run && npx tsc --noEmit && npx vite build`
Expected: 테스트 전부 PASS, 타입 에러 없음, 빌드 성공.

- [ ] **Step 2: 수동 검증 (dev 서버)**

Run: `npx vite`
확인 항목:
1. Supabase에 `phase2-add-ledger-icon.sql` 실행 후, 기존 가계부가 홈 헤더/전환 시트에서 기본 이모지 📒로 보인다.
2. 설정 → "가계부 관리 (정보 · 구성원)" 진입 → 이름 옆 이모지 버튼 탭 → 프리셋에서 선택 → 홈 헤더·전환 시트에 반영.
3. 이름 inline 수정 → blur 후 반영.
4. 멤버 초대(`InviteSheet`)·참여요청 수락/거절·내보내기·소유권 이양이 관리 화면에서 동작.
5. owner 단독이면 "가계부 삭제", owner+멤버면 안내문, member면 "가계부 나가기".
6. 설정 화면에 멤버 섹션이 없다. 전환 시트에 rename/삭제 버튼이 없고 전환/생성/참여만 있다.

- [ ] **Step 3: 최종 커밋 (필요 시)**

수동 검증 중 수정이 있었다면 커밋한다.

```bash
git add -A
git commit -m "fix(v3-p2): ledger manage screen manual-verify fixes"
```

---

## 적용 순서 (배포)

1. `supabase/phase2-add-ledger-icon.sql`을 Supabase SQL 에디터에서 실행 (컬럼 추가).
2. 프런트 배포.

> `icon` 컬럼이 없어도 `updateLedger({icon})` 호출 전까지는 앱이 동작하지만, 컬럼 추가 전 이모지 저장 시 에러가 나므로 반드시 SQL을 먼저 실행한다.
