# 거래 수정 UI 분리 (TxEditSheet) 설계

작성일: 2026-07-22

## 배경 / 문제

거래 내역을 탭하면 `TxDetailSheet`(읽기 전용 상세)가 열리고, "수정"을 누르면
`QuickAddSheet`를 `editTx`와 함께 재사용한다. 이때 기존 거래를 `rawText ?? "내용 금액"`
형태의 **원문 텍스트 한 줄로 되돌려 다시 자연어 파싱**한다
(`QuickAddSheet.tsx` — `useState(editTx ? (editTx.rawText || \`${editTx.description} ${editTx.amount}\`) : "")`).

이로 인한 문제:

- 내용에 숫자가 포함된 거래는 편집 시 파서가 금액을 잘못 잡아 값이 꼬인다 (파서 개선과 얽힘).
- 금액과 내용을 각각 독립적으로 수정할 수 없다 (한 텍스트 필드에 섞여 있음).
- 하나의 컴포넌트가 "자연어 빠른 추가"와 "기존 거래 편집"이라는 성격이 다른 두 입력 모델을
  동시에 담당해 복잡하다.

## 목표

- **추가**: 지금의 자연어 빠른 입력(`"스벅 5천"`)을 그대로 유지.
- **수정**: 금액·내용·카테고리 등을 각각 독립 필드로 편집하는 **구조화 폼**. 자연어 파싱 없음.
- 두 컴포넌트가 각자 하나의 목적만 갖도록 분리하고, 공통 UI·데이터 로딩은 한 곳에서 관리.

비목표(YAGNI):

- 결제상태(settlement) 편집 UI — 정산 화면에서 전담 관리하므로 여기서 다루지 않는다.
- 삭제 버튼 — `TxDetailSheet`에 이미 존재하므로 편집 폼에 중복하지 않는다.

## 접근

**별도 컴포넌트 `TxEditSheet`를 신규 작성한다.** `TxDetailSheet`의 "수정"이 `QuickAddSheet`
대신 `TxEditSheet`를 연다. `QuickAddSheet`에서 `editTx` 관련 분기를 전부 제거해
**자연어 추가 전용**으로 되돌린다.

대안(기각): `QuickAddSheet` 내부 `mode` 분기 유지 — 한 컴포넌트가 두 입력 모델을 계속
담당해 복잡도가 높고 파서 버그와 계속 얽힌다. 문제의 근원이므로 채택하지 않는다.

## 컴포넌트: `TxEditSheet`

시그니처: `{ tx: Transaction; onClose: () => void }` — `TxDetailSheet`와 동일한 진입 방식.
바텀시트 레이아웃/스타일은 기존 시트(`QuickAddSheet`, `TxDetailSheet`)와 동일하게 맞춘다.

### 필드

| 필드 | 입력 방식 | 표시 조건 | 초기값 |
|---|---|---|---|
| 지출/수입 | 토글 | 항상 | `tx.kind` |
| 금액 | `CommaInput` (숫자·콤마 포맷, 파싱 없음) | 항상 | `tx.amount` |
| 내용 | 텍스트 입력 | 항상 | `tx.description` |
| 카테고리 | 칩 단일선택 | 지출만 | `tx.category` |
| 날짜 | `date` 입력 | 항상 | `tx.date` |
| 카드 | 칩 단일선택 | 지출 & 카드 존재 | `tx.cardId` |
| 참여자 | 칩 다중선택 | 지출만 | `tx.participantMemberIds` |

### 동작

- 저장 활성 조건: 금액 > 0.
- 저장 시 자연어 파싱 없이 각 필드 값을 그대로 조립해 `updateTransaction(tx.id, fields)` 호출.
- `fields` 구성은 현재 `QuickAddSheet.save()`의 편집 경로와 동일한 규칙을 따른다:
  - `kind`가 수입이면 `category = "수입"`, `participantMemberIds = []`, `cardId = undefined`.
  - `settlement`: 지출 & 선택 카드가 `credit`이면 `tx.settlement ?? "pending"`을 **보존**,
    아니면 `undefined`. (사용자가 편집하는 필드가 아니라 카드 종류에서 파생.)
  - `createdBy`: 기존 `tx.createdBy` 유지.
  - `rawText`: 구조화 편집이므로 원문 개념이 없다. 기존 값을 그대로 보존한다
    (표시에 쓰지 않으며, 재편집 시 다시 파싱하지도 않는다).
- 저장/취소 버튼만 둔다. 삭제 없음.

## 코드 정리 (중복 최소화)

칩 선택 UI와 폼 메타데이터 로딩이 `QuickAddSheet`와 `TxEditSheet` 양쪽에 필요하므로 공통화한다.

### `ChipSelect` (신규, presentational)

pill 스타일 선택 UI. 카테고리/카드/참여자 선택에 공용으로 쓴다.

- props: `options: { id: string; label: string; icon?: string }[]`, 그리고
  단일 선택(`value`, `onChange`)과 다중 선택(`values`, `onToggle`) 중 하나를 지원.
- 활성/비활성 스타일은 기존 마크업
  (`bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]` 등)을 그대로 옮긴다.

### `useTxFormMeta` (신규 훅)

현재 로그인한 원장의 폼 입력에 필요한 메타데이터를 로딩한다.

- 반환: `{ cards: Card[]; members: LedgerMember[]; myMemberId?: string }`.
- 내부에서 `listCards`, `listLedgerMembers`, `supabase.auth.getUser`로 내 memberId를 계산
  (현재 `QuickAddSheet`의 `useEffect` 로직을 추출).
- `QuickAddSheet`와 `TxEditSheet`가 함께 사용한다. 자동 분류 규칙(`getRules`)과 기본 카드
  (`getDefaultCard`)는 **추가 흐름 전용**이므로 이 훅에 넣지 않고 `QuickAddSheet`에 남긴다.

### `QuickAddSheet` 단순화

- `editTx` prop과 관련 분기(초기값 계산, `updateTransaction` 경로)를 제거.
- 카드·멤버 로딩을 `useTxFormMeta`로 대체, 칩 UI를 `ChipSelect`로 교체.
- 자연어 파싱(`parseExpense`)·자동 분류(`categorize`)·기본 카드 선택은 그대로 유지.

## 영향 범위 / 참조 갱신

- `TxDetailSheet`: `editing` 상태에서 `QuickAddSheet editTx={tx}` → `TxEditSheet tx={tx}`로 교체.
- `Transactions.tsx`: 현재 행의 "수정" 버튼(`setEditTx`)이 `QuickAddSheet editTx=...`를 직접 연다.
  이를 `TxEditSheet`로 교체(또는 상세 시트를 거치도록 통일). 편집 진입점이 두 곳
  (내역 행의 연필 아이콘, 상세 시트의 수정 버튼)이므로 둘 다 `TxEditSheet`를 열도록 맞춘다.
- 그 외 `QuickAddSheet`를 `editTx` 없이 여는 곳(`App.tsx`, 캘린더 등 추가 진입점)은 변경 없음.

## 테스트

- 순수 로직이 적은 UI 컴포넌트지만, 저장 시 조립되는 `fields` 규칙(수입/지출 분기, settlement
  파생, cardId·participant 초기화)은 회귀 위험이 있다. 가능하면 `fields` 조립 로직을 순수 함수
  (`buildTxFields(state): TxFields`)로 뽑아 단위 테스트한다:
  - 지출 + 신용카드 → settlement 보존.
  - 지출 → 체크카드 변경 → settlement `undefined`.
  - 수입 → category "수입", participant/card 비움.
- 수동 확인: 내용에 숫자가 있는 거래(예: "아이폰15")를 수정해도 금액/내용이 각각 올바르게
  유지되는지 실제 앱에서 확인.

## 오픈 이슈

없음.
