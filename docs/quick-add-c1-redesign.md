# 빠른 추가 재설계 (C1 · 한 줄 미리보기 + 자동 수입 감지)

## 배경 / 문제
현재 `QuickAddSheet`은 입력창·저장 버튼이 하단 고정(`footer`)이고, 정보 카드(지출/수입 토글·내용·금액·분류·결제·함께한 사람·상세)가 그 위 스크롤 영역에 `text.trim()`일 때만 렌더된다. 시트가 바닥에 붙어 있어(`items-end`) 글자를 치는 순간 카드가 통째로 나타나며 시트가 커진다 → "위가 갑자기 튀어나오는" 거슬림.

## 목표
- 타이핑 시 세로 점프를 최소화한다(한 줄만 부드럽게 등장).
- 저장은 기존처럼 한 단계 유지(확인 모달 없음).
- 지출/수입 구분을 공간 추가 없이 처리하고, 수입은 자동 감지 + 수동 보정.

## 비목표 (이번 범위 아님)
- 확인 모달(A안), 공간 예약(B안) 방식.
- `TxEditSheet` 등 다른 시트의 레이아웃 변경.
- 파서/카테고라이저 로직 변경.

---

## UX 설계 — C1

### 접힌 기본 상태
글자 입력 전에는 **입력창 + 저장 버튼만** 보인다(장부 선택 ChipSelect는 기존대로 상단 유지). 시트 점프 없음.

### 파싱 성공 시 (`parsed.amount > 0`)
입력창 **바로 위**에 한 줄 미리보기가 슬라이드로 등장(`max-height`+`opacity` 트랜지션, [[prefers-ui-animations]]):

```
[지출]  스타벅스 · 5,000원 · 식비                         ▸
```
- **종류 칩**(왼쪽): 지출=빨강(`--up`), 수입=초록(`--good`) 계열. **탭하면 지출↔수입 전환.**
- **요약**(가운데): 지출이면 `내용 · 금액 · 분류`, 수입이면 `내용 · 금액`(분류 생략).
- **`▸` 셰브론**(오른쪽): 탭하면 상세 펼침.

파싱 실패(`amount == null`)로 돌아가면 미리보기 줄은 다시 접히고 상세도 닫힌다.

### 상세(펼침) 영역
지금 카드에 있던 **편집 컨트롤을 그대로 이 펼침 안으로 이동**한다:
- 분류(pill → `ChipSelect`) — 지출일 때만
- 결제(`cards.length > 0`일 때) — 지출일 때만
- 함께한 사람(`members.length > 0`일 때) — 지출일 때만
- 날짜(date input)
- 할부 토글 + 개월수 — 지출일 때만

⇒ **제거**: 기존 별도 `상세` 버튼, 지출/수입 `SlideToggle`, 카드의 내용/금액 읽기전용 행(요약 줄로 대체). 종류는 칩으로, 나머지 편집은 이 펼침 하나로 통합.

### 자동 수입 감지
- `parsed.description`에 수입 키워드가 포함되면 종류가 자동으로 **수입**으로 시작.
- 사용자가 **칩을 한 번이라도 직접 누르면**(`kindTouched=true`) 그 이후 자동 감지 중단 — 수동 선택 존중.
- 키워드 매칭은 `categorize`와 동일하게 소문자 `includes` 방식.

기본 키워드(`DEFAULT_INCOME_KEYWORDS`): `급여, 월급, 상여, 보너스, 용돈, 이자, 환급, 정산, 입금`.

### 자동 감지 키워드 — 유저 편집 가능
`rules`(자동 분류 규칙)와 **완전히 동일한 패턴**으로 per-ledger 저장 + 관리 UI 제공. owner만 추가/삭제.

---

## 데이터 모델

새 테이블 `incomeKeywords` (기존 `incomeSources` 명명 규칙에 맞춘 camelCase 테이블명):

| 컬럼 | 타입 | 비고 |
|------|------|------|
| id | uuid PK | 기본값 `gen_random_uuid()` |
| ledgerId | uuid FK → ledgers(id) on delete cascade | |
| keyword | text not null | |
| source | text not null | `'default'` \| `'user'` |

RLS는 `rules` 테이블 정책을 그대로 복제(같은 ledger 멤버 접근). 마이그레이션 SQL은 `supabase/phase3-*.sql` 스타일로 새 파일 `supabase/phase3-add-income-keywords.sql` 작성 + `supabase/schema.sql`에도 반영.

### 타입 (`src/types.ts`)
```ts
export interface IncomeKeyword {
  id?: string;
  ledgerId?: string;
  keyword: string;
  source: "default" | "user";
}
```

### 기본값 (`src/lib/defaults.ts`)
```ts
export const DEFAULT_INCOME_KEYWORDS: Omit<IncomeKeyword, "id">[] = [
  "급여","월급","상여","보너스","용돈","이자","환급","정산","입금",
].map((keyword) => ({ keyword, source: "default" as const }));
```
`createLedger`(api.ts)에서 categories/rules 시드 옆에 `incomeKeywords` 시드 추가.

---

## API (`src/lib/api.ts`)
`rules` API를 그대로 미러:
```ts
export async function getIncomeKeywords(ledgerId: string): Promise<IncomeKeyword[]>;      // select where ledgerId
export async function addIncomeKeyword(ledgerId: string, keyword: string): Promise<void>; // insert source:"user" + touch()
export async function deleteIncomeKeyword(id: string): Promise<void>;                     // delete + touch()
```

## 감지 로직 (`src/lib/incomeDetect.ts` 신규)
```ts
export function detectIncome(description: string, keywords: IncomeKeyword[]): boolean {
  const text = description.toLowerCase();
  return keywords.some((k) => k.keyword && text.includes(k.keyword.toLowerCase()));
}
```
(categorizer.ts와 동일 스타일. 별도 파일로 두어 단위 테스트 용이.)

## 라이브 훅 (`src/hooks/useLiveData.ts`)
기존 `useIncomeSources` 패턴대로 `useIncomeKeywords()` 추가(선택). 단, QuickAddSheet은 `getRules`처럼 `useEffect`로 직접 로드해도 됨 — **일관성을 위해 QuickAddSheet 안에서 `getIncomeKeywords(ledgerId)`를 `useEffect`로 로드**(rules 로드와 같은 자리).

---

## 컴포넌트 변경 (`src/components/QuickAddSheet.tsx`)

### 상태 추가/변경
- `incomeKeywords: IncomeKeyword[]` — `useEffect`로 `ledgerId` 바뀔 때 로드.
- `kindTouched: boolean` — 칩 수동 조작 여부.
- 기존 `showDetail`은 미리보기 줄의 셰브론 상태로 재사용(이름 유지 가능).
- 자동 감지: `useEffect([parsed.description, incomeKeywords, kindTouched])`에서 `!kindTouched`일 때 `setKind(detectIncome(...) ? "income" : "expense")`.
- 칩 onClick: `setKind(k => k==="expense"?"income":"expense"); setKindTouched(true); setOpen(null);`
- 입력 초기화/텍스트 삭제 시 동작은 기존 파싱 흐름 따름. (텍스트를 다 지우면 미리보기 접힘.)

### 레이아웃 재구성
`footer`(입력창+저장) 위에 오는 `children`을:
1. 장부 ChipSelect (기존)
2. `parsed.amount > 0`일 때만: **미리보기 줄**(칩 + 요약 + 셰브론)
3. 셰브론 열림(`showDetail`)일 때: **상세 편집 블록**(분류/결제/함께한 사람/날짜/할부)

미리보기 줄과 상세는 `anim-pop`/`max-height` 트랜지션으로 부드럽게. 상세 블록은 지금 카드 안의 각 행 마크업(`rowCls`, `pill`, `ChipSelect`)을 재사용.

### 저장(`save`) — 변경 없음
`kind`, `category`(수입이면 "수입"), 참여자/카드 비움, 할부 분기 등 기존 로직 유지.

---

## 관리 UI (`src/screens/Categories.tsx`)
헤더 유지("카테고리 · 자동분류"). 기존 "자동 분류 규칙(사전)" 카드 **아래에 새 카드 "수입 자동감지 키워드"** 추가:
- 목록: 각 키워드 + `source==="user"`면 "·직접" 배지, owner면 삭제(x) 버튼.
- 하단 입력행: 키워드 텍스트 + "추가"(owner만) → `addIncomeKeyword`.
- `getIncomeKeywords`로 로드/리로드(`reloadRules`와 같은 방식으로 `reloadKw`).

---

## 테스트
`src/lib/incomeDetect.test.ts` (신규):
- "월급 300만" → true, "스타벅스 5000" → false, 사용자 키워드 추가 케이스, 대소문자.

`src/components/QuickAddSheet.test.tsx` (보강 — 기존 목에 `getIncomeKeywords` 추가 필요):
- initialText "월급 300만" → 종류 칩이 "수입"으로 시작(분류 줄 미표시).
- 칩 클릭으로 지출 전환 후, 텍스트를 수입 키워드로 바꿔도 자동으로 안 바뀜(kindTouched).
- 기존 저장/initialLedgerId 테스트 통과 유지(목에 신규 api 추가).

> 주의: 기존 테스트 목(`vi.mock("../lib/api")`)에 `getIncomeKeywords: vi.fn().mockResolvedValue([])` 추가 안 하면 import 에러로 기존 테스트가 깨진다.

---

## 구현 순서(제안)
1. DB: 마이그레이션 SQL + schema.sql + 타입 + defaults + createLedger 시드.
2. API 3종 + `incomeDetect.ts` + 단위 테스트.
3. Categories 관리 UI.
4. QuickAddSheet 레이아웃 재구성 + 자동감지 + 칩.
5. QuickAddSheet 테스트 보강, 브라우저 검증(점프 없는지·칩 색·자동감지).

## 열린 질문
- (없음 — 접힘/색/키워드/편집 가능 모두 확정)
