# iOS 홈 위젯(지출 추가 빠른입력) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** iOS 홈 화면에 "지출 추가" 위젯을 추가하고, 탭하면 `simplebudget://add` 딥링크로 앱이 열리며 빈 지출 입력 시트가 뜨게 한다.

**Architecture:** 위젯은 데이터를 표시하지 않는 정적 WidgetKit/SwiftUI 위젯으로, 전체가 `.widgetURL(simplebudget://add)` 탭 타깃이다. 앱은 기존 딥링크 훅(`useShareIntake`)을 확장해 URL→의도 매핑을 순수 함수 `parseIntent`로 분리하고, `add` 액션이면 빈 지출 시트를 연다. 공유(share) 딥링크 처리와 코드 경로를 공유한다.

**Tech Stack:** React 18, Vite 5, TypeScript, Vitest, Capacitor 8(`@capacitor/app`), WidgetKit/SwiftUI(iOS 17+ `containerBackground`).

**전제:** Node 22(`.nvmrc`=22). iOS는 Mac + Xcode. `npm run build`는 `BASE_PATH` 미설정(base `/`). 이미 `simplebudget://` URL scheme과 `@capacitor/app` 딥링크 처리가 존재(선행 스펙: `2026-07-22-capacitor-ios-share-design.md`).

---

## File Structure

- **Modify** `src/lib/shareIntake.ts` — URL→의도 매핑 순수 함수 `parseIntent(url): string | null` 추가. (`add`→`""`, 공유→텍스트, 그 외→`null`.) 기존 `normalizeSharedText` 유지.
- **Modify** `src/lib/shareIntake.test.ts` — `parseIntent` 유닛 테스트 추가.
- **Modify** `src/hooks/useShareIntake.ts` — 자체 URL 파싱(`extractSharedText`/`decode`)을 제거하고 `parseIntent` 사용. 반환 의미: `null`=무동작, `""`/텍스트=시트 오픈.
- **Modify** `src/App.tsx` — 시트 오픈 조건을 `share.sharedText !== null`로 변경(빈 문자열도 오픈).
- **Create (네이티브)** `ios/App/ExpenseWidget/` — Widget Extension 타깃(SwiftUI 위젯 + 정적 TimelineProvider). Xcode GUI로 생성.

---

## Task 1: parseIntent 순수 함수 (URL → 의도)

딥링크 URL을 "무엇을 할지"로 변환하는 순수 함수. 위젯(`add`)과 공유(`?title=`)를 한 곳에서 판별한다. 순수 함수라 Vitest로 테스트한다.

**Files:**
- Modify: `src/lib/shareIntake.ts`
- Test: `src/lib/shareIntake.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성 (기존 파일에 describe 추가)**

`src/lib/shareIntake.test.ts` 상단 import에 `parseIntent`를 추가하고(같은 모듈), 파일 끝에 아래 describe를 추가한다.

import 줄을 다음으로 교체:

```ts
import { normalizeSharedText, parseIntent } from "./shareIntake";
```

파일 끝에 추가:

```ts
describe("parseIntent", () => {
  test("add 액션은 빈 문자열(빈 지출 시트)", () => {
    expect(parseIntent("simplebudget://add")).toBe("");
  });

  test("add에 title이 딸려오면 그 텍스트", () => {
    expect(parseIntent("simplebudget://add?title=%EC%BB%A4%ED%94%BC")).toBe("커피");
  });

  test("공유(title 쿼리)는 파싱된 텍스트", () => {
    expect(parseIntent("simplebudget://?title=%ED%83%9D%EC%8B%9C%208%EC%B2%9C")).toBe("택시 8천");
  });

  test("공유인데 텍스트가 없으면 null", () => {
    expect(parseIntent("simplebudget://?type=text%2Fplain")).toBeNull();
  });

  test("빈/미인식 URL은 null", () => {
    expect(parseIntent("simplebudget://")).toBeNull();
    expect(parseIntent("")).toBeNull();
    expect(parseIntent(undefined)).toBeNull();
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/lib/shareIntake.test.ts`
Expected: FAIL — `parseIntent`가 export되지 않아 import 에러/실패.

- [ ] **Step 3: 구현 (shareIntake.ts에 추가)**

`src/lib/shareIntake.ts`의 기존 `normalizeSharedText` 아래에 다음을 추가한다.

```ts
function decode(v: string | undefined): string {
  if (!v) return "";
  try { return decodeURIComponent(v); } catch { return v; }
}

// URL 쿼리에서 title(웹URL 공유면 url) 값을 꺼내 한 줄로 정규화. 없으면 "".
function queryText(rawUrl: string): string {
  const qIndex = rawUrl.indexOf("?");
  if (qIndex < 0) return "";
  const map: Record<string, string> = {};
  for (const pair of rawUrl.slice(qIndex + 1).split("&")) {
    const eq = pair.indexOf("=");
    if (eq < 0) continue;
    map[pair.slice(0, eq)] = pair.slice(eq + 1);
  }
  return normalizeSharedText(decode(map["title"] || map["url"] || ""));
}

// 딥링크 URL을 시트 열기 의도로 변환한다.
// - simplebudget://add        → "" (빈 지출 시트)
// - simplebudget://add?title= → 그 텍스트로 프리필
// - simplebudget://?title=... → 공유 텍스트(없으면 null)
// - 그 외/빈 값               → null (무동작)
export function parseIntent(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  if (rawUrl.startsWith("simplebudget://add")) {
    return queryText(rawUrl); // 쿼리 없으면 ""
  }
  if (rawUrl.includes("?")) {
    const t = queryText(rawUrl);
    return t !== "" ? t : null;
  }
  return null;
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npx vitest run src/lib/shareIntake.test.ts`
Expected: PASS (기존 normalizeSharedText 3개 + parseIntent 5개).

- [ ] **Step 5: 커밋**

```bash
git add src/lib/shareIntake.ts src/lib/shareIntake.test.ts
git commit -m "feat(widget): 딥링크 URL→의도 매핑 parseIntent (add/공유 통합)"
```

---

## Task 2: 훅·App 연결 (add 액션으로 빈 시트 열기)

`useShareIntake`가 `parseIntent`를 쓰도록 바꾸고, `add`(빈 문자열)도 시트를 열도록 오픈 조건을 `!== null`로 바꾼다.

**Files:**
- Modify: `src/hooks/useShareIntake.ts`
- Modify: `src/App.tsx`

- [ ] **Step 1: 훅을 parseIntent 사용으로 교체**

`src/hooks/useShareIntake.ts` 전체를 다음으로 교체한다(자체 파싱 제거, `parseIntent` 사용).

```ts
import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { parseIntent } from "../lib/shareIntake";

// 네이티브(iOS)에서만 동작. 딥링크(위젯 add / 공유)로 앱이 열리면 시트 오픈 값을 반환한다.
// 반환: null=무동작, ""=빈 지출 시트, "텍스트"=프리필. 웹에서는 항상 null (no-op).
export function useShareIntake() {
  const [sharedText, setSharedText] = useState<string | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;

    function apply(url: string | undefined) {
      const intent = parseIntent(url);
      if (!cancelled && intent !== null) setSharedText(intent);
    }

    App.getLaunchUrl().then((res) => apply(res?.url)).catch(() => {}); // 콜드 스타트
    const handlePromise = App.addListener("appUrlOpen", (event) => apply(event.url)); // 실행 중

    return () => { cancelled = true; handlePromise.then((h) => h.remove()); };
  }, []);

  return { sharedText, clear: () => setSharedText(null) };
}
```

- [ ] **Step 2: App.tsx 오픈 조건을 `!== null`로 변경**

`src/App.tsx`의 기존 줄:

```tsx
  useEffect(() => { if (share.sharedText) setSheetOpen(true); }, [share.sharedText]);
```

를 다음으로 교체(빈 문자열=add 액션도 시트를 열도록):

```tsx
  useEffect(() => { if (share.sharedText !== null) setSheetOpen(true); }, [share.sharedText]);
```

(렌더의 `initialText={share.sharedText ?? undefined}` 와 `key={share.sharedText ?? "manual"}` 는 그대로 둔다. `""`이면 initialText=""(빈 입력), key=""로 정상 동작.)

- [ ] **Step 3: 테스트·웹 빌드 확인**

Run:
```bash
npx vitest run
unset BASE_PATH && npm run build
```
Expected: 전체 테스트 PASS(기존 포함), 웹 빌드 성공(타입 에러 없음). 웹에선 훅이 no-op이라 동작 변화 없음. 공유 딥링크는 여전히 `parseIntent`로 텍스트를 반환하므로 기존 공유 기능도 유지.

- [ ] **Step 4: iOS 동기화 후 add 딥링크 수동 검증**

Run:
```bash
npx cap sync ios
npx cap open ios   # Xcode에서 App 타깃 Run (시뮬레이터)
```
앱이 뜬 뒤 터미널에서:
```bash
xcrun simctl openurl booted "simplebudget://add"
```
Expected(수동 확인): 앱이 열리며 `QuickAddSheet`가 **지출 탭·빈 입력**으로 뜬다. (하단 `+` 버튼과 동일.) 공유(`simplebudget://?title=...`)도 여전히 텍스트가 채워지는지 1회 확인.

- [ ] **Step 5: 커밋**

```bash
git add src/hooks/useShareIntake.ts src/App.tsx
git commit -m "feat(widget): add 딥링크로 빈 지출 시트 열기 (훅 parseIntent 연결)"
```

---

## Task 3: iOS Widget Extension (구성 작업 · 수동 검증)

홈 화면에 추가할 정적 위젯. Xcode GUI로 타깃을 만들고, SwiftUI 뷰를 아래 코드로 교체한다. App Group·데이터·네트워크 불필요.

**Files:**
- Create: `ios/App/ExpenseWidget/`(타깃), `ExpenseWidget.swift`
- Modify: `ios/App/App.xcodeproj/project.pbxproj`(타깃 연결, Xcode가 관리)

- [ ] **Step 1: Widget Extension 타깃 추가 (Xcode)**

`npx cap open ios` 후:
1. File ▸ New ▸ Target… → "Widget Extension" 선택 → Next.
2. Product Name: `ExpenseWidget`. "Include Live Activity"·"Include Configuration App Intent" **체크 해제**. Finish.
3. "Activate 'ExpenseWidget' scheme?" 뜨면 **Cancel**(App 스킴 유지).
4. ⚠️ 생성된 `ExpenseWidget` 타깃 ▸ General ▸ Minimum Deployments를 **App 타깃과 동일**하게 맞춘다.

Expected: `ios/App/ExpenseWidget/` 폴더와 `ExpenseWidget.swift`(및 Assets 등)가 생성됨.

- [ ] **Step 2: 위젯 코드 교체**

`ios/App/ExpenseWidget/ExpenseWidget.swift`의 위젯 정의부를 아래로 교체한다. (Xcode 템플릿이 만든 `Provider`/`EntryView`/`@main Widget`/`Bundle` 구조를 이 내용으로 대체. 파일에 `struct <name>_Previews`나 AppIntent 관련 코드가 있으면 삭제.)

```swift
import WidgetKit
import SwiftUI

struct ExpenseEntry: TimelineEntry {
    let date: Date
}

struct ExpenseProvider: TimelineProvider {
    func placeholder(in context: Context) -> ExpenseEntry {
        ExpenseEntry(date: Date())
    }
    func getSnapshot(in context: Context, completion: @escaping (ExpenseEntry) -> Void) {
        completion(ExpenseEntry(date: Date()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<ExpenseEntry>) -> Void) {
        completion(Timeline(entries: [ExpenseEntry(date: Date())], policy: .never))
    }
}

struct ExpenseWidgetEntryView: View {
    var body: some View {
        VStack(spacing: 10) {
            ZStack {
                Circle()
                    .fill(Color(red: 0.216, green: 0.541, blue: 0.867)) // #378ADD
                    .frame(width: 54, height: 54)
                Image(systemName: "plus")
                    .font(.system(size: 28, weight: .semibold))
                    .foregroundColor(.white)
            }
            Text("지출 추가")
                .font(.system(size: 16, weight: .semibold))
                .foregroundColor(Color(red: 0.11, green: 0.169, blue: 0.227)) // #1C2B3A
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .widgetURL(URL(string: "simplebudget://add"))
        .containerBackground(.white, for: .widget)
    }
}

@main
struct ExpenseWidget: Widget {
    let kind: String = "ExpenseWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: ExpenseProvider()) { _ in
            ExpenseWidgetEntryView()
        }
        .configurationDisplayName("지출 추가")
        .description("탭하면 바로 지출을 기록해요.")
        .supportedFamilies([.systemSmall])
    }
}
```

- [ ] **Step 3: 빌드 & 위젯 동작 수동 검증**

Xcode에서 App 타깃을 시뮬레이터에 Run(위젯 타깃도 함께 빌드됨).

Expected(수동 확인):
- 홈 화면 빈 곳 길게 눌러 위젯 갤러리 → "간편가계부"의 **지출 추가** 위젯이 목록에 보임 → small 추가.
- 위젯 모양: 흰 배경, 파란 원 + 흰 `+`, "지출 추가" 라벨.
- 위젯 탭 → 앱이 열리며 `QuickAddSheet`가 지출 탭·빈 입력으로 열림.
- (사전 확인용) `xcrun simctl openurl booted "simplebudget://add"` 로도 동일 동작.

- [ ] **Step 4: 커밋**

```bash
git add ios/App/ExpenseWidget ios/App/App.xcodeproj/project.pbxproj
git commit -m "feat(widget): iOS 지출 추가 홈 위젯 타깃 추가"
```

---

## 완료 기준 (스펙 대비)

- [ ] iOS 홈 화면에 "지출 추가" 위젯 추가 가능 (Task 3)
- [ ] 위젯 탭 → 앱이 지출 탭·빈 입력 시트로 열림 (Task 1·2·3)
- [ ] `simplebudget://add` 딥링크 콜드/웜 모두 동일 동작 (Task 2)
- [ ] 위젯은 어떤 데이터도 표시하지 않음(정적) — 프라이버시 안전 (Task 3)
- [ ] 기존 공유 기능·웹 빌드·테스트 영향 없음 (Task 1·2 Step 3)

## 범위 밖 (다음 계획)

- 수입 추가, 카테고리 퀵칩(식비/교통/카페), 정보 표시 위젯, medium/large 크기, 안드로이드 위젯.
