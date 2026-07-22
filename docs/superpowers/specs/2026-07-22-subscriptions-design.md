# 구독 · 정기결제 관리 (중간안: 구분 표시) 설계

작성일: 2026-07-22

## 배경 / 목표

매월 빠져나가는 구독·정기결제(넷플릭스, iCloud 등)를 한곳에서 관리하고, 홈에서 "이번 달 나갈
고정지출"을 인지하고 싶다. 단, **실제 지출 거래·통계는 건드리지 않는다**(예측 가능한 정기결제로
실제 내역이 지저분해지는 걸 피함).

채택안: **"중간" — 구분해서 함께 표시.** 이미 있는 **"고정 수입(매월)"** 모델과 정확히 같은 구조다.
고정 수입이 실제 거래를 만들지 않고 홈 수입에 투영만 하듯, 구독도 실제 거래를 만들지 않고
홈에 "고정 지출"로 투영해 보여준다.

목표:

- 구독 전용 관리 화면: 목록(이름·금액·결제일) + 월 합계 + 추가/수정/삭제.
- 홈의 "이번 달 쓴 돈" 카드에 `쓴 돈 + 고정 지출(구독) = 합계`를 **구분해서** 표시.
- 설정과 홈에서 구독 화면으로 진입.

비목표(YAGNI):

- 구독을 실제 지출 거래로 기록(B/C안) — 하지 않는다. 따라서 `transactions`에 `subscriptionId`
  컬럼 추가나 확인 시트 로직 없음. (나중에 필요하면 확장 가능.)
- 결제일 푸시 알림 — v1 없음. 목록에 "매월 N일"만 표시.
- 카테고리/카드 지정, 아이콘 선택 — v1 없음(고정 수입과 동일하게 최소 필드).

## 데이터 모델

`IncomeSource`를 그대로 미러링한 `Subscription`:

```typescript
export interface Subscription {
  id?: string;
  ledgerId: string;
  name: string;
  amount: number;
  day: number; // 결제일 1-31
}
```

Supabase 테이블 `subscriptions`는 `incomeSources`와 동일 구조 + 동일 RLS. 기존
`supabase/phase2-add-*.sql` 패턴을 따르는 마이그레이션 파일을 추가한다.
**이 SQL은 사용자가 Supabase에서 직접 실행해야 한다**(에이전트가 DB에 적용 불가).

```sql
-- supabase/phase2-add-subscriptions.sql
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

## 컴포넌트 / 파일

### `src/lib/api.ts` (CRUD 추가, 고정수입 미러링)

```typescript
export async function listSubscriptions(ledgerId: string): Promise<Subscription[]> { ... }
export async function addSubscription(ledgerId: string, name: string, amount: number, day: number) { ... }
export async function updateSubscription(id: string, patch: Partial<Subscription>) { ... }
export async function deleteSubscription(id: string) { ... }
```

### `src/hooks/useLiveData.ts`

```typescript
export function useSubscriptions() {
  const id = useCurrentLedgerId();
  return useTable<Subscription>("subscriptions", id);
}
```

### `src/components/SubscriptionEditSheet.tsx`

`IncomeSourceEditSheet`를 그대로 미러링(이름·금액(`CommaInput`)·결제일). placeholder만 구독용
("예: 넷플릭스", 결제일 기본 1일). 시그니처는 IncomeSourceEditSheet와 동일
(`title, initialName, initialAmount, initialDay, onClose, onSave`).

### `src/screens/Subscriptions.tsx` (신규 화면, `/subscriptions`)

- `Header title="구독 · 정기결제" onBack={() => nav(-1)}`.
- 상단: 월 합계 = `subs.reduce((s, x) => s + x.amount, 0)`. "매월 고정 지출 {합계}원" + 작게 "연 {합계×12}원".
- 목록: 각 행 이름 · "매월 N일" · 금액 · 수정/삭제 (Settings 고정수입 행 마크업 재사용).
- "추가" 버튼 → `SubscriptionEditSheet`.
- 빈 상태 안내.

### `src/screens/Home.tsx` (구분 표시 통합)

- `const subscriptions = useSubscriptions();` `const subsTotal = subscriptions.reduce((s, x) => s + x.amount, 0);`
- "이번 달 쓴 돈" 카드 안, `subsTotal > 0`일 때만 하단에 상단 border 블록 추가:
  - `고정 지출(구독)  +{subsTotal}`
  - `합계  {spent + subsTotal}원`
  - 이 블록(또는 카드)을 탭하면 `nav("/subscriptions")`.
- 실제 지출 합계(`spent`)·통계는 변경하지 않는다. 구독은 별도 표시일 뿐.

### `src/screens/Settings.tsx`

- 기존 "카테고리 · 자동분류 관리" 링크 옆에 "구독 · 정기결제 관리" 링크 행 추가 → `nav("/subscriptions")`.

### `src/App.tsx`

- 라우트 `<Route path="/subscriptions" element={<Subscriptions />} />` + import.

### `src/types.ts`

- `Subscription` 인터페이스 추가.

## 테스트

이 기능은 새로운 순수 로직이 거의 없고(월 합계는 단순 `reduce`), 대부분 기존 "고정 수입"
패턴의 CRUD·UI 미러링이다(고정 수입도 단위 테스트 없음). 따라서:

- **자동:** 타입체크(`tsc --noEmit`) + 빌드(`npm run build`) 통과.
- **수동:** 마이그레이션 적용 후 — 구독 추가/수정/삭제, 월·연 합계 표시, 홈 카드에
  `쓴 돈 + 구독 = 합계` 구분 표시, 홈/설정에서 구독 화면 진입, 스크롤 정상.

(월 합계 계산은 컴포넌트에 인라인. 별도 함수/테스트를 만들 만큼의 로직이 아님.)

## 영향 범위

- Create: `supabase/phase2-add-subscriptions.sql` (사용자가 수동 적용).
- Create: `src/components/SubscriptionEditSheet.tsx`, `src/screens/Subscriptions.tsx`.
- Modify: `src/types.ts`, `src/lib/api.ts`, `src/hooks/useLiveData.ts`,
  `src/screens/Home.tsx`, `src/screens/Settings.tsx`, `src/App.tsx`.

## 오픈 이슈

없음. (실제 지출 기록으로의 확장(B/C)은 별도 향후 작업.)
