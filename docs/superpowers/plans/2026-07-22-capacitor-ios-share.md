# Capacitor iOS 공유 연동 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기존 React/Vite 웹앱을 Capacitor로 감싼 iOS 앱으로 만들고, 다른 앱에서 텍스트를 "공유"하면 그 텍스트가 기존 `QuickAddSheet` 입력창에 담긴 채로 열리게 한다.

**Architecture:** 웹 UI는 그대로 두고 Capacitor WebView로 래핑한다. iOS Share Extension이 공유된 `text/plain`을 App Group + URL scheme으로 본체 앱에 넘기고, `send-intent` 플러그인으로 JS가 수신한다. 수신한 텍스트는 순수 함수로 한 줄로 정규화한 뒤 `QuickAddSheet`의 초기 입력값으로 주입한다. 파싱/자동채움은 이번 범위가 아니다.

**Tech Stack:** React 18, Vite 5, TypeScript, Vitest + @testing-library/react, Capacitor(`@capacitor/core`,`@capacitor/cli`,`@capacitor/ios`,`@capacitor/app`), `send-intent`(capacitor-community).

**전제:** Node 22 사용(`.nvmrc`=22). iOS 빌드는 Mac + Xcode 필요. `npm run build`는 `base`를 기본값 `/`로 두고 실행한다(Capacitor용). `BASE_PATH`는 설정하지 않는다.

---

## File Structure

- **Create** `src/lib/shareIntake.ts` — 공유 원문 텍스트를 한 줄로 정규화하는 순수 함수. 향후 `paymentParser`가 끼어들 seam.
- **Create** `src/lib/shareIntake.test.ts` — 위 순수 함수 유닛 테스트.
- **Modify** `src/components/QuickAddSheet.tsx` — `initialText?: string` prop 추가, `text` 초기값에 사용.
- **Create** `src/components/QuickAddSheet.test.tsx` — `initialText` 주입 시 입력창/파싱금액 표시 검증.
- **Create** `src/hooks/useShareIntake.ts` — 네이티브에서 `send-intent` 수신 → 정규화 텍스트 반환(웹은 no-op).
- **Modify** `src/App.tsx` — `useShareIntake` 연결, 공유 텍스트 도착 시 `QuickAddSheet`를 `initialText`와 함께 오픈.
- **Create** `capacitor.config.ts` — `cap init` 산출물(앱ID/이름/webDir).
- **Create** `ios/` — `cap add ios` 산출물(네이티브 프로젝트). Share Extension 타깃 포함.

---

## Task 1: 공유 텍스트 정규화 순수 함수

카드 결제 문자는 여러 줄이지만 `QuickAddSheet`의 입력은 한 줄짜리 `<input>`이다. 공유 원문을 한 줄로 정규화한다. 이 함수가 나중에 `paymentParser`를 끼울 지점이 된다.

**Files:**
- Create: `src/lib/shareIntake.ts`
- Test: `src/lib/shareIntake.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

`src/lib/shareIntake.test.ts`:

```ts
import { describe, test, expect } from "vitest";
import { normalizeSharedText } from "./shareIntake";

describe("normalizeSharedText", () => {
  test("undefined/null은 빈 문자열", () => {
    expect(normalizeSharedText(undefined)).toBe("");
    expect(normalizeSharedText(null)).toBe("");
  });

  test("앞뒤 공백 제거", () => {
    expect(normalizeSharedText("  택시 8천  ")).toBe("택시 8천");
  });

  test("여러 줄/연속 공백을 한 칸으로 접어 한 줄로", () => {
    const sms = "[Web발신]\nKB국민카드 승인\n5,000원 일시불\n스타벅스";
    expect(normalizeSharedText(sms)).toBe("[Web발신] KB국민카드 승인 5,000원 일시불 스타벅스");
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/lib/shareIntake.test.ts`
Expected: FAIL — `normalizeSharedText`를 찾을 수 없음(모듈 없음).

- [ ] **Step 3: 최소 구현**

`src/lib/shareIntake.ts`:

```ts
// 공유된 원문 텍스트를 한 줄 입력값으로 정규화한다.
// (QuickAddSheet의 입력은 한 줄 <input>이므로 개행/연속 공백을 한 칸으로 접는다.)
// 향후 결제 문자 파싱(paymentParser)이 이 자리에서 끼어들 예정.
export function normalizeSharedText(raw: string | null | undefined): string {
  return (raw ?? "").replace(/\s+/g, " ").trim();
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npx vitest run src/lib/shareIntake.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: 커밋**

```bash
git add src/lib/shareIntake.ts src/lib/shareIntake.test.ts
git commit -m "feat(share): 공유 텍스트 한 줄 정규화 함수"
```

---

## Task 2: QuickAddSheet에 initialText prop 추가

기존 시트의 `text` 상태 초기값을 외부에서 주입할 수 있게 한다. 다른 로직(파싱 표시/카테고리/저장)은 그대로 재사용된다.

**Files:**
- Modify: `src/components/QuickAddSheet.tsx`
- Test: `src/components/QuickAddSheet.test.tsx`

- [ ] **Step 1: 실패하는 테스트 작성**

`src/components/QuickAddSheet.test.tsx`:

```tsx
import { describe, test, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import QuickAddSheet from "./QuickAddSheet";

// QuickAddSheet가 의존하는 데이터 훅/ api를 가볍게 목킹 (Supabase 접근 차단)
vi.mock("../hooks/useLiveData", () => ({ useCategories: () => [{ name: "식비" }] }));
vi.mock("../hooks/useTxFormMeta", () => ({
  useTxFormMeta: () => ({ cards: [], members: [], myMemberId: undefined }),
}));
vi.mock("../lib/api", () => ({
  addTransaction: vi.fn(),
  getRules: vi.fn().mockResolvedValue([]),
  getCurrentLedgerId: () => "L1",
  getDefaultCard: vi.fn().mockResolvedValue(null),
  registerInstallment: vi.fn(),
}));

describe("QuickAddSheet initialText", () => {
  test("initialText가 입력창에 채워지고 파싱 금액이 표시된다", () => {
    render(<QuickAddSheet initialText="택시 8천" onClose={() => {}} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("택시 8천");
    expect(screen.getByText("8,000")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/components/QuickAddSheet.test.tsx`
Expected: FAIL — `initialText`가 무시되어 입력창 value가 `""`이고 "8,000"이 없음. (타입 에러가 나면 그것도 실패로 간주.)

- [ ] **Step 3: 최소 구현**

`src/components/QuickAddSheet.tsx`의 컴포넌트 시그니처 줄을 수정한다.

기존 (12번째 줄 부근):

```tsx
export default function QuickAddSheet({ onClose, initialDate }: { onClose: () => void; initialDate?: string }) {
```

변경:

```tsx
export default function QuickAddSheet({ onClose, initialDate, initialText }: { onClose: () => void; initialDate?: string; initialText?: string }) {
```

그리고 `text` 상태 초기값을 수정한다.

기존:

```tsx
  const [text, setText] = useState("");
```

변경:

```tsx
  const [text, setText] = useState(initialText ?? "");
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npx vitest run src/components/QuickAddSheet.test.tsx`
Expected: PASS (1 test).

- [ ] **Step 5: 전체 테스트/타입 확인 후 커밋**

Run: `npm test -- --run` (전체 Vitest)
Expected: 전부 PASS(기존 테스트 포함).

```bash
git add src/components/QuickAddSheet.tsx src/components/QuickAddSheet.test.tsx
git commit -m "feat(share): QuickAddSheet initialText prop 추가"
```

---

## Task 3: Capacitor 기반 세팅 + iOS 프로젝트 (구성 작업 · 수동 검증)

네이티브 iOS 셸을 만든다. Xcode 프로젝트 생성이라 유닛 테스트 대상은 아니며, 빌드/실행으로 검증한다.

**Files:**
- Create: `capacitor.config.ts`, `ios/`
- Modify: `package.json`(의존성)

- [ ] **Step 1: Capacitor 의존성 설치**

Node 22 사용 확인 후:

Run:
```bash
node -v          # v22.x 확인 (아니면 nvm use 22)
npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/app
```
Expected: 4개 패키지가 `dependencies`에 추가됨.

- [ ] **Step 2: Capacitor 초기화**

Run:
```bash
npx cap init "간편가계부" "com.simplebudget.app" --web-dir=dist
```
Expected: `capacitor.config.ts` 생성. 내용이 아래와 같은지 확인/수정:

```ts
import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.simplebudget.app",
  appName: "간편가계부",
  webDir: "dist",
};

export default config;
```

- [ ] **Step 3: 웹 빌드 (base는 반드시 `/`)**

Run:
```bash
unset BASE_PATH
npm run build
```
Expected: `dist/`가 생성되고 `dist/index.html`의 애셋 경로가 `/assets/...`(절대 `/` 기준)로 나옴. `/simple-budget/`가 붙으면 안 됨.

- [ ] **Step 4: iOS 플랫폼 추가 및 동기화**

Run:
```bash
npx cap add ios
npx cap sync ios
```
Expected: `ios/App/App.xcworkspace` 등 네이티브 프로젝트 생성, `dist`가 `ios`로 복사됨.

- [ ] **Step 5: Xcode에서 실행 (수동 검증)**

Run:
```bash
npx cap open ios
```
Xcode에서:
1. App 타깃 → Signing & Capabilities에서 팀 지정(시뮬레이터만 쓸 경우 생략 가능).
2. iOS 시뮬레이터 선택 후 Run(▶).

Expected(수동 확인):
- 앱이 실행되고 로그인 화면/홈이 뜬다.
- 하단 `+` 버튼으로 `QuickAddSheet`가 열리고, "스벅 5천" 입력 시 금액이 표시된다.
- 기존 웹앱 기능이 셸 안에서 정상 동작한다.

> 참고(게이팅): VitePWA의 서비스워커(`registerType: autoUpdate`)는 `capacitor://localhost`에서 등록이 no-op이거나 조용히 실패할 수 있으나 앱 동작에는 지장 없다. 문제가 관측되면 후속 작업에서 네이티브 빌드 시 PWA 등록을 비활성화한다(이번 범위 밖).

- [ ] **Step 6: 커밋**

`.gitignore`에 iOS 빌드 산출물이 들어가는지 확인(`ios/App/Pods`, `ios/App/build` 등은 제외). Capacitor가 넣어주는 `ios/.gitignore`를 신뢰하되, 없으면 추가한다.

```bash
git add capacitor.config.ts package.json package-lock.json ios .gitignore
git commit -m "feat(cap): Capacitor 기반 + iOS 프로젝트 추가"
```

---

## Task 4: iOS Share Extension + send-intent (구성 작업 · 수동 검증)

다른 앱에서 텍스트를 "간편가계부"로 공유할 수 있게 Share Extension을 추가하고, 공유 텍스트를 본체 앱에 전달한다.

**Files:**
- Modify: `package.json`(send-intent), `ios/`(Share Extension 타깃, Info.plist, ShareViewController.swift)

- [ ] **Step 1: send-intent 설치 및 동기화**

Run:
```bash
npm install send-intent
npx cap sync ios
```
Expected: `send-intent`가 `dependencies`에 추가되고 iOS Pods에 반영됨.

- [ ] **Step 2: App Group + URL scheme 설정 (Xcode)**

`npx cap open ios` 후:
1. **App 타깃** → Signing & Capabilities → `+ Capability` → **App Groups** 추가 → 그룹 `group.com.simplebudget.app` 생성/체크.
2. **App 타깃** → Info → URL Types → `+` → URL Schemes에 `simplebudget` 추가.

Expected: App 타깃의 entitlements에 App Group이, Info.plist에 URL scheme `simplebudget`이 등록됨.

- [ ] **Step 3: Share Extension 타깃 추가 (Xcode)**

File → New → Target → **Share Extension** 선택.
- Product Name: `ShareExtension`
- 완료 후 나타나는 "Activate scheme?"은 Cancel(호스트 앱 스킴 유지).
- **ShareExtension 타깃**에도 Signing & Capabilities → App Groups → 동일 그룹 `group.com.simplebudget.app` 체크.

Expected: `ios/App/ShareExtension/` 폴더와 `ShareViewController.swift`, `Info.plist`가 생성됨.

- [ ] **Step 4: Share Extension Info.plist에 텍스트 수신 규칙 설정**

`ios/App/ShareExtension/Info.plist`의 `NSExtension` → `NSExtensionAttributes` → `NSExtensionActivationRule`을 딕셔너리로 바꿔 텍스트/URL을 받도록 한다:

```xml
<key>NSExtension</key>
<dict>
  <key>NSExtensionAttributes</key>
  <dict>
    <key>NSExtensionActivationRule</key>
    <dict>
      <key>NSExtensionActivationSupportsText</key>
      <true/>
      <key>NSExtensionActivationSupportsWebURLWithMaxCount</key>
      <integer>1</integer>
    </dict>
  </dict>
  <key>NSExtensionPointIdentifier</key>
  <string>com.apple.share-services</string>
  <key>NSExtensionPrincipalClass</key>
  <string>$(PRODUCT_MODULE_NAME).ShareViewController</string>
</dict>
```

- [ ] **Step 5: ShareViewController.swift 교체**

`ios/App/ShareExtension/ShareViewController.swift`를 아래로 교체한다. 공유된 텍스트를 App Group의 UserDefaults에 저장하고, `simplebudget://` scheme으로 호스트 앱을 연다. (`send-intent` 문서의 iOS 예시와 동일한 방식이며, 설치된 플러그인 버전의 README와 그룹/스킴 값이 일치하는지 확인할 것.)

```swift
import UIKit
import Social
import MobileCoreServices
import UniformTypeIdentifiers

class ShareViewController: UIViewController {
  let appGroupId = "group.com.simplebudget.app"
  let urlScheme = "simplebudget"

  override func viewDidLoad() {
    super.viewDidLoad()
    guard let item = extensionContext?.inputItems.first as? NSExtensionItem,
          let provider = item.attachments?.first else {
      complete(); return
    }

    let textType = UTType.plainText.identifier
    let urlType = UTType.url.identifier

    if provider.hasItemConformingToTypeIdentifier(textType) {
      provider.loadItem(forTypeIdentifier: textType, options: nil) { [weak self] data, _ in
        self?.save(text: data as? String); self?.openHost()
      }
    } else if provider.hasItemConformingToTypeIdentifier(urlType) {
      provider.loadItem(forTypeIdentifier: urlType, options: nil) { [weak self] data, _ in
        self?.save(text: (data as? URL)?.absoluteString); self?.openHost()
      }
    } else {
      complete()
    }
  }

  private func save(text: String?) {
    guard let text = text,
          let defaults = UserDefaults(suiteName: appGroupId) else { return }
    defaults.set(text, forKey: "shareText")
    defaults.synchronize()
  }

  private func openHost() {
    let encoded = "" .addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
    let url = URL(string: "\(urlScheme)://shared?x=\(encoded)")!
    var responder: UIResponder? = self as UIResponder
    let selector = sel_registerName("openURL:")
    while let r = responder {
      if r.responds(to: selector) { r.perform(selector, with: url); break }
      responder = r.next
    }
    complete()
  }

  private func complete() {
    extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
  }
}
```

- [ ] **Step 6: 빌드 및 공유 노출 확인 (수동 검증)**

Run: `npx cap sync ios` 후 Xcode에서 App 타깃을 시뮬레이터/기기에 Run.

Expected(수동 확인):
- 기본 메모(Notes) 앱에서 텍스트 선택 → 공유 시트 → **간편가계부/ShareExtension**이 목록에 보인다.
- 탭하면 공유가 완료되고 호스트 앱(`simplebudget://`)이 열린다. (텍스트를 화면에 반영하는 것은 Task 5에서.)

- [ ] **Step 7: 커밋**

```bash
git add package.json package-lock.json ios
git commit -m "feat(share): iOS Share Extension + send-intent 연동"
```

---

## Task 5: 공유 수신 훅 + App 연결

수신한 공유 텍스트를 `QuickAddSheet`에 주입한다. 훅은 네이티브에서만 동작하고 웹은 no-op이라 기존 웹 빌드/테스트에 영향이 없다.

**Files:**
- Create: `src/hooks/useShareIntake.ts`
- Modify: `src/App.tsx`

- [ ] **Step 1: 공유 수신 훅 작성**

`src/hooks/useShareIntake.ts`:

```ts
import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { SendIntent } from "send-intent";
import { normalizeSharedText } from "../lib/shareIntake";

// 네이티브(iOS)에서만 동작. 공유로 앱이 열리면 공유 텍스트를 한 줄로 정규화해 반환한다.
// 웹에서는 항상 sharedText=null (no-op).
export function useShareIntake() {
  const [sharedText, setSharedText] = useState<string | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;

    async function check() {
      try {
        const result = await SendIntent.checkSendIntentReceived();
        const raw = (result?.title ?? (result as { url?: string })?.url ?? "") as string;
        let decoded = raw;
        try { decoded = decodeURIComponent(raw); } catch { /* raw 그대로 사용 */ }
        const text = normalizeSharedText(decoded);
        if (!cancelled && text) setSharedText(text);
      } catch {
        // 대기 중인 공유가 없으면 예외 → 무시
      }
    }

    check(); // cold start (공유로 앱이 처음 켜진 경우)
    const handle = App.addListener("appUrlOpen", () => { check(); }); // 실행 중 공유
    return () => { cancelled = true; handle.then((h) => h.remove()); };
  }, []);

  return { sharedText, clear: () => setSharedText(null) };
}
```

> 참고: `send-intent` 반환 필드(`title` vs `url`)와 인코딩은 설치된 플러그인 버전에 따라 다를 수 있다. 위 코드는 두 필드를 모두 시도하고 `decodeURIComponent`를 안전하게 감싼다. 실기기에서 실제 반환값을 로그로 확인해 맞춘다.

- [ ] **Step 2: App.tsx에 연결**

`src/App.tsx` 상단 import에 추가:

```tsx
import { useShareIntake } from "./hooks/useShareIntake";
```

컴포넌트 본문에서 기존 `const [sheetOpen, setSheetOpen] = useState(false);` 아래에 추가:

```tsx
  const share = useShareIntake();
  useEffect(() => { if (share.sharedText) setSheetOpen(true); }, [share.sharedText]);
```

기존 시트 렌더 줄:

```tsx
      {sheetOpen && <QuickAddSheet onClose={() => setSheetOpen(false)} />}
```

변경:

```tsx
      {sheetOpen && (
        <QuickAddSheet
          initialText={share.sharedText ?? undefined}
          onClose={() => { setSheetOpen(false); share.clear(); }}
        />
      )}
```

(주의: `useEffect`는 이미 `react`에서 import되어 있다. 없다면 import에 추가한다.)

- [ ] **Step 3: 웹 빌드/테스트 영향 없음 확인**

Run:
```bash
npm test -- --run
unset BASE_PATH && npm run build
```
Expected: 전체 테스트 PASS, 웹 빌드 성공(타입 에러 없음). 웹에서는 `useShareIntake`가 no-op이라 동작 변화 없음.

- [ ] **Step 4: 네이티브 동기화 후 공유 흐름 수동 검증**

Run:
```bash
npx cap sync ios
npx cap open ios   # Xcode에서 Run
```
Expected(수동 확인 — 성공 기준):
- 메모/메시지 등에서 텍스트 선택 → 공유 → 간편가계부 선택 → 앱이 열리고 `QuickAddSheet`가 뜨며 **입력창에 공유한 텍스트가 한 줄로 채워져** 있다.
- 결제와 무관한 짧은 텍스트도 그대로 입력창에 채워진다(크래시 없음).
- 하단 `+` 버튼으로 열 때는 입력창이 비어 있다(기존 동작 유지).

- [ ] **Step 5: 커밋**

```bash
git add src/hooks/useShareIntake.ts src/App.tsx
git commit -m "feat(share): 공유 텍스트 수신 훅 + QuickAddSheet 연결"
```

---

## 완료 기준 (스펙 대비)

- [ ] Capacitor로 iOS 셸이 빌드/실행되고 기존 앱이 정상 동작 (Task 3)
- [ ] iOS Share Extension이 공유 시트에 노출되고 텍스트를 본체 앱에 전달 (Task 4)
- [ ] 공유한 텍스트가 `QuickAddSheet` 입력창에 한 줄로 채워짐 (Task 1·2·5)
- [ ] 웹/PWA 빌드와 기존 테스트에 영향 없음 (Task 5 Step 3)
- [ ] 제한 권한(문자/알림 자동읽기) 미사용 — 스토어 안전 유지

## 범위 밖 (다음 계획)

- `paymentParser` 자동채움(금액/상점/카드/카테고리), 안드로이드 Share Extension, 위젯, Siri, OCR.
- `shareIntake.ts`가 향후 파서를 끼울 지점이다.

## 구현 후 변경 (실제와 계획의 차이)

- **Capacitor 8은 CocoaPods가 아니라 SPM**을 쓴다. `.xcworkspace` 없이 `App.xcodeproj`이며 `npx cap open ios`로 연다.
- **`send-intent` 플러그인을 제거하고 `@capacitor/app`의 `appUrlOpen`로 전환했다.** 이유: 앱 타깃에서 플러그인 네이티브 모듈(`import SendIntent`)이 SPM 구조상 직접 import되지 않아 `No such module 'SendIntent'` 발생. Share Extension이 여는 딥링크(`simplebudget://?title=...`)를 JS(`useShareIntake`)에서 직접 파싱하는 방식이 더 단순하고 의존성도 줄어 채택. AppDelegate 수정도 불필요(Capacitor 기본 openURL 처리로 충분).
- **App Group 불필요**: 텍스트 공유는 URL 쿼리로 전달되므로 앱 그룹/파일 컨테이너가 필요 없다.
- **iOS safe-area 대응 추가**: 네이티브 셸은 edge-to-edge라 상태바/홈 인디케이터에 콘텐츠가 가려져, 공통 `Header`/`BottomNav`/앱 루트에 `env(safe-area-inset-*)`를 적용했다.
- **검증**: `xcrun simctl openurl`로 콜드/웜 양쪽 딥링크 → 입력시트 자동채움 확인, Safari 공유 시트 → 익스텐션 → 앱 오픈 실기기(시뮬레이터) 확인.
