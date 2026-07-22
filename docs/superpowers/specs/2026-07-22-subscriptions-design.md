# 고정 지출(정기) 관리 설계 — 주기 확장판

작성일: 2026-07-22 (2026-07-22 개정: 주기 확장, "구독"→"고정 지출" 명칭, 할부 분리)

## 배경 / 목표

매월·매년·N개월마다 반복되는 정기 지출(구독·월세·용돈 등)을 한곳에서 관리하고, 홈에서
"이번 달 나갈 고정 지출"과 그 포함 합계를 인지한다. **실제 지출 거래·통계는 건드리지 않는다**
(예측되는 반복 비용의 투영; "고정 수입"과 동일한 방식).

채택안: **"중간" — 구분해서 함께 표시.** "쓴 돈"은 실제 거래만 유지하고, 그 아래 "고정 지출 포함
합계"를 별도 줄로 보여준다. 고정 지출은 별도 탭 카드로 진입한다.

### 명칭

사용자에게는 **"고정 지출"**로 표기(넷플릭스뿐 아니라 월세·용돈 등 매월 나가는 돈 포함).
내부 코드/테이블명은 `subscriptions`/`Subscription`을 그대로 유지(리네이밍 churn 회피).

### 비목표(YAGNI) / 다음 단계

- **할부**는 이번 범위에서 제외. 할부는 "예측 비용"이 아니라 **실제 구매(진짜 지출)**라 성격이
  다르다 — 매월 납입이 실제 "쓴 돈"에 반영되어야 자연스럽다. 정기(투영)와 로직이 달라 **별도로
  설계**한다.
- 실제 지출 거래로의 자동 기록(확인 시트) 없음. 결제일 푸시 알림 없음.

## 데이터 모델 (정기 전용)

```typescript
export interface Subscription {
  id?: string;
  ledgerId: string;
  name: string;
  amount: number;          // 1회 청구액
  intervalMonths: number;  // 1=매월, 3=분기, 12=매년, N=직접
  startDate: string;       // yyyy-mm-dd, 기준 결제일(일 + 주기 위상)
}
```

이전 단순 모델의 `day`는 `startDate`로 대체(일 + 어느 달에 걸리는지를 함께 표현). 할부용
`totalCount`는 넣지 않는다.

Supabase 마이그레이션은 **아직 적용 전**이므로 테이블 정의를 지금 확장한다(백필 불필요).
사용자가 Supabase SQL Editor에서 직접 실행해야 한다.

```sql
-- supabase/phase2-add-subscriptions.sql (재작성)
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

## 핵심 로직 (순수 함수, TDD 대상) — `src/lib/subscriptions.ts`

```typescript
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

// 주기 라벨: "매월" | "매년" | "3개월마다"
export function intervalLabel(sub: Subscription): string {
  if (sub.intervalMonths === 1) return "매월";
  if (sub.intervalMonths === 12) return "매년";
  return `${sub.intervalMonths}개월마다`;
}
```

**테스트 케이스(핵심):**
- 매월(interval 1): 시작 이후 모든 달 true, 시작 이전 false.
- 매년(interval 12): 시작과 같은 달만 true(다음 해 같은 달 포함), 다른 달 false.
- 분기(interval 3): 시작 기준 3개월 간격만 true, **연 경계 넘어도 정확**(예: 11월 시작 → 다음 해 2월 true).
- `fixedTotalForMonth`: 해당 월 청구분만 합산.
- `intervalLabel`: 1/12/기타 라벨.

## 컴포넌트 / 파일

### API (`src/lib/api.ts`) — 시그니처 변경

```typescript
export async function addSubscription(ledgerId: string, name: string, amount: number, intervalMonths: number, startDate: string) { ... }
// update는 Partial<Subscription> 그대로. list/delete 동일.
```

### 훅 `useSubscriptions()` — 변경 없음(`useTable<Subscription>("subscriptions", …)`).

### `SubscriptionEditSheet` — 주기 지원으로 개편

- 필드: 유형은 정기 고정(할부 없음). **이름 · 금액 · 주기(매월/매년/직접 N) · 기준 결제일**.
- 주기 세그먼트 `[매월] [매년] [직접]`:
  - 매월 → "매월 N일" (일 입력). `startDate` = 현재 연·월 + 일, `intervalMonths=1`.
  - 매년 → "매년 M월 N일". `startDate` = 현재 연 + 월 + 일, `intervalMonths=12`.
  - 직접 → "N개월마다" + 기준 결제일 date. `intervalMonths=N`, `startDate`=선택 date.
- 저장 시 `intervalMonths`, `startDate`를 계산해 전달.

### `Subscriptions` 화면 (`/subscriptions`, 제목 "고정 지출")

- 헤더 합계: **이번 달 고정 지출** = `fixedTotalForMonth(subs, y, m)`.
- 목록: 각 행 이름 · `intervalLabel` · (이번 달 청구 아니면 옅게 + "이번 달 아님") · 금액 · 수정/삭제.
- "추가" → `SubscriptionEditSheet`.

### 홈 (`src/screens/Home.tsx`) — 이번 달 청구분 기준

- `subsThisMonth = fixedTotalForMonth(subscriptions, y, m)`.
- "쓴 돈" 카드: `subsThisMonth > 0`일 때 하단 옅은 줄 "고정 지출 포함 {spent + subsThisMonth}원".
- 별도 탭 카드로 고정 지출 화면 진입(있을 때 이번 달 청구 합계·건수, 없을 때 "고정 지출 추가").

### 설정 링크, App 라우트, types — 기존과 동일(명칭만 "고정 지출").

## 테스트

- **자동(TDD):** `src/lib/subscriptions.ts`의 `chargedInMonth`/`fixedTotalForMonth`/`intervalLabel`
  단위 테스트(연 경계 분기 포함). + 타입체크 + 빌드.
- **수동(마이그레이션 적용 후):** 매월/매년/N개월 항목 추가 → 이번 달 청구 여부·합계 표시,
  홈 합계 줄, 화면 진입.

## 영향 범위

- Create: `src/lib/subscriptions.ts` (+ 테스트).
- Modify: `supabase/phase2-add-subscriptions.sql`(재작성), `src/types.ts`(Subscription 필드),
  `src/lib/api.ts`(addSubscription 시그니처), `src/components/SubscriptionEditSheet.tsx`,
  `src/screens/Subscriptions.tsx`, `src/screens/Home.tsx`.

## 오픈 이슈

- 할부(실제 지출로 매월 반영)는 별도 스펙에서 설계.
