# Capacitor 기반 + iOS 공유로 텍스트 받아 빠른입력 시트에 넣기

- 작성일: 2026-07-22
- 브랜치: `claude/v3-supabase`
- 상태: 설계 확정 (구현 계획 작성 전)

## 배경 / 목표

현재 앱은 React + Vite + Supabase 웹앱이며, `vite-plugin-pwa`로 PWA까지 구성되어 있다.
목표는 이 웹앱을 **Capacitor로 감싼 iOS 앱**으로 만들고, 지출/수입을 더 빠르게 입력하기 위한
첫 진입점으로 **공유 시트(Share) 연동**을 완성하는 것이다.

다른 앱(메모, 메시지 등)에서 텍스트를 선택해 **"간편가계부로 공유"** 하면, 그 텍스트가
기존 `QuickAddSheet` 입력창에 담긴 채로 앱이 열린다.

이번 스펙의 목표는 **"공유 배관이 끝까지 통하는 것"** 이다. 공유된 텍스트의 자동 파싱·자동채움
(금액/상점/카드/카테고리 자동 정리)은 이번 범위가 아니며, 다음 스펙에서 다룬다.

## 왜 이 방향인가 (결정 기록)

- **간편 입력의 진입점**으로 여러 후보(위젯, 음성, 잠금화면, 문자 자동인식)를 검토했고,
  가장 원했던 것은 **카드 결제 문자 자동 인식**이었다.
- 그러나 **문자(SMS) 자동 읽기**와 **알림(NotificationListener) 자동 읽기**는 Google Play의
  제한된 권한 정책상 **공개 배포 시 문제**가 된다. "공개해도 문제없는 것만 남긴다"는 기준에 따라
  두 방식 모두 **완전히 제외**했다.
- 대신 결제 문자 파싱의 가치는 유지하되 트리거만 "앱이 백그라운드로 읽기" → **"사용자가 직접 공유"**
  로 바꾼다. 이는 제한 권한을 쓰지 않아 **스토어 안전**하고, **iOS에서도 동작**한다.
- 래핑 기술은 Capacitor / Tauri v2 / Cordova / React Native(Expo) / 직접 Swift를 비교한 뒤
  **Capacitor**로 확정했다. 근거:
  - 기존 웹 UI를 **재작성 없이 그대로** 재사용.
  - **iOS Share Extension** 경로가 가장 정리되어 있음(`@capacitor-community/send-intent`).
  - 성숙도·보안패치·커뮤니티가 안정적. WebView 방식이라 폼/목록 위주인 이 앱엔 성능 이슈 없음.
  - Tauri는 모바일이 신생이라 하필 첫 목표인 iOS 공유가 가장 약함. RN은 UI 전면 재작성 비용이 큼.

## 범위 (In Scope)

전부 공개-안전(제한 권한 미사용).

1. **Capacitor 기반 세팅**
   - 기존 Vite 빌드 산출물(`dist`)을 감싸는 iOS 셸 구성.
   - `capacitor.config.ts`(webDir=`dist`) 추가, 필요한 Capacitor 패키지 설치.
   - 기존 웹앱이 iOS WebView 안에서 **기능 저하 없이** 동작하는지 검증.
   - (안드로이드 프로젝트 스캐폴드는 함께 생성될 수 있으나, 이번 스펙의 검증 대상은 iOS.)

2. **iOS Share Extension**
   - `text/plain` 공유 대상으로 등록하는 Share Extension 타깃 추가.
   - App Group + custom URL scheme으로 공유된 텍스트를 본체 앱에 전달.
   - `@capacitor-community/send-intent`(또는 동등한 방법)으로 JS에서 공유 텍스트 수신.

3. **공유 라우팅**
   - 앱 레벨에서 공유 텍스트 수신을 감지하는 로직 추가.
   - 수신 시 `QuickAddSheet`를 열고, 받은 텍스트를 **원문 그대로** 입력창에 미리 넣는다.
   - 기존 자연어 파서(`parseExpense`)가 그 위에서 동작한다(카드 문자 형식은 아직 깔끔히 잡히지
     않을 수 있음 — 자동채움은 다음 스펙).
   - 기본 탭은 기존과 동일하게 "지출".
   - 앱이 이미 열려 있으면 포그라운드로 올린 뒤 시트를 연다.

4. **플랫폼 게이팅**
   - 공유 수신 로직은 네이티브(iOS)에서만 활성화. 웹/PWA 빌드에는 영향 없음.
   - 기존 웹 빌드와 테스트(`npm test`)가 그대로 통과해야 한다.

## 범위 밖 (Out of Scope — 다음 스펙)

- `paymentParser`를 통한 자동채움(금액/상점/카드/카테고리 자동 정리 및 카드 매핑 기억).
- **안드로이드** Share Extension (iOS를 먼저 완성한 뒤 진행).
- 문자(SMS)/알림(Notification) 자동 읽기 — 공개 배포 위험으로 **영구 제외**.
- 위젯(이번 달 남은 예산 / 오늘 지출 표시).
- Siri / Google Assistant 음성 입력, 앱 아이콘 바로가기, 영수증 사진 OCR.

## 아키텍처 / 데이터 흐름

```
[다른 앱에서 텍스트 선택 → 공유 → 간편가계부]
        │
        ▼
[iOS Share Extension]  text/plain 수신
        │  App Group + URL scheme으로 전달
        ▼
[본체 앱 (WebView)]
   send-intent로 공유 텍스트 수신
        │
        ▼
   앱 레벨 리스너 → QuickAddSheet 열기(입력창에 원문 미리 채움)
        │
        ▼
   사용자가 확인/수정 → 기존 addTransaction() → Supabase (공유 장부 반영)
```

- **새 저장소 불필요**: 공유는 사용자가 한 건씩 직접 하므로 공유 순간 앱이 열린다. 대기 큐/새
  Supabase 테이블 없이 곧바로 미리채운 시트를 띄운다(YAGNI).
- 저장 경로는 기존 `addTransaction`을 그대로 사용한다.

## 구성 요소 (변경/추가)

- **신규**: `capacitor.config.ts`, iOS 네이티브 프로젝트(`ios/`), Share Extension 타깃.
- **신규 의존성**: `@capacitor/core`, `@capacitor/cli`, `@capacitor/ios`,
  `@capacitor-community/send-intent`.
- **변경(최소)**: `QuickAddSheet`에 초기 텍스트를 받는 prop 추가(기존 로직 재사용).
  앱 레벨(예: `App.tsx`)에 공유 텍스트 수신 → 시트 오픈 이펙트 추가.
- **영향 없음**: 기존 웹/PWA 빌드, Supabase 연동, 나머지 화면.

## 엣지 케이스 / 에러 처리

- **결제와 무관한 텍스트 공유**: 원문을 입력창에 넣은 채 시트를 연다. 크래시 없이 수동 편집 가능.
- **아주 긴 텍스트(전체 카드 문자 등)**: 입력창에 원문 그대로 들어간다(정리는 다음 스펙). 이번
  스펙에서는 "배관이 통한다"까지가 목표.
- **앱이 이미 실행 중**: 포그라운드로 전환 후 시트 오픈.
- **빈 문자열/취소 공유**: 무시하고 아무 동작 안 함.

## 테스트 전략

- 기존 웹 테스트(Vitest)가 계속 통과해야 한다.
- 공유 텍스트 → 시트 오픈 라우팅의 순수 로직(텍스트를 시트 초기값으로 매핑)은 유닛 테스트 가능.
- iOS Share Extension 실동작은 실기기/시뮬레이터에서 수동 검증(성공 기준 참고).

## 성공 기준

- `npm run build` → `npx cap sync` → Xcode에서 iOS 시뮬레이터/기기 실행 성공.
- 기존 앱 기능이 iOS 셸 안에서 정상 동작.
- 메모/메시지 등에서 텍스트 선택 → 공유 → 간편가계부 선택 → 앱이 열리고 그 텍스트가
  `QuickAddSheet` 입력창에 보인다.
- 웹 빌드 영향 없음, `npm test` 통과.

## 보안 / 컴플라이언스 전제

- 개인/가족용이면서 **공개(App Store/Play) 가능** 기준 — 제한 권한을 쓰지 않는다.
- 이 앱의 데이터 보호 핵심은 래핑 기술이 아니라 **Supabase RLS(행 수준 보안)** 이다.
  구현 전/중에 모든 테이블 RLS가 올바른지 별도 점검을 권장한다.
- 시크릿 관리: `.env`는 `.gitignore`로 추적 제외됨(확인 완료). `VITE_SUPABASE_ANON_KEY`는
  클라이언트 공개용 키이며 RLS로 보호된다. `service_role` 키는 코드/저장소에 없다.
- WebView에는 로컬 번들(`dist`)과 Supabase(HTTPS)만 로드하며, 신뢰할 수 없는 원격 페이지는
  로드하지 않는다.

## 결정 필요 (기본값 사용, 이후 변경 가능)

- Bundle ID: `com.simplebudget.app` (기본값)
- URL scheme: `simplebudget://` (기본값)
- App 표시 이름: "간편가계부" (기본값)
