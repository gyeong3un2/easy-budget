# v3 Phase 1 — Supabase 백엔드: 로그인 + 클라우드 동기화

날짜: 2026-07-21
상태: 설계(검토 대기)

## 목표
IndexedDB(기기 로컬) → Supabase(클라우드)로 전환해 **여러 기기에서 같은 데이터**를 본다.
아이디/비밀번호 로그인(개인정보 최소화). 기존 로컬 데이터는 **마이그레이션하지 않고 새로 시작**.
공유 가계부(2단계)는 이후 별도 스펙 — 단, 스키마는 공유를 염두에 두고 설계한다.

## 결정 사항 (확정)
- 백엔드: **Supabase**(Postgres + Auth + RLS + Realtime)
- 로그인: **아이디 + 비밀번호** (이메일 없음)
- 진행: **단계적** — 이번은 1단계(단일 사용자 클라우드화)
- 기존 로컬 데이터: **새로 시작**
- 카테고리/자동분류 규칙: **(A) 가계부별** 스코프

## 인증 (아이디/비밀번호)
Supabase 기본 인증은 이메일이 필요하므로 **아이디를 `<username>@simple-budget.local` 형태의 합성 이메일로 매핑**하고 비밀번호는 실제로 사용.
- 가입: `signUp({ email: synthEmail, password })` → 성공 시 `profiles`에 `{ id: auth.uid, username }` insert. username 중복은 사전 체크 + unique 제약으로 방지.
- 로그인: `signInWithPassword({ email: synthEmail, password })`.
- 세션: Supabase가 localStorage에 유지. 앱 진입 시 세션 없으면 로그인 화면.
- 한계: 이메일이 없어 **비번 복구 불가**(수용됨). 추후 복구 코드 옵션 여지.
- 이메일 확인(confirm)은 Supabase 프로젝트 설정에서 **비활성화** 필요.

## 데이터 모델 (Postgres, 공유 대비 설계)
모든 도메인 데이터는 `ledger`에 매달리고, 각 행은 소속 가계부로 스코프된다. id는 uuid.

- `profiles`: id(uuid, = auth.users.id, PK), username(text, unique), created_at
- `ledgers`: id, name, owner_id(→profiles.id), created_at
- `income_sources`: id, ledger_id, name, amount(int), day(int)
- `cards`: id, ledger_id, name, type('credit'|'check'), color, is_default(bool), payment_day, cycle_start_day, payment_month_offset
- `members`: id, ledger_id, name  (이름-only 멤버; 2단계에서 계정 연결 멤버가 별도로 추가됨)
- `categories`: id, ledger_id, name, icon, color   ← (A) 가계부별
- `rules`: id, ledger_id, keyword, category, source('default'|'user')
- `transactions`: id, ledger_id, kind('expense'|'income'), amount(int), description, category(text), raw_text, date(date), created_at, card_id(nullable→cards.id), includes_me(bool), participant_member_ids(uuid[]), settlement(nullable 'pending'|'prefunded'|'paid')

새 가계부 생성 시 기본 카테고리(DEFAULT_CATEGORIES)와 기본 규칙 7개(DEFAULT_RULES)를 그 가계부에 시드한다.

## RLS (1단계: 소유자 전용)
- `profiles`: `id = auth.uid()` 읽기/쓰기 (본인). (2단계에서 타인 username 표시용 읽기 정책 확장)
- `ledgers`: 모든 정책 `owner_id = auth.uid()`
- ledger 하위 테이블(income_sources/cards/members/categories/rules/transactions): 해당 `ledger_id`의 ledger.owner_id = auth.uid() 인 경우만 (EXISTS 서브쿼리 정책)
- 2단계에서 "소유자" → "가계부 멤버"로 정책 확장 예정.

## 프런트 변경
- `src/lib/supabase.ts`: 환경변수(`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`)로 클라이언트 생성.
- 인증: `AuthProvider`(세션 컨텍스트) + 로그인/가입 화면. 세션 없으면 앱 대신 로그인 표시, 로그아웃은 설정에.
- 데이터 계층: `db.ts`(Dexie)를 **Supabase 쿼리로 교체**하되 함수 시그니처는 최대한 유지해 화면 수정 최소화. id 타입 `number → string(uuid)`로 변경(앱 전반 반영).
- 훅: `useLiveData`의 `dexie-react-hooks/useLiveQuery` → Supabase **fetch + Realtime 구독** 기반 훅으로 교체(현재 가계부로 필터).
- "현재 가계부 선택"은 기기별 UI 상태이므로 **localStorage**에 유지(동기화 대상 아님). 기존 `settings` 테이블 개념은 제거.
- 오프라인: 네트워크 필요(캐싱은 범위 밖).
- 로딩/에러 상태: 최소한의 로딩 표시와 실패 시 알림.

## 삭제/보류되는 것
- Dexie(`dexie`, `dexie-react-hooks`) 및 IndexedDB 마이그레이션 로직 제거.
- 백업/불러오기(JSON): 클라우드로 가면 성격이 달라짐 → 이번 단계에서는 **일단 숨김/보류**(추후 서버 export로 재설계).

## 배포/설정 (사용자 몫 + 안내)
1. 사용자가 Supabase 프로젝트 생성(계정/프로젝트 생성은 사용자가). Email confirm 끄기.
2. 제공하는 SQL(스키마 + RLS 정책)을 SQL Editor에 붙여 실행.
3. Project URL + anon key를 `.env`(`VITE_...`)에 넣기. `.env.example` 제공, `.env`는 gitignore.
4. GitHub Actions 배포 시 두 값을 repo secrets로 등록(빌드 env).
- anon key는 클라이언트 공개용이라 노출돼도 되지만 RLS가 보안의 핵심 → 정책 검증 필수.

## 테스트/검증
- 유닛(순수 로직 categorizer/parser/billing/format/aggregate)은 유지.
- 데이터 계층은 Supabase 의존이라 유닛 대신 **실기기/2기기 수동 검증**: 가입→로그인→PC와 폰에서 같은 데이터 확인, 로그아웃/재로그인, RLS로 타 계정 데이터 격리 확인.

## 완료 기준 (1단계)
- 아이디/비번으로 가입·로그인·로그아웃 동작
- 가계부/거래/카테고리/카드/수입항목/멤버 CRUD가 Supabase에 저장되고 다른 기기에서 즉시 보임
- 남의 데이터는 RLS로 접근 불가
- 기존 기능(입력 시트, 캘린더, 카드 정산 등) 회귀 없음

## 2단계 예고 (이번 범위 아님)
`ledger_members`(가계부↔계정 + 가계부별 별명 + 역할), 초대 코드/링크, RLS를 멤버 기반으로 확장, 거래의 "나"/참여자를 계정 멤버와 정합.
