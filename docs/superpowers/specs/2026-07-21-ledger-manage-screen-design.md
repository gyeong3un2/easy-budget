# 가계부 관리 화면 (Ledger Manage Screen)

- 날짜: 2026-07-21
- 브랜치: `claude/v3-supabase` (Phase 2 shared ledgers)

## 배경 / 문제

지금 "가계부 관련" 기능이 두 군데로 흩어져 있다.

- **전환 시트** (`LedgerSwitcher`, 홈 헤더에서 열림): 가계부 전환 · 이름 수정(`prompt()`) · 삭제 · 새로 만들기 · 초대코드 참여
- **설정 화면** (`Settings`, `/settings`): 내 계정 · 고정수입 · 카테고리 링크 · **멤버/초대/역할/내보내기/소유권 이양/참여요청** · 나가기/삭제 · 로그아웃

그래서 "가계부 이름 수정"은 시트 안 `prompt`에 있고, 멤버·삭제는 개인 설정 화면에 섞여 있다. 사용자는 **가계부 정보 편집과 구성원 관리를 한 곳에서** 보고 싶어 한다.

## 목표

- 가계부 정보(이름 + 이모지)와 구성원 관리를 **하나의 전용 화면**으로 모은다.
- 개인 설정(내 계정·고정수입·카테고리)과 가계부 설정을 분리한다.
- 전환 시트는 순수하게 "전환/생성/참여"만 담당하게 단순화한다.

## 비목표 (YAGNI)

- 통화·기본 결제일 등 추가 가계부 속성 — 이번엔 안 함.
- 네이티브 이모지 키보드 — 프리셋 그리드로 충분.
- 가계부별 알림/권한 세분화.

## 결정 사항

1. **새 화면** `/ledger` — `LedgerManage.tsx` (뒤로가기 헤더).
2. **가계부 정보** = 이름 + 이모지 아이콘. 이모지는 **프리셋 그리드**에서 선택.
3. **전환 시트**는 전환 + 새로 만들기 + 초대코드 참여만. 이름 수정 `prompt`·삭제 버튼 제거.
4. **진입로 = 옵션 A**: 홈 헤더는 그대로(탭 → 전환 시트). 관리 화면은 **설정 화면에 "가계부 관리 ›" 행**을 새로 추가해 진입. 헤더는 손대지 않는다.
5. **멤버 섹션**은 설정 화면에서 관리 화면으로 이동한다.

## 데이터 모델 변경

### 마이그레이션: `supabase/phase2-add-ledger-icon.sql`

```sql
-- 가계부에 이모지 아이콘 컬럼 추가 (구분용, nullable)
alter table ledgers add column if not exists icon text;
```

- 기존 행은 `icon`이 `null`. UI에서 null이면 기본 이모지(예: 📒)로 폴백.
- RLS: `ledgers`의 기존 update 정책이 owner의 행 수정을 이미 허용하므로 추가 정책 불필요. (`icon`은 같은 행의 컬럼)

### 타입 (`src/types.ts`)

```ts
export interface Ledger {
  id?: string;
  name: string;
  icon?: string;      // 이모지, null이면 기본값 폴백
  ownerId?: string;
  createdAt?: string;
}
```

### API (`src/lib/api.ts`)

- `renameLedger(id, name)` → `updateLedger(id, patch: { name?: string; icon?: string })`로 일반화.
  ```ts
  export async function updateLedger(id: string, patch: { name?: string; icon?: string }) {
    await supabase.from("ledgers").update(patch).eq("id", id); touch();
  }
  ```
- `deleteLedger`는 그대로 사용.
- `renameLedger` 호출부는 `LedgerSwitcher`뿐(이 화면에서 rename 제거 예정)이므로 함수 자체는 삭제하고 `updateLedger`로 대체.

## 화면 설계: `LedgerManage.tsx` (`/ledger`)

`<Header title="가계부 관리" onBack={() => nav("/settings")} />` (설정에서 진입하므로 뒤로 = 설정).

### 섹션 1 — 가계부 정보

- 카드 1개. 좌측에 큰 이모지(탭하면 이모지 프리셋 시트/그리드 오픈), 우측에 이름 inline 입력(blur 시 `updateLedger({ name })`).
- 이모지 선택 시 `updateLedger({ icon })`.
- 편집은 owner/member 모두 가능(기존 rename도 권한 구분 없었음). 필요하면 후속에서 owner 한정 논의.

### 섹션 2 — 멤버

설정 화면의 기존 멤버 블록을 그대로 이전한다. 동작·데이터 훅 동일:

- 멤버 목록: 내 행은 닉네임 inline 편집(`updateMyNickname`), 남의 행은 텍스트.
- owner 배지, "나" 배지.
- 내가 owner면 남의 행에: 소유권 이양(`transferOwnership`), 내보내기(`removeMember`).
- 상단 "초대" 버튼 → `InviteSheet`.
- 참여 요청(`pending`) 목록: 수락(`approveJoin`)/거절(`rejectJoin`).

### 섹션 3 — 위험 구역

설정 화면의 나가기/삭제 로직 그대로 이전:

- owner이고 멤버 1명 → "가계부 삭제"(`deleteLedger` 후 `window.location.reload()`).
- owner이고 멤버 2명 이상 → "나가려면 먼저 소유권을 넘기세요" 안내.
- member → "가계부 나가기"(`leaveLedger` 후 reload).

## 다른 파일 변경

### `src/App.tsx`
- 라우트 추가: `<Route path="/ledger" element={<LedgerManage />} />`.

### `src/screens/Settings.tsx`
- 멤버 블록(초대/역할/내보내기/이양/참여요청/나가기·삭제) **제거**.
- 카테고리 링크 아래에 "가계부 관리 ›" 링크 행 추가 → `nav("/ledger")`.
- 남는 것: 내 계정 · 고정수입 · 카테고리 · **가계부 관리** · 로그아웃.
- 더 이상 쓰지 않게 되는 import 정리(members/pending/invite 관련).

### `src/components/LedgerSwitcher.tsx`
- 각 가계부 행의 이름 수정 `prompt` 버튼, 삭제 버튼 **제거**.
- 각 항목 앞에 이모지 표시(`{l.icon ?? "📒"} {l.name}`).
- 남는 기능: 전환 · 새 가계부 만들기 · 초대코드 참여.
- import에서 `renameLedger`, `deleteLedger` 제거.

### `src/screens/Home.tsx`
- 헤더 타이틀에 이모지 표시: `{ledger?.icon ?? "📒"} {ledger?.name ?? "가계부"} · {m}월`.
- 탭 동작(전환 시트 열기)은 변경 없음.

## 이모지 프리셋

컴포넌트 `EmojiPickerSheet`(또는 관리 화면 내 인라인 그리드). 약 16개 프리셋:

```
📒 🏠 👛 💳 ✈️ 🍚 🛒 🎁 📚 🚗 🏦 💰 🎮 🏥 🐶 ❤️
```

- 바텀시트 그리드, 탭하면 즉시 `updateLedger({ icon })` 후 닫기.
- 기존 시트 컴포넌트(`IncomeSourceEditSheet` 등)의 바텀시트 패턴을 따른다.

## 컴포넌트 경계

- `LedgerManage` (screen): 세 섹션 조합, 데이터 훅 소비.
- `EmojiPickerSheet` (component): 프리셋 그리드, `onPick(emoji)` 콜백.
- 멤버/요청 UI는 기존 로직을 화면에 이식(별도 컴포넌트 추출은 선택 — 이번 범위엔 스크린 내 유지로 충분).

## 테스트 / 검증

- 단위 테스트 대상은 순수 로직 위주(기존 `tests/`는 parser/aggregate/billing 등). 이번 변경은 UI/데이터 배선 중심이라 자동 테스트 추가는 최소.
- 수동 검증:
  1. 마이그레이션 실행 후 기존 가계부가 기본 이모지로 보이는지.
  2. 관리 화면에서 이름·이모지 수정 → 홈 헤더/전환 시트에 반영.
  3. 멤버 초대·수락·내보내기·소유권 이양이 관리 화면에서 동작.
  4. 삭제/나가기 동작.
  5. 설정 화면에 멤버 섹션이 사라지고 "가계부 관리" 행으로 진입되는지.
  6. 전환 시트에 rename/삭제 버튼이 없고 전환/생성/참여만 남는지.

## 마이그레이션 적용 순서

1. `supabase/phase2-add-ledger-icon.sql`을 Supabase SQL 에디터에서 실행.
2. 프런트 배포.
