# v2-F: 내역 수정 · 캘린더 부호 · PWA 설치 · 카테고리 아이콘 · 자동규칙 정리

날짜: 2026-07-21

사용자 요청 6건을 하나의 작업 묶음으로 처리한다.

## #1 내역 전체 수정 (QuickAddSheet 재사용)

- `QuickAddSheet`에 `editTx?: Transaction` prop 추가.
  - 있으면: kind, 입력 텍스트(`rawText`), 날짜, 카테고리(override), 카드, 참여자(`includesMe` + `participantMemberIds`)를 프리필.
  - 저장 시 `addTransaction` 대신 `updateTransaction(editTx.id, patch)` 호출.
- `Transactions.tsx`: 인라인 카테고리 `select` 제거 → 각 행에 수정(연필) 버튼, 탭 시 수정 시트. 삭제 버튼 유지.
- `Calendar.tsx`: 상세 리스트 항목 탭 시 동일 수정 시트 오픈.
- 버그 수정: 저장 시 `includesMe: true` 하드코딩을 상태값 반영으로 변경(지출만; 수입은 항상 true·참여자 없음 규칙 유지).

## #2 캘린더 지출 `-` 표시

- `Calendar.tsx` 날짜 칸: 지출 `-{abbrevKRW(expense)}` (빨강 유지).
- 상세 리스트: 지출 금액 앞 `-`. 수입은 기존 `+` 유지.

## #3 백업/불러오기 — 유지 + 안전장치

- 데이터가 IndexedDB에만 존재 → 유일한 이전/복구 수단이므로 유지.
- `Settings.upload`에 `confirm()` 경고 추가(전체 덮어쓰기 경고).

## #4 PWA 설치 + 모바일 버그 수정

- 설치: 소스 로고 SVG(지갑/₩) → `@vite-pwa/assets-generator`로 아이콘 PNG 생성(192/512/maskable + apple-touch 180). `vite.config.ts` 매니페스트 `icons` 채움. `index.html`에 apple 메타 태그.
- 모바일 CSS(`index.css`):
  - `input, select, textarea { font-size: 16px }` — iOS 포커스 확대 방지(현재 15px 이하가 원인).
  - `touch-action: manipulation` — 더블탭 확대/300ms 딜레이 제거.
  - `html, body { overflow-x: hidden }`, `min-height: 100dvh` — 좌우 스크롤/점프 완화.
  - 뷰포트 메타 보강.
- 배포: 실제 설치는 HTTPS 필수. `npm run build` → `dist/`를 무료 정적 호스팅(Netlify 드롭 / GitHub Pages)에 올리는 단계 안내(배포 자체는 사용자 몫).

## #5 카테고리 아이콘 선택

- `Categories.tsx`의 `prompt()` 추가/수정 → 편집 시트(이름 입력 + 아이콘 그리드) 컴포넌트로 교체.
- 큐레이션된 Tabler 아이콘 그리드(~30개)에서 선택.
- `db.updateCategory(id, {name, icon})` 추가: 이름 변경 시 기존 `renameCategory` 연쇄(tx/rules) 로직 재사용, 아이콘은 단순 갱신.
- 색상 선택은 범위 밖(제외).

## #6 자동 분류 규칙

- 자동 추가 제거: `QuickAddSheet.save`와 `Transactions.changeCategory`의 `addUserRule` 호출 삭제.
- 기본값 축소: `DEFAULT_RULES` = 점심→식비, 저녁→식비, 배달→식비, 편의점→편의점/마트, 택시→교통, 지하철→교통, 버스→교통 (7개).
- 기존 정리: DB `version(6)` 마이그레이션 → `rules` 전체 삭제 후 새 7개 시드.

## 테스트

- `categorizer.test`: 새 7개 기본 규칙 반영.
- `db.test`: v6 마이그레이션(rules 초기화), `updateCategory` 동작.
- 기존 테스트 회귀 없음 확인.
