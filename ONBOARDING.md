# Simple Budget — 온보딩

모바일 우선 PWA 가계부 앱. 자연어로 지출을 빠르게 기록("스벅 5천")하고, 카드·공유 가계부(원장)·
카테고리 자동분류·구독 관리를 지원한다.

## 기술 스택

- **프론트엔드**: React 18 + TypeScript + Vite + Tailwind CSS
- **라우팅**: react-router-dom (`BrowserRouter`, base는 배포 경로 따름)
- **백엔드**: Supabase (Postgres + Auth + RLS + Realtime)
- **아이콘**: `@tabler/icons-webfont` (`<i className="ti ti-..." />`)
- **PWA**: `vite-plugin-pwa`
- **테스트**: Vitest + @testing-library/react (jsdom)

> 참고: `dexie` 의존성이 남아 있지만 **현재 코드에선 미사용**(v2의 로컬 저장소 잔재, v3에서 Supabase로 이전).

## ⚠️ 먼저 알아야 할 것 (자주 막히는 지점)

1. **Node 22가 필요하다.** 셸 기본 node가 16이면 Vite/Vitest가 `crypto.getRandomValues` 에러로 죽는다.
   nvm으로 실행하라:
   ```bash
   export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"   # 또는: nvm use 22
   ```
2. **Supabase 마이그레이션은 수동 적용이다.** `supabase/*.sql`을 Supabase 대시보드 SQL Editor에서
   직접 실행해야 한다(CLI 자동화 없음). 순서: `schema.sql` → `phase2-migration.sql` → 나머지 `phase2-*.sql`.
   새 테이블/컬럼을 추가하는 코드를 쓰면 대응 `.sql`도 만들고 적용해야 런타임이 동작한다.
3. **환경변수**: `.env`에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. `.env.example` 참고.

## 설치 & 실행

```bash
export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"
npm install
cp .env.example .env      # 값 채우기 (Supabase URL/anon key)
npm run dev               # http://localhost:5173
```

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm test` | Vitest (watch) — 단발 실행은 `npx vitest run` |
| `npm run build` | `tsc && vite build` (타입체크 포함) |
| `npm run preview` | 빌드 결과 미리보기 |

배포는 GitHub Pages. `BASE_PATH=/simple-budget/`로 빌드하며, 딥링크 404 방지를 위해
빌드 시 `index.html`을 `404.html`로 복사한다(`vite.config.ts`).

## 프로젝트 구조

```
src/
  screens/       화면 (Home, Transactions, Calendar, Cards, Settings,
                 Categories, CategorySummary, Subscriptions, Login, Onboarding, LedgerManage)
  components/    재사용 UI (Header, BottomNav, QuickAddSheet, TxEditSheet,
                 TxDetailSheet, ChipSelect, CommaInput, *EditSheet 등)
  lib/           비즈니스 로직 (순수 함수 위주 → 단위 테스트 대상)
    api.ts         Supabase CRUD
    supabase.ts    클라이언트
    auth.tsx       Auth 컨텍스트
    aggregate.ts   월 합계·카테고리별 집계 (monthlyTotal, categoryBreakdown, topCategories …)
    billing.ts     신용카드 청구 주기·결제일 알림
    parser.ts      자연어 입력 파싱 ("스벅 5천" → {amount, description})
    categorizer.ts 키워드 규칙 기반 자동 분류
    defaults.ts    기본 카테고리/규칙 시드
  hooks/useLiveData.ts   Supabase 실시간 구독 훅 (useTransactions, useCards, useSubscriptions …)
  types.ts       전역 타입
supabase/        schema.sql + phase2-*.sql (수동 적용 마이그레이션)
docs/superpowers/  spec-driven 개발 문서 (아래)
```

## 핵심 개념 & 컨벤션

- **원장(Ledger) = 공유 가계부.** 모든 데이터는 `ledgerId`로 스코프되고, RLS는 `is_ledger_member`로
  멤버만 접근 허용. 멤버 초대/역할(owner/member)은 Phase 2 기능.
- **입력 흐름**: 추가는 `QuickAddSheet`(자연어), 수정은 `TxEditSheet`(구조화 폼). 상세는
  `TxDetailSheet`(읽기 전용 → '수정' 시 TxEditSheet). 두 입력은 목적이 분리돼 있다.
- **투영(projection) 모델**: `고정 수입(IncomeSource)`과 `구독(Subscription)`은 **실제 거래를
  만들지 않는다.** 홈에 예상치로만 합산해 보여준다(구독은 `쓴 돈 + 구독 = 합계`로 구분 표시).
- **집계는 순수 함수로** `lib/aggregate.ts`에 두고 단위 테스트한다. UI 컴포넌트는 대개 테스트 없이
  타입체크+수동 확인(기존 패턴).
- **스타일**: Tailwind 유틸리티, accent 색은 CSS 변수 `var(--accent)`(#378add) / `var(--bg-accent)`.
- **전역 CSS 주의**: `index.css`에서 `overflow-x: clip`을 쓴다. `hidden`을 쓰면 `overflow-y`가
  `auto`로 강제돼 html·body가 이중 스크롤 컨테이너가 되고 모바일 스크롤이 깨진다.
- **파서 규칙**: 금액은 "마지막 숫자"로 인식한다(내용에 숫자가 섞여도 뒤의 가격이 금액). `만`/`천` 우선.

## 개발 워크플로 (spec-driven)

이 저장소는 superpowers 스킬로 **브레인스토밍 → 스펙 → 계획 → 실행** 흐름을 따른다:

- `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md` — 설계 스펙
- `docs/superpowers/plans/YYYY-MM-DD-<topic>.md` — 태스크 단위 구현 계획

새 기능은 스펙/계획 문서를 먼저 남기고 TDD(순수 로직)로 구현한다. 커밋 메시지는
`feat(v3-p2): ...` / `fix(v3-p2): ...` 형태의 국문 요약을 쓴다. 커밋에 Co-Authored-By는 넣지 않는다.

## 브랜치

- 현재 활성 작업: `claude/v3-supabase` (v3 = Supabase 백엔드 이전)
- 통합 대상: `main`
