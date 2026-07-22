# iOS 홈 위젯 — "지출 추가" 빠른 입력 (미니멀 화이트)

- 작성일: 2026-07-23
- 브랜치: `claude/v3-supabase`
- 상태: 설계 확정 (구현 계획 작성 전)
- 선행: `2026-07-22-capacitor-ios-share-design.md` (Capacitor iOS 셸 + `simplebudget://` URL scheme + 딥링크 훅이 이미 있음)

## 배경 / 목표

이 앱의 핵심 가치는 **입력 마찰 줄이기**다. 홈 화면에서 앱을 열지 않고도 지출 기록을
시작할 수 있도록, **탭하면 곧바로 지출 입력 시트가 열리는 iOS 홈 위젯**을 만든다.

위젯은 **아무 정보도 표시하지 않는다** — 잔액·지출액 같은 민감 정보를 홈 화면에 노출하지
않기 위함이다. 위젯은 순수한 "빠른 입력 진입점"이다.

## 왜 이 디자인인가 (결정 기록)

- 정보 표시 위젯(남은 예산/오늘 지출)은 **프라이버시 문제**(남이 폰을 보면 재정 노출)로 제외.
- 수입 추가 버튼은 **빈도가 낮아**(급여·용돈 정도) 위젯 공간을 줄 가치가 없어 제외. 수입은 앱에서 입력.
- 카테고리 퀵칩(식비/교통/카페)은 유용하지만 **카테고리 프리필이 필요해 구현 부담**이 있어 이번 범위 밖(나중).
- 시각 디자인은 **미니멀 화이트**로 확정: 흰 배경 + 은은한 파란 원 안의 `+` + "지출 추가" 라벨.
  홈 화면 다른 아이콘과 톤이 자연스럽게 어우러진다.

## 범위 (In Scope)

1. **iOS Widget Extension (WidgetKit / SwiftUI)**
   - small 크기(2x2) 하나.
   - 흰 배경, 연속 곡률(둥근 모서리), 중앙에 브랜드 블루(`#378ADD`) 원 + 흰색 `+`(SF Symbol `plus`),
     그 아래 "지출 추가" 라벨.
   - **정적 위젯**: 단일 타임라인 엔트리, 표시할 데이터 없음. 네트워크·App Group 불필요.
   - 위젯 전체가 하나의 탭 타깃: `.widgetURL(URL(string: "simplebudget://add"))`.

2. **앱(웹/TS) 딥링크 처리 확장**
   - 기존 딥링크 훅(`useShareIntake`)이 공유(`simplebudget://?title=...`)만 처리하는데,
     **`simplebudget://add`** 를 인식해 **빈 지출 시트 열기**를 추가한다.
   - 훅 반환값 의미 변경: `string | null` — `null`이면 아무 동작 없음, `""`(빈 문자열) 또는
     텍스트면 시트 오픈(그 값이 `initialText`). `App.tsx`는 `null이 아닐 때` 시트를 연다.
   - `simplebudget://add` → `""`(빈 지출 시트). 공유 → 파싱 텍스트. 즉 위젯 탭 = 원격 `+` 버튼.

## 범위 밖 (Out of Scope — 나중)

- 수입 추가, 카테고리 퀵칩, 정보 표시(잔액/지출액), 장부명 헤더.
- medium/large 위젯 크기, 안드로이드 위젯.
- iOS 17+ 인터랙티브 위젯(App Intents로 앱 안 열고 처리) — 어차피 금액 입력엔 앱이 필요하므로 불필요.

## 아키텍처 / 데이터 흐름

```
[홈 위젯: 흰 카드 · 파란 + · "지출 추가"]
   │  탭 (위젯 전체가 .widgetURL)
   ▼
simplebudget://add
   │  Capacitor 기본 openURL → @capacitor/app appUrlOpen
   ▼
[앱] 딥링크 훅이 "add" 인식 → 빈 지출 시트 열기 신호
   ▼
QuickAddSheet 열림 (지출 탭, 빈 입력)  = 하단 + 버튼과 동일
```

- 위젯은 데이터를 읽지도 표시하지도 않는다 → App Group·스냅샷·타임라인 데이터 전부 불필요.
- 콜드/웜 양쪽 딥링크 경로는 공유 기능에서 이미 검증됨(`getLaunchUrl` + `appUrlOpen`).

## 구성 요소 (변경/추가)

- **신규(네이티브)**: iOS Widget Extension 타깃(`ExpenseWidget` 등), SwiftUI 뷰 + 정적 `TimelineProvider`.
- **변경(웹/TS)**:
  - `src/lib/shareIntake.ts` — URL → 의도 매핑 순수 함수 추가/확장(예: `parseIntent(url): string | null`).
    `simplebudget://add` → `""`, 공유(`?title=`) → 텍스트, 그 외 → `null`.
  - `src/hooks/useShareIntake.ts` — 위 함수를 사용해 `add`와 공유를 모두 처리, `string | null` 반환.
  - `src/App.tsx` — `null이 아닐 때` 시트 오픈(현재는 truthy 텍스트일 때만).
- **영향 없음**: 웹/PWA 빌드, 기존 공유 동작, 나머지 화면.

## 시각 스펙 (위젯)

- 배경: 흰색. 모서리: 시스템 위젯 기본 연속 곡률.
- 중앙 원: 지름 ~54pt, 브랜드 블루(`#378ADD`; 원하면 `#4A9AE8→#2F82D8` 세로 그라데이션),
  안에 흰색 `plus` SF Symbol.
- 라벨: "지출 추가", 굵기 semibold, 진한 남색 계열(`#1C2B3A`), 원 아래.
- iOS가 위젯 하단에 표시하는 이름: "간편가계부"(앱 표시명).

## 엣지 케이스 / 에러 처리

- 앱이 이미 실행 중(웜): `appUrlOpen`으로 즉시 시트 오픈.
- 콜드 스타트: `getLaunchUrl`로 처리.
- 알 수 없는 딥링크: `parseIntent`가 `null` 반환 → 무시.
- 위젯은 상태가 없으므로 렌더 실패 요소 없음(정적).

## 테스트 전략

- **순수 함수** `parseIntent(url)` Vitest 유닛 테스트:
  - `"simplebudget://add"` → `""`
  - `"simplebudget://?title=%ED%83%9D%EC%8B%9C%208%EC%B2%9C"` → `"택시 8천"`
  - `"simplebudget://"`(빈/미인식) → `null`
- 기존 웹 테스트 전부 통과 유지.
- 위젯 실동작: 시뮬레이터에 위젯 추가 → 탭 → 빈 지출 시트 오픈 수동 확인.
  딥링크 자체는 `xcrun simctl openurl booted "simplebudget://add"` 로 사전 검증 가능.

## 성공 기준

- iOS 홈 화면에 위젯 추가 가능("간편가계부" 위젯 목록에 노출).
- 위젯 탭 → 앱이 열리며 `QuickAddSheet`가 **지출 탭·빈 입력**으로 열림.
- `xcrun simctl openurl "simplebudget://add"` 로도 동일 동작(콜드/웜 모두).
- 웹 빌드 영향 없음, `npm test` 통과.

## 보안 / 프라이버시

- 위젯은 어떤 데이터도 읽거나 표시하지 않는다 → 재정 정보 노출 없음.
- 제한 권한 미사용 → 스토어 안전.
