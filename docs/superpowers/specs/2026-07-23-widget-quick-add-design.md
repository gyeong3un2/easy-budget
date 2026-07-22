# iOS 홈 위젯 — 장부별 "지출 추가" 빠른 입력

- 작성일: 2026-07-23 (개정: 장부 버튼형으로 재설계)
- 브랜치: `claude/v3-supabase`
- 상태: 설계 확정 (구현 계획 재작성 전)
- 선행: `2026-07-22-capacitor-ios-share-design.md` (Capacitor iOS 셸 + `simplebudget://` scheme + 딥링크 훅)

## 배경 / 목표

이 앱의 핵심 가치는 **입력 마찰 줄이기**다. 홈 화면에서 앱을 열지 않고도 지출 기록을
시작할 수 있는 위젯을 만든다. 단, 이 앱은 **여러 장부를 함께 쓰는 공유 가계부**이고(예: 내
개인 장부 + 오빠와 함께 쓰는 장부, 둘 다 자주 사용), 위젯으로 지출을 넣을 때 **어느 장부에
기록되는지**가 핵심 과제다.

위젯은 재정 숫자(잔액·지출액)를 **표시하지 않는다**(프라이버시). 대신 **장부별 버튼**을 두어,
넣을 장부를 바로 골라 지출 입력을 시작한다.

## 왜 이 디자인인가 (결정 기록)

- 정보 표시 위젯(남은 예산/오늘 지출)은 **프라이버시 문제**로 제외. 위젯엔 금액을 안 띄운다.
- 수입은 빈도가 낮아 제외(앱에서 입력). 카테고리 퀵칩도 이번 범위 밖.
- **"현재 장부 기본값" 방식(A/B)** 은 두 장부를 반반 쓰는 사용 패턴에선 기본값이 자주 틀려 약하다.
- **"탭할 때마다 장부 질문(D)"** 은 항상 정확하지만 매번 한 단계가 붙어 위젯의 '빠름'을 해친다.
- 그래서 **장부 버튼형 위젯**을 채택: 위젯에 장부별 버튼을 두고 **맞는 장부를 바로 탭**(추가 단계 0).
  넣을 장부가 곧 버튼이므로 항상 정확하고 빠르다.
- 장부명은 재정 숫자가 아니고 사용자가 만든 이름이라 홈 화면 노출 부담이 낮다 → 위젯에 표시 허용.
- 위젯이 장부 목록을 알아야 하므로 **App Group 데이터 공유가 필요**하다(초기 "정적 위젯" 방침에서 전환).
- **위젯에 보여줄 장부는 "전체 표시"로 시작**한다. 장부 수가 위젯 용량을 넘을 때만 상위 N개(최근
  사용순)로 자르고, 나머지는 시트의 장부 스위처가 커버한다. "위젯에 보여줄 장부를 사용자가 직접
  고르는" 설정은 이번 범위 밖(장부가 많아지면 그때 추가).
- **시트에도 장부 스위처(인라인 칩)** 를 둔다: 위젯에 없는 장부까지 포함해 시트에서 언제든 전환.
  위젯 버튼(빠른 접근)과 시트 칩(전체 목록)이 역할을 나눈다.

## 범위 (In Scope)

1. **iOS Widget Extension (WidgetKit / SwiftUI) — 장부 버튼형**
   - medium 크기. 흰 배경, 장부마다 한 행(버튼): 장부 색 원 + 흰 `+` + 장부명 + 작은 "지출 추가" 라벨.
   - **App Group의 장부 목록을 읽어** 렌더. 장부가 위젯 용량 이하면 전체, 초과하면 상위 N개(최근 사용순).
   - 각 버튼은 그 장부로의 딥링크: `.widgetURL(URL("simplebudget://add?ledger=<ledgerId>"))`.
   - 장부 목록이 비어 있으면(첫 실행·앱 미실행) "앱을 한 번 열어주세요" 안내 + `simplebudget://add` 링크.

2. **앱 → App Group에 장부 목록 공유**
   - 앱이 장부 목록(`id`, `name`, `color`, 정렬/최근순)을 App Group 공유 저장소에 기록한다.
     장부 로드/변경 시 갱신. iOS에서만 동작(웹/안드로이드는 no-op).
   - 기록 후 위젯 새로고침 트리거(`WidgetCenter.reloadAllTimelines`). 트리거가 없어도 위젯 타임라인
     주기 갱신으로 결국 반영(장부 목록은 자주 안 바뀌므로 지연 허용).

3. **딥링크 처리 확장 (`simplebudget://add?ledger=<id>`)**
   - `parseIntent`를 확장: URL에서 **의도 텍스트**와 **대상 장부 id**를 함께 해석.
   - `simplebudget://add?ledger=<id>` → 그 장부를 대상으로 빈 지출 시트.
   - `simplebudget://add` (id 없음) → 현재 장부(기존 동작 유지).
   - 공유(`?title=...`) → 기존대로 텍스트 프리필(대상은 현재 장부).

4. **QuickAddSheet — 대상 장부 prop + 인라인 장부 칩**
   - 시트가 **대상 장부 id**를 명시적으로 받는다(기본값: 현재 장부). 내부의 규칙/기본카드/저장이
     이 대상 장부를 쓰도록 한다(현재 `getCurrentLedgerId()` 사용 지점을 prop 기반으로 전환).
   - 시트 상단에 **전체 장부 칩 행**(가로 스크롤, 기존 `ChipSelect` 재사용). 현재 대상이 선택 상태.
     다른 칩을 탭하면 **시트의 대상 장부만** 바꾼다(전역 현재 장부는 건드리지 않아 홈 표시에 영향 없음).

## 범위 밖 (Out of Scope — 나중)

- 위젯에 보여줄 장부를 사용자가 직접 고르는 설정(전체 표시로 충분해질 때까지 보류).
- 수입 추가, 카테고리 퀵칩, 정보 표시(잔액/지출액), small/large 위젯 크기, 안드로이드 위젯.
- 위젯에서의 인앱 결제/설정 등.

## 아키텍처 / 데이터 흐름

```
[앱] 장부 목록 로드/변경
   │  id·name·color·순서를 App Group에 기록 + 위젯 새로고침
   ▼
[App Group 공유 저장소]  ← 위젯이 읽음
   ▲
[홈 위젯] 장부별 버튼 렌더 (전체 or 상위 N)
   │  버튼 탭: .widgetURL(simplebudget://add?ledger=<id>)
   ▼
simplebudget://add?ledger=<id>
   │  @capacitor/app appUrlOpen → parseIntent(url) → { text:"", ledgerId }
   ▼
[앱] QuickAddSheet 열기 (대상 장부 = ledgerId, 빈 입력)
   │  상단 장부 칩으로 시트 안에서 대상 전환 가능(전체 목록)
   ▼
addTransaction(ledgerId, ...) → Supabase
```

## 구성 요소 (변경/추가)

- **신규(네이티브)**: iOS Widget Extension(`ExpenseWidget`), SwiftUI 장부 버튼 리스트 뷰 +
  App Group UserDefaults에서 장부 목록 읽는 로더. App Group capability(앱+위젯 타깃).
- **신규(웹/TS)**: 앱 장부 목록을 App Group에 쓰는 브릿지(예: `@capacitor/preferences` group 설정 또는
  소형 커스텀 플러그인) + 위젯 리로드 트리거. 장부 훅에서 목록 변경 시 호출.
- **변경(웹/TS)**:
  - `src/lib/shareIntake.ts` — `parseIntent`가 `{ text, ledgerId }` 형태(또는 텍스트 + 별도 ledgerId
    추출)를 반환하도록 확장. `?ledger=` 파싱 추가.
  - `src/hooks/useShareIntake.ts` — ledgerId까지 반환.
  - `src/App.tsx` — 시트 오픈 시 대상 장부 전달.
  - `src/components/QuickAddSheet.tsx` — `ledgerId` prop(기본=현재 장부) + 상단 장부 칩 행 추가.
    내부 `getCurrentLedgerId()` 사용부를 prop 기반으로 전환.
- **영향 없음**: 웹/PWA 빌드(App Group·위젯은 네이티브 전용, 웹은 no-op), 기존 공유 동작.

## 시각 스펙 (위젯)

- medium 위젯. 흰 배경, 연속 곡률.
- 장부마다 한 행: 좌측 원(장부 색, 흰 `+`), 우측에 작은 "지출 추가" + 장부명(semibold).
- 장부 색은 `Card`처럼 tabler 색 키/앱 팔레트를 App Group으로 함께 전달해 위젯이 반영.
- 용량 초과 시 상위 N개만(최근 사용순). iOS가 하단에 앱 이름 "간편가계부" 표시.

## 엣지 케이스 / 에러 처리

- **장부 목록 비어 있음**(앱을 한 번도 안 열어 App Group이 빔): 위젯은 단일 "지출 추가"(현재/기본
  장부) 버튼 + 안내. 탭 → `simplebudget://add`.
- **`?ledger=<id>` 가 이미 없는/삭제된 장부**: 앱이 유효성 검사 후 없으면 현재 장부로 폴백.
- **장부가 위젯 용량 초과**: 상위 N개만 표시(잘림). 나머지는 시트 칩에서 선택.
- **웹/안드로이드**: 위젯·App Group 코드 no-op, 기존 동작 유지.

## 테스트 전략

- **순수 함수** `parseIntent(url)` Vitest:
  - `"simplebudget://add"` → `{ text: "", ledgerId: null }`
  - `"simplebudget://add?ledger=abc123"` → `{ text: "", ledgerId: "abc123" }`
  - `"simplebudget://add?ledger=abc&title=%EC%BB%A4%ED%94%BC"` → `{ text: "커피", ledgerId: "abc" }`
  - `"simplebudget://?title=%ED%83%9D%EC%8B%9C%208%EC%B2%9C"` → `{ text: "택시 8천", ledgerId: null }`
  - `"simplebudget://"` / `""` / `undefined` → `null`(무동작)
- QuickAddSheet 장부 칩: 대상 장부 prop이 입력창/저장 대상에 반영되는지 컴포넌트 테스트(기존 목킹 패턴).
- 기존 웹 테스트 전부 통과 유지.
- 위젯·App Group 실동작: 시뮬레이터 수동 — 위젯에 장부 버튼들이 뜨는지, 탭 시 그 장부로 시트가
  열리는지. 딥링크는 `xcrun simctl openurl "simplebudget://add?ledger=<id>"` 로 사전 검증.

## 성공 기준

- 홈 위젯에 **현재 장부들이 버튼으로** 표시된다(전체; 많으면 상위 N).
- 위젯의 특정 장부 버튼 탭 → 앱이 열리며 **그 장부 대상**의 빈 지출 시트가 뜬다.
- 시트 상단 칩으로 대상 장부를 그 자리에서 바꿀 수 있고(전체 목록), 저장이 바뀐 장부로 들어간다.
- `simplebudget://add?ledger=<id>` 딥링크 콜드/웜 모두 동일 동작.
- 웹 빌드 영향 없음, `npm test` 통과.

## 보안 / 프라이버시

- 위젯은 **재정 숫자를 표시하지 않는다**(장부명만). App Group엔 장부 id/name/color만 저장(거래 금액 없음).
- 제한 권한 미사용 → 스토어 안전.

## 구현 현황 메모 (이 개정으로 달라지는 것)

- 이전 정적 단일버튼 설계로 이미 만든 것:
  - `parseIntent`(add/공유) + 훅 + `App.tsx` 오픈 조건(Task 1·2, 커밋됨) — **`?ledger=` 지원으로 확장 필요.**
  - iOS Widget Extension 타깃(정적 "지출 추가" 단일 버튼) — **장부 버튼형 + App Group으로 대체.**
- 따라서 구현 계획(`2026-07-23-widget-quick-add.md`)은 이 개정에 맞춰 다시 작성한다.
