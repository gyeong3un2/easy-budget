# 월 예산 & 임계치 경고 (Monthly Budget & Threshold Alerts)

## 배경 / 문제
현재 앱은 "지출 대비 수입" 비율(`incomeRatio(spent, income)`)만 사용한다. Home은 `수입 = 고정수입원 + 수입거래`, `지출 = monthlyTotal`로 잡아 보여준다. 하지만 **예산(내가 정한 상한/목표)** 개념이 데이터 모델에 전혀 없다.

수입과 예산은 용도가 다르다:
- **수입** = 실제 들어온 돈 (사실)
- **예산** = 내가 정한 상한 (의지)

수입이 불규칙하거나 앱에 입력하지 않는 사용자에게는 "수입 대비 비율"이 무의미하다. 캘린더·월별 분석에서 사람들은 대개 예산/생활비 기준으로 관리하고 싶어 한다.

## 목표
- 가계부별 **월 예산**을 정하고, 지출이 임계치를 넘으면 경고한다.
- 경고는 2단계: **주의**(사용자 설정 %) + **초과**(100% 고정).
- 전체가 **On/off** 기능 — 예산을 안 쓰는 사용자는 지금과 동일한 경험.
- "얼마 남았나 / 이 속도면 어떻게 되나"를 즉시 판단할 수 있게 한다.

## 비목표 (이번 범위 아님)
- **카테고리별 예산** (식비 30만·교통 10만…) — 다음 차수.
- **진짜 푸시 알림**(서비스워커/백그라운드) — 이번엔 앱 내 배너/게이지만.
- 기존 수입 요약 로직 변경.

---

## 핵심 결정 사항 (확정)

1. **예산 단위**: 가계부(ledger)별 **전체 월 예산 1개**. 카테고리별은 다음 차수.
2. **사용액(진행률 분자)**: 실제 지출 거래만 = `monthlyTotal`. 예정 구독·할부는 거래로 실체화될 때 자동 포함(별도 투영 안 더함).
3. **임계치**: 주의 %(사용자 설정, 기본 80) + 초과 100%(고정). 경험은 2단계, 설정은 하나.
4. **금액 변경 방식**: **effective-dated**. 값을 바꿀 때만 `{ amount, effectiveFrom: "YYYY-MM" }` 레코드를 추가/갱신. 각 달은 "그 달 이하 중 가장 최근" 예산을 적용 → 과거 달 소급 안 됨.
   - 예: `2026-03 → 30만`, `2026-04 → 50만` ⇒ 3월 화면은 30만 대비, 4월~는 50만 대비.
5. **On/off**: 기본 **Off**. Off면 홈·분석·배너 모두 지금과 동일(변화 0). 토글을 **켜려면 금액 입력이 필수** → "On인데 금액 없음" 상태는 존재하지 않음.
6. **편집 권한**: owner만 금액·설정 편집. 멤버는 조회.
7. **표시 위치**: 홈(게이지 통합) + 월별 분석(예산 줄 + 결과 배지) + 주의/초과 시 홈·캘린더 배너.
8. **UX 강화**: 남은 예산 중심 + **속도 마커**(시간 경과 대비 적정선) + **하루 허용액**.

---

## 데이터 모델 (Supabase, per-ledger)

기존 `rules` / `incomeKeywords` 패턴을 그대로 미러. 두 테이블로 분리한다.

### `budgets` — 금액 이력 (effective-dated)
| 컬럼 | 타입 | 비고 |
|------|------|------|
| id | uuid PK | 기본값 `gen_random_uuid()` |
| ledgerId | uuid FK → ledgers(id) on delete cascade | |
| amount | integer not null | 원 |
| effectiveFrom | text not null | `"YYYY-MM"` |
| — | | **unique(ledgerId, effectiveFrom)** — 같은 달 시작 예산은 1개 |

### `budgetConfig` — 가계부당 1행 설정
| 컬럼 | 타입 | 비고 |
|------|------|------|
| ledgerId | uuid PK/FK → ledgers(id) on delete cascade | |
| enabled | boolean not null default false | |
| warnPct | integer not null default 80 | 1~99 |

RLS는 `rules` 테이블 정책을 복제(같은 ledger 멤버 접근). 쓰기(insert/update/delete)는 owner만 — 기존 owner-only 정책 패턴을 따른다.

마이그레이션 SQL은 `supabase/phase3-*.sql` 스타일로 새 파일 `supabase/phase3-add-budgets.sql` 작성 + `supabase/schema.sql`에도 반영.

### 타입 (`src/types.ts`)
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

### 시드 (`createLedger`)
`budgetConfig`는 **시드하지 않는다**(행 없음 = enabled:false + warnPct:80 기본으로 취급). 최초 토글 On + 금액 입력 시 `budgetConfig` upsert + `budgets` insert가 함께 일어난다.

---

## API (`src/lib/api.ts`)
```ts
// budgets
export async function getBudgets(ledgerId: string): Promise<Budget[]>;               // select where ledgerId, order effectiveFrom
export async function upsertBudget(ledgerId: string, amount: number, effectiveFrom: string): Promise<void>;
                                                                                     // on conflict(ledgerId, effectiveFrom) update amount + touch()
// budgetConfig
export async function getBudgetConfig(ledgerId: string): Promise<BudgetConfig>;      // 행 없으면 {enabled:false, warnPct:80} 반환
export async function upsertBudgetConfig(ledgerId: string, cfg: { enabled: boolean; warnPct: number }): Promise<void>;
```

`touch()`는 기존 rules API와 동일하게 ledger updatedAt 갱신(라이브 동기화용).

---

## 계산 로직 (`src/lib/budget.ts` 신규)
`categorizer.ts`/`incomeDetect.ts`처럼 순수 함수 + 단위 테스트 용이하게 별도 파일.

```ts
// 그 달에 적용되는 예산: effectiveFrom <= "YYYY-MM" 중 가장 최근. 없으면 null.
export function budgetForMonth(budgets: Budget[], year: number, month: number): number | null;

// 임계치 상태 (색/배너 결정)
//   over : spent >= budget
//   warn : spent >= budget * warnPct/100  (아직 over 아님)
//   ok   : 그 외
export function budgetStatus(spent: number, budget: number, warnPct: number): "ok" | "warn" | "over";

// 속도 마커 위치(0~1) = 이번 달 경과 비율. 현재 달만 의미 있음, 그 외 null.
//   elapsed = day / daysInMonth   (today의 일자 기준)
export function pacePosition(year: number, month: number, today: Date): number | null;

// 이 속도면 월말 예상액 = spent / elapsed. 현재 달만, 그 외 null.
export function projectedTotal(spent: number, year: number, month: number, today: Date): number | null;

// 하루 허용액 = max(0, budget - spent) / 남은 일수(오늘 포함). 현재 달만.
export function dailyAllowance(spent: number, budget: number, year: number, month: number, today: Date): number | null;
```

- 사용액 = `monthlyTotal(txs, y, m)` (확정한 대로 지출 거래만).
- 남은 예산 = `budget - spent` (음수면 초과액 = `spent - budget`).

---

## 상태 → 표시 매핑

| 상태 | 색 | 홈 pill / 배너 문구 |
|------|-----|--------------------|
| ok (여유) | 파랑 `--accent` | "여유 있음" (막대 < 속도 마커) / "적정" (막대 ≈ 마커) |
| warn (주의) | 주황 `#f59e0b` | `projectedTotal >= budget`이면 "이 속도면 초과", 아니면 "예산의 N% 사용" + 배너 |
| over (초과) | 빨강 `--up` | "예산을 X원 넘었어요" 배너 + 남은 예산 자리 → 초과액 |

- 속도 마커는 **현재 달에서만** 표시(과거/미래 달은 숨김).
- 상태 색은 임계치(warnPct/100%)로 결정. 속도 마커/문구는 그 위에 얹는 보조 정보.

---

## UI 변경

### 홈 (`src/screens/Home.tsx`) — 히어로 게이지 통합
- `config.enabled && budgetForMonth(...) != null` 일 때 기존 "이번 달 쓴 돈" 히어로를 **예산 카드**로 대체:
  - 상단: "이번 달 남은 예산" + 상태 pill
  - 큰 숫자: **남은 예산**(over면 "초과" + 초과액, 빨강)
  - 진행바 + **속도 마커**
  - 서브: "150만 중 93만 사용", "남은 N일, 하루 약 X원"
- 아니면(Off 또는 금액 없음): **지금 그대로**(변화 없음).
- 주의/초과일 때 카드 위/상단에 **경고 배너**.

### 캘린더 (`src/screens/Calendar.tsx`)
- `enabled && 이번 달 status !== "ok"` 이면 상단에 경고 배너(홈과 동일 컴포넌트).
- 그 외 변화 없음.

### 월별 분석 (`src/screens/CategorySummary.tsx`)
- 히어로 총액 아래에 그 달 예산 대비 한 줄 + 진행바(보는 달의 effective 예산 적용, 속도 마커는 현재 달만).
- 히어로 옆 **결과 배지**: 과거/현재 달이 `spent < budget`이면 "예산 내"(초록), 아니면 "초과"(빨강).
- 예산 Off거나 그 달 예산 없으면 이 줄·배지 숨김.

### 설정 (`src/screens/Settings.tsx`) — 예산 섹션 (owner만)
- On/off 토글. **Off→On 시 금액 입력 시트**를 먼저 띄워 금액을 받고, 확인 시 `budgetConfig.enabled=true` + `upsertBudget(effectiveFrom=이번 달)`.
- On 상태에서: 월 예산(CommaInput, 편집 시 이번 달 effectiveFrom으로 upsert) · 주의% 프리셋(70/80/90).
- "N월부터 적용 · 이전 달 예산은 유지" 안내 문구.
- 멤버(비owner)에게는 읽기 전용 또는 섹션 숨김(기존 owner-only UI 패턴 따름).

### 공통 컴포넌트 (신규)
- `BudgetBanner` — 주의/초과 배너(홈·캘린더 공용).
- 진행바+속도 마커는 홈/분석에서 재사용하므로 작은 프리젠테이션 컴포넌트로 분리(`BudgetBar`).

---

## 라이브 훅 (`src/hooks/useLiveData.ts`)
기존 `useIncomeSources` 패턴대로 `useBudgets()`, `useBudgetConfig()` 추가. Home/Calendar/CategorySummary/Settings에서 사용.

---

## 테스트

### `src/lib/budget.test.ts` (신규)
- `budgetForMonth`: 3월 30만/4월 50만 케이스(3월 조회=30만, 5월 조회=50만), effectiveFrom 이전 달 조회=null, 예산 없음=null, 경계(effectiveFrom == 조회월).
- `budgetStatus`: ok/warn/over 경계값(정확히 warnPct%, 정확히 100%).
- `pacePosition` / `projectedTotal` / `dailyAllowance`: 현재 달 vs 과거·미래 달(null), 남은 일수 0 방어.

### 컴포넌트
- Settings: Off→On 시 금액 시트 없이는 못 켬 / 켜면 `upsertBudgetConfig`+`upsertBudget` 호출.
- Home: enabled+금액 → 예산 카드 렌더 / Off → 기존 히어로 유지.
- 기존 테스트 목(`vi.mock("../lib/api")`)에 신규 api 4종 추가(누락 시 import 에러로 기존 테스트 깨짐 — incomeKeywords 때와 동일 주의).

---

## 구현 순서 (제안)
1. DB: `phase3-add-budgets.sql` + `schema.sql` + 타입.
2. API 4종 + `budget.ts` + 단위 테스트.
3. `useBudgets`/`useBudgetConfig` 훅.
4. 설정 예산 섹션(토글·금액 시트·주의% 프리셋).
5. `BudgetBar`/`BudgetBanner` + 홈 히어로 통합.
6. 캘린더 배너 + 월별 분석 예산 줄·배지.
7. 컴포넌트 테스트 보강 + 브라우저 검증(Off=변화 없음 / On 상태 전환 / 속도 마커).

## 열린 질문
- (없음 — 단위/사용액/임계치/effective-dated/On-off/표시위치/UX강화 모두 확정)

---

# 개정 v2 (2026-07-27): 캘린더·예산 카드 재설계

> v1(위)은 구현·머지 완료. 이후 디자인 검토에서 아래로 개정하기로 확정. **이 섹션이 v1의 해당 부분을 대체**하며, 별도 구현 대상(아직 미구현).

## 배경 / 통찰
- 이 앱은 **지출·생활비 중심**이고 **수입은 2순위**다. 그런데 캘린더는 `지출 | 수입`을 동등한 2박스로 둬 수입에 과한 무게를 줬다.
- 예산을 캘린더에 "추가"하려다 조잡해짐. 해법은 **추가가 아니라 재구성(빼기)**: 수입을 강등해 공간·잡음을 비우고 그 자리를 예산이 차지.
- 수입은 강등하되 **홀대는 금지** — 회색 구석 숫자가 아니라 라벨 있는 정식 2순위 행으로.

## 핵심 결정 (v2)
1. **통합 `BudgetSummaryCard`** — 홈과 캘린더가 **같은 카드**를 쓴다(앱 전체 한 목소리). v1의 홈 인라인 히어로 + 캘린더 배너/2박스를 이 카드로 대체.
2. **위계**: (1순위) 예산 히어로 → (구분선) → (2순위) 수입 행.
3. **하루 허용액은 상시 노출 금지** — 정상 상태에선 숨김. **주의/초과 상태에서만** 경고 문구로 등장.
4. **캘린더 날짜 그리드에서 `+수입` 줄 제거** — 셀은 `-지출`만(한 줄). 하루 목표(예산÷그달일수) 초과한 날만 **작은 빨간 점**.
5. **수입·상세는 날짜 탭 시** 선택일 카드에서(기존 그대로) — 정보는 안 사라지고 위치만 뒤로.

## `BudgetSummaryCard` 명세

공통 구조(한 카드):
- **라벨(작게)**: `N월 예산 150만원` (예산 Off면 `이번 달 쓴 돈`)
- **히어로(큰 숫자)**:
  - 예산 On·정상/주의: `570,000 남음` (남은 예산 = budget − spent)
  - 초과: `120,000 초과` (빨강, spent − budget)
  - 예산 Off: `930,000원` (그냥 쓴 돈)
- **진행 바**(예산 On만): fill = `min(100, spent/budget%)`, 색 = 상태(ok 파랑 `--accent` / warn 주황 `#f59e0b` / over 빨강 `--up`). **속도 마커**(회색 세로선) = 이번 달 경과비율(`pacePosition`), 현재 달만.
- **캡션(예산 On만)**:
  - 정상: `93만 사용 · 62%` (회색)
  - 주의/초과: 같은 줄을 상태색으로 + **하루 허용액 경고** 붙임 → 예) `88% 사용 · 남은 6일, 하루 3만밖에 못 써요`
- **상태 pill**(우상단, 주의/초과일 때만): `이 속도면 초과`(projectedOver) / `예산 초과`. 정상엔 pill 없음(v1의 여유/적정 pill은 폐기).
- **구분선 + 수입 행(2순위, 항상)**: 아이콘(`ti-arrow-down-left`, 수입색 배경) + 라벨 `이번 달 수입` + 금액 `3,200,000원`(수입색 `--good`/`#0284c7`, 굵게 15px). 회색 구석 배치 금지.

상태별 요약:
| 상태 | 히어로 | 바/캡션 | pill | 하루 허용액 |
|------|--------|---------|------|-------------|
| Off | 쓴 돈 | 없음 | 없음 | 없음 |
| ok | 남음 | 파랑 · "N만 사용·P%" | 없음 | 숨김 |
| warn | 남음 | 주황 · 상태색 캡션 | 이 속도면 초과 | **표시**(경고) |
| over | 초과(빨강) | 빨강 · 상태색 캡션 | 예산 초과 | **표시**(경고) |

## 화면별 적용

### 캘린더 (`Calendar.tsx`)
- 상단 `지출 | 수입` **2박스 제거** → `BudgetSummaryCard` 한 개.
- v1의 **`BudgetBanner` 제거**(카드 자체가 상태를 표현 → 별도 배너 불필요).
- 날짜 셀: `+수입` 줄 제거(지출만). 하루 목표 초과일 빨간 점.
  - 하루 목표 = `budget / daysInMonth`(예산 On일 때만). 점은 `dayExpense > 하루목표`인 날.
- 과거 달로 이동: 히어로는 그 달 결과(`남음`/`초과`), 속도 마커·하루 허용액은 현재 달 아니면 숨김(로직상 자동).

### 홈 (`Home.tsx`)
- v1의 인라인 예산 히어로를 **`BudgetSummaryCard`로 교체**(캘린더와 동일 컴포넌트).
- v1에 있던 **상시 하루 허용액 줄 + 여유/적정 pill 제거**(카드 명세대로 주의/초과에서만).
- 예산 Off면 카드가 `이번 달 쓴 돈`(기존 히어로와 동일 정보) — Off=변화 최소 원칙 유지.

## 데이터·로직 영향
- **스키마·API·훅 변경 없음.** `budgets`/`budgetConfig`, `getBudgets`/`upsertBudget`/… 그대로.
- `budget.ts`의 `budgetForMonth`/`budgetStatus`/`pacePosition`/`projectedTotal`/`dailyAllowance` **그대로 재사용**. 단 `dailyAllowance`는 이제 warn/over에서만 사용.
- 신규 컴포넌트 `BudgetSummaryCard.tsx`(홈·캘린더 공용). `BudgetBar` 재사용. `BudgetBanner`는 **폐기 후보**(캘린더에서 카드가 흡수; 다른 사용처 없으면 삭제 + 테스트 정리).

## v1 대비 폐기/변경 요약
- 폐기: 홈 인라인 히어로의 상시 하루 허용액·여유/적정 pill / 캘린더 `BudgetBanner` / 캘린더 지출·수입 2박스 / 셀의 `+수입` 줄.
- 신설: `BudgetSummaryCard`(공용) / 셀 하루목표-초과 빨간 점.
- 유지: 월별 분석(CategorySummary)의 예산 줄·결과 배지는 v1대로 유지(이번 개정 범위 아님).

## 개정 열린 질문
- (없음 — 위계/하루허용액 조건부/수입 행/그리드 지출만/공용 카드 모두 확정)
