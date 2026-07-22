# 가계부 목록 개인화 (기본 지정 + 순서 변경) 설계

작성일: 2026-07-22

## 배경 / 목표

가계부(Ledger)는 멤버 공유 엔티티다. 하지만 "어느 걸 기본으로 열지"와 "목록 순서"는 **개인 취향**이라
가계부 행(공유)에 저장하면 멤버끼리 값이 공유돼 이상해진다. 따라서 둘 다 **기기별(localStorage)**로 저장한다.

- **기본 가계부**: 앱 실행 시 자동으로 열리는 가계부(마지막 사용과 무관). 스위처에 "기본" 배지 + 별(★)로 지정/해제.
- **순서 변경**: 스위처에서 **드래그**로 가계부 순서 재배치(기기별 저장).

## 데이터 (localStorage, device-local)

- `sb.defaultLedgerId` — 기본 가계부 id (없을 수 있음).
- `sb.ledgerOrder` — id 배열(JSON). 저장된 순서.

## 순수 로직 (TDD) — `src/lib/ledgerPrefs.ts`

```typescript
import { Ledger } from "../types";

// 실행 시 열 가계부 선택: 기본이 유효하면 기본, 아니면 현재(마지막), 아니면 첫 번째, 없으면 null.
export function pickLedgerId(ledgers: Ledger[], currentId: string | null, defaultId: string | null): string | null {
  if (ledgers.length === 0) return null;
  const has = (id: string | null) => !!id && ledgers.some((l) => l.id === id);
  if (has(defaultId)) return defaultId!;
  if (has(currentId)) return currentId!;
  return ledgers[0].id!;
}

// 저장된 순서(orderIds)대로 정렬. orderIds에 없는 항목(새 가계부 등)은 원래 순서로 뒤에 붙인다.
export function orderLedgers(ledgers: Ledger[], orderIds: string[]): Ledger[] {
  const rank = new Map(orderIds.map((id, i) => [id, i]));
  const known = ledgers.filter((l) => rank.has(l.id!)).sort((a, b) => rank.get(a.id!)! - rank.get(b.id!)!);
  const rest = ledgers.filter((l) => !rank.has(l.id!));
  return [...known, ...rest];
}
```

**테스트:**
- `pickLedgerId`: 기본 유효→기본 / 기본 무효·현재 유효→현재 / 둘 다 무효→첫 번째 / 빈 목록→null.
- `orderLedgers`: 저장 순서대로 정렬 / 미등록 항목 뒤에 원순서 유지 / 빈 orderIds→원본 순서.

## API 헬퍼 (`src/lib/api.ts`, device-local)

```typescript
const DEF_KEY = "sb.defaultLedgerId";
const ORDER_KEY = "sb.ledgerOrder";
export function getDefaultLedgerId(): string | null { return localStorage.getItem(DEF_KEY); }
export function setDefaultLedgerId(id: string) { localStorage.setItem(DEF_KEY, id); }
export function clearDefaultLedgerId() { localStorage.removeItem(DEF_KEY); }
export function getLedgerOrder(): string[] { try { return JSON.parse(localStorage.getItem(ORDER_KEY) ?? "[]"); } catch { return []; } }
export function setLedgerOrder(ids: string[]) { localStorage.setItem(ORDER_KEY, JSON.stringify(ids)); }
```

## `ensureLedger` (부팅 1회) — pickLedgerId 사용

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

## `useLedgers` — 저장 순서 적용 (네트워크 재요청 없이 순서만 갱신)

- 원본 rows(캐시 + datachange refetch)는 그대로 두고, `orderLedgers(raw, order)`로 정렬해 반환.
- `order`는 state로 두고 커스텀 이벤트 `ledgerorder`에 재읽기 → 드래그 후 네트워크 없이 즉시 반영.

```typescript
export function useLedgers(): Ledger[] {
  const [raw, setRaw] = useState<Ledger[]>(() => ledgersCache ?? []);
  const [order, setOrder] = useState<string[]>(() => getLedgerOrder());
  useEffect(() => {
    let alive = true;
    const fetchRows = async () => { /* 기존 캐시 로직 그대로 */ };
    if (ledgersCache) setRaw(ledgersCache); else fetchRows();
    const onOrder = () => setOrder(getLedgerOrder());
    window.addEventListener("datachange", fetchRows);
    window.addEventListener("ledgerorder", onOrder);
    return () => { alive = false; window.removeEventListener("datachange", fetchRows); window.removeEventListener("ledgerorder", onOrder); };
  }, []);
  return useMemo(() => orderLedgers(raw, order), [raw, order]);
}
```

## 스위처 UI (`src/components/LedgerSwitcher.tsx`) + @dnd-kit

- 의존성 추가: `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`.
- `DndContext`(PointerSensor, activationConstraint distance 6px로 탭과 구분) + `SortableContext`(verticalListSortingStrategy).
- 각 행은 `useSortable({ id })`. **드래그는 전용 핸들(⋮⋮ `ti-grip-vertical`)에서만** 시작(listeners를 핸들에만) → 행 탭(가계부 전환)과 충돌 없음.
- 드래그 종료(`onDragEnd`): `arrayMove`로 새 id 순서 계산 → `setLedgerOrder(ids)` + `window.dispatchEvent(new Event("ledgerorder"))`.
- **기본 배지/별**: 각 행에 별 버튼. `defaultId === l.id`면 악센트색 별 + 메타줄에 "기본" 배지. 탭하면 지정
  (`setDefaultLedgerId(id)`), 현재 기본을 다시 탭하면 해제(`clearDefaultLedgerId()`). 스위처 로컬 state로 즉시 반영.

## 테스트

- 순수 로직 `pickLedgerId`/`orderLedgers` 단위 테스트(TDD).
- 그 외(api 헬퍼·훅·스위처 DnD)는 타입체크 + 빌드 + 수동 확인(드래그 재배치, 기본 지정/해제, 재실행 시 기본으로 열림).

## 영향 범위

- Create: `src/lib/ledgerPrefs.ts` (+ 테스트).
- Modify: `src/lib/api.ts`(헬퍼 + ensureLedger), `src/hooks/useLiveData.ts`(useLedgers 정렬), `src/components/LedgerSwitcher.tsx`(DnD + 별/배지), `package.json`(@dnd-kit).

## 오픈 이슈

없음.
