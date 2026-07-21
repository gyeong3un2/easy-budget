# v3 Phase 2 — 공유 가계부 (멤버십 · 초대/수락 · 별명)

날짜: 2026-07-21
상태: 설계(검토 대기)
기반: `claude/v3-supabase` (Phase 1 = 이메일 인증 로그인 + 클라우드 데이터)

## 목표
한 가계부를 여러 계정이 함께 쓰도록 한다. 계정 기반 멤버십, **초대 코드 → 참여 요청 → 멤버 수락** 흐름,
가계부별 별명, 멤버 기반 RLS. 개인정보는 이름·이메일만(로그인은 Phase 1의 이메일).

## 확정된 결정
- 초대 = **초대 코드**(8자리 숫자, 10분 만료·연장, 만료 시간 내 여러 명 요청 가능)
- 합류 = **요청 → 수락**: 코드 입력 시 바로 안 들어오고 "승인 대기". 기존 멤버 **누구나** 수락/거절.
- 수락 판단용으로 요청자의 **이름·이메일 노출**(대기 요청에서만). 합류 후 멤버 목록은 **별명만**(이메일 숨김).
- 역할 = `owner` | `member`.
  - 멤버: 내역 추가, **자기 내역 수정/삭제**, 초대 코드 생성, 요청 수락/거절, 나가기, 공용 설정(카테고리·카드·고정수입) 편집.
  - 소유자(추가로): **남의 내역 포함 모든 내역 수정/삭제**, 멤버 내보내기, 가계부 삭제, 소유권 이양.
- 참여자 = **계정 멤버만**(이름-only `members` 제거). 거래에 `createdBy`(입력자) 표시.
- 카테고리·카드·규칙·고정수입 = **멤버 공용**(같은 장부).
- 계정 **이름**: 회원가입에 이름 입력란, 설정 "내 계정"에서 이름(수정 가능)·이메일(읽기전용) 표시.
- 가계부별 별명 기본값 = 내 계정 이름(합류·생성 시).
- 나간/내보내진 멤버가 남긴 내역: **유지**, 표시만 "(나간 멤버)". 접근은 차단.
- 이미 멤버가 코드 사용 → "이미 참여 중" 안내. 거절 후 재요청 허용.
- 대기 요청 알림 = **앱 내 배지**(이메일/푸시는 추후).
- 모든 가계부 공유 가능(멤버 1명이면 사실상 개인). 유일 소유자가 나가려면 **삭제**(이양은 다른 멤버 있을 때만).
- 대기 중 요청자는 **요청 취소** 가능.
- 멤버십·요청·수락은 **Realtime** 즉시 반영.

## 데이터 모델
- `profiles`: **`name text` 추가**(계정 표시 이름). (username은 미사용)
- `ledgers`: `ownerId` 유지(소유자 빠른 판별). 소유자도 `ledger_members`에 role=owner 행을 가짐.
- **`ledger_members`** (신규): `id, ledgerId, userId(→profiles), nickname text, role('owner'|'member'), createdAt`. `unique(ledgerId,userId)`.
- **`ledger_invites`** (신규): `id, ledgerId, code text, createdBy(userId), expiresAt timestamptz, createdAt`. 활성(미만료) 코드 유니크. 만료 시간 내 다회 사용(요청 생성용).
- **`join_requests`** (신규): `id, ledgerId, userId, nickname, name(스냅샷), email(스냅샷), status('pending'|'approved'|'rejected'), createdAt, decidedBy(nullable), decidedAt`. 한 (ledger,user)에 pending은 1개.
- `transactions`: `participantMemberIds` → **`ledger_members` id 배열**(계정 멤버). **`createdBy`(ledger_members id, nullable) 추가**. `includesMe` 제거.
- **`members`(이름-only) 테이블 제거.**

## 초대 → 요청 → 수락 흐름
1. 멤버가 초대 코드 생성 → `ledger_invites`에 삽입(멤버면 RLS 허용). 코드/타이머 표시, 복사·공유.
2. 상대(로그인 상태)가 코드 + 별명 입력 → **`request_join(code, nickname)`** RPC(SECURITY DEFINER):
   - 코드 검증(존재·미만료). 이미 멤버면 에러("이미 참여 중").
   - 요청자 `profiles.name`·`auth.users.email` 스냅샷으로 `join_requests`(pending) 생성(기존 pending 있으면 갱신).
3. 그 가계부 멤버가 대기 목록에서 요청자 이름·이메일 확인 → **`approve_join(requestId)`** / **`reject_join(requestId)`** RPC:
   - 호출자가 해당 가계부 멤버인지 확인. 수락 시 `ledger_members`에 요청자 추가(nickname=요청 별명, role=member), 요청 approved. 거절 시 rejected.
4. 요청자 앱은 본인 요청 상태를 구독 → 수락되면 가계부가 나타나고 그쪽으로 전환. 거절되면 안내. 대기 중 취소 가능(요청 삭제).

기술: 비멤버는 RLS로 직접 못 넣으므로 위 RPC들을 SECURITY DEFINER로 처리(코드·멤버십 검증을 함수 내부에서).

## 권한 / RLS (소유자 전용 → 멤버 기반)
- 헬퍼: `is_member(ledger)` = `exists(select 1 from ledger_members m where m.ledgerId=ledger and m.userId=auth.uid())`. `is_owner(ledger)` = 같은 조건 + role='owner'.
- `profiles`: 본인만 read/write.
- `ledgers`: select/update = 멤버, delete = 소유자.
- `ledger_members`: select = 같은 가계부 멤버. insert = 가계부 생성 시 본인(owner) / approve RPC. delete = 소유자(타인 내보내기) 또는 본인(나가기). update(별명) = 본인 행만.
- `transactions`: select/insert = 멤버. **update/delete = 멤버이고 (createdBy가 본인 멤버십 이거나 소유자)**.
- `categories`/`cards`/`rules`/`incomeSources`: select/insert/update/delete = 멤버(공용).
- `ledger_invites`: insert/select = 멤버.
- `join_requests`: 본인 요청 select/delete(취소). 해당 가계부 멤버는 select + (RPC로) 수락/거절.
- RPC: `request_join`, `approve_join`, `reject_join`, `transfer_ownership(ledgerId, targetMemberId)`(소유자→대상 role 교체 + ledgers.ownerId 갱신).

## 프런트 (구현 순서 = 스코프 분할)
① **계정 이름/프로필**: 회원가입에 이름 필드(`signUp` options.data.name → ensureProfile가 `profiles.name` 기록). 설정 "내 계정"(이름 수정·이메일 표시).
② **멤버십·별명**: `ledger_members` + 생성 시 owner 멤버십(별명=계정 이름). 멤버 목록·본인 별명 편집.
③ **초대·요청·수락**: 초대 코드 생성 UI(타이머·연장·복사·공유), "초대 코드로 참여" 화면(코드+별명, 기본값=계정 이름 → "승인 대기"), 대기 요청 목록(이름·이메일 + 수락/거절) + 배지.
④ **참여자 모델 전환**: QuickAddSheet 참여자 = 계정 멤버(별명). `includesMe`/이름-only 제거. 내역/캘린더에 입력자(createdBy)·참여자 별명, 나간 멤버 "(나간 멤버)".
⑤ **관리**: 내보내기·나가기(유일 소유자면 삭제)·소유권 이양.

## 마이그레이션
- `profiles.name` 추가(기존 행은 null → 설정에서 입력 유도).
- `ledger_members` 생성 + 기존 가계부마다 owner 멤버십 백필(nickname=coalesce(name,'나')).
- `ledger_invites`, `join_requests` 생성.
- `transactions`: `createdBy` 추가, `participantMemberIds` 기존값 비움(이름-only 참조였음), `includesMe` 제거.
- `members` 테이블 및 관련 RLS 제거. 전체 RLS를 멤버 기반으로 재작성. RPC 생성.
- (테스트 데이터라 참여자 태그 초기화 영향 적음.)

## 테스트 (2계정 수동 + 기존 유닛 유지)
- 가입(이름 입력) → A가 초대 코드 생성 → B가 코드+별명으로 요청(대기) → A가 B의 이름·이메일 보고 수락 → B 합류·양쪽 동기화(Realtime).
- B는 자기 내역만 수정/삭제, 남의 내역은 불가 / A(소유자)는 전부 가능.
- 코드 만료·연장·다회 요청, 거절 후 재요청, 이미 멤버 코드 사용 안내.
- 소유권 이양, 내보내기, 나가기(유일 소유자=삭제).
- 비멤버 접근 차단(RLS), 합류 후 멤버 목록은 별명만(이메일 숨김).

## 이번 범위 아님(추후)
이메일/푸시 알림, 정산(각자 얼마) 자동 계산, 역할 세분화(뷰어). 전체 디자인 통합은 별도.
