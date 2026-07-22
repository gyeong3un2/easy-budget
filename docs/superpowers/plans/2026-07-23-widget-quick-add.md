# iOS 장부 버튼형 "지출 추가" 위젯 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 홈 위젯에 장부별 "지출 추가" 버튼을 띄우고(전체 표시), 버튼 탭 → 그 장부 대상의 빈 지출 시트를 연다. 시트에서도 장부를 그 자리에서 바꿀 수 있다.

**Architecture:** 딥링크 `simplebudget://add?ledger=<id>`를 `parseIntent`가 `{ text, ledgerId }`로 해석하고, `QuickAddSheet`가 대상 장부(prop, 기본=현재 장부)를 받아 그 장부로 저장한다. 시트 상단 장부 칩으로 전환(전역 현재 장부는 안 바뀜). 위젯은 App Group으로 공유된 장부 목록을 읽어 버튼을 렌더한다.

**Tech Stack:** React 18, Vite 5, TypeScript, Vitest + @testing-library/react, Capacitor 8(`@capacitor/app`, `@capacitor/preferences`), WidgetKit/SwiftUI, App Group.

**전제:** Node 22. iOS는 Mac+Xcode. 선행: `simplebudget://` scheme + 딥링크 훅 존재. `parseIntent`/훅/`App.tsx`의 `simplebudget://add`(현재 장부) 기반은 이미 있음 — 이 계획에서 `?ledger=` 지원으로 확장. 이전 정적 단일버튼 위젯은 장부 버튼형으로 대체.

---

## Phase A — 앱에서 장부 지정/전환 (테스트·검증 가능, 위젯 없이도 동작)

## File Structure (Phase A)

- **Modify** `src/lib/shareIntake.ts` — `parseIntent`가 `{ text: string; ledgerId: string | null } | null` 반환하도록 변경(`?ledger=` 파싱 추가).
- **Modify** `src/lib/shareIntake.test.ts` — 새 반환 형태로 테스트 갱신.
- **Modify** `src/hooks/useShareIntake.ts` — `{ intent, clear }` 반환(`intent = { text, ledgerId } | null`).
- **Modify** `src/App.tsx` — `intent` 있으면 시트 오픈, `initialText`/`initialLedgerId` 전달.
- **Modify** `src/components/QuickAddSheet.tsx` — `initialLedgerId` prop + 상단 장부 칩 + 내부 장부 사용을 선택 장부 기준으로.
- **Modify** `src/components/QuickAddSheet.test.tsx` — 대상 장부로 저장되는지 테스트 추가.

---

### Task 1: parseIntent가 대상 장부까지 해석

**Files:**
- Modify: `src/lib/shareIntake.ts`
- Test: `src/lib/shareIntake.test.ts`

- [ ] **Step 1: 테스트를 새 반환 형태로 교체**

`src/lib/shareIntake.test.ts`의 `describe("parseIntent", ...)` 블록 전체를 아래로 교체한다.

```ts
describe("parseIntent", () => {
  test("add 액션(장부 없음)", () => {
    expect(parseIntent("simplebudget://add")).toEqual({ text: "", ledgerId: null });
  });

  test("add + ledger", () => {
    expect(parseIntent("simplebudget://add?ledger=abc123")).toEqual({ text: "", ledgerId: "abc123" });
  });

  test("add + ledger + title(프리필)", () => {
    expect(parseIntent("simplebudget://add?ledger=abc&title=%EC%BB%A4%ED%94%BC"))
      .toEqual({ text: "커피", ledgerId: "abc" });
  });

  test("공유(title)는 현재 장부(ledgerId null)", () => {
    expect(parseIntent("simplebudget://?title=%ED%83%9D%EC%8B%9C%208%EC%B2%9C"))
      .toEqual({ text: "택시 8천", ledgerId: null });
  });

  test("공유인데 텍스트 없으면 null", () => {
    expect(parseIntent("simplebudget://?type=text%2Fplain")).toBeNull();
  });

  test("빈/미인식 URL은 null", () => {
    expect(parseIntent("simplebudget://")).toBeNull();
    expect(parseIntent("")).toBeNull();
    expect(parseIntent(undefined)).toBeNull();
  });
});
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/lib/shareIntake.test.ts`
Expected: FAIL — 기존 `parseIntent`는 문자열/`null`을 반환하므로 `toEqual({...})` 불일치.

- [ ] **Step 3: parseIntent 구현 교체**

`src/lib/shareIntake.ts`의 기존 `parseIntent` 함수를 아래로 교체한다(`decode`, `queryText`는 그대로 두고, `queryParam` 추가).

기존 `queryText` 함수 바로 아래에 추가:

```ts
function queryParam(rawUrl: string, name: string): string | null {
  const qIndex = rawUrl.indexOf("?");
  if (qIndex < 0) return null;
  for (const pair of rawUrl.slice(qIndex + 1).split("&")) {
    const eq = pair.indexOf("=");
    if (eq < 0) continue;
    if (rawUrl.slice(qIndex + 1).length && pair.slice(0, eq) === name) {
      return decode(pair.slice(eq + 1)) || null;
    }
  }
  return null;
}
```

기존 `parseIntent` 전체를 교체:

```ts
export interface AddIntent {
  text: string;          // 프리필 텍스트("" = 빈 시트)
  ledgerId: string | null; // 대상 장부(null = 현재 장부)
}

// 딥링크 URL을 시트 열기 의도로 변환한다.
// - simplebudget://add[?ledger=<id>][&title=..] → { text, ledgerId }
// - simplebudget://?title=...                   → { text, ledgerId: null }(공유)
// - 그 외/빈 값                                  → null(무동작)
export function parseIntent(rawUrl: string | null | undefined): AddIntent | null {
  if (!rawUrl) return null;
  if (rawUrl.startsWith("simplebudget://add")) {
    return { text: queryText(rawUrl), ledgerId: queryParam(rawUrl, "ledger") };
  }
  if (rawUrl.includes("?")) {
    const t = queryText(rawUrl);
    return t !== "" ? { text: t, ledgerId: null } : null;
  }
  return null;
}
```

- [ ] **Step 4: 통과 확인**

Run: `npx vitest run src/lib/shareIntake.test.ts`
Expected: PASS (normalizeSharedText 3 + parseIntent 6).

- [ ] **Step 5: 커밋**

```bash
git add src/lib/shareIntake.ts src/lib/shareIntake.test.ts
git commit -m "feat(widget): parseIntent가 대상 장부(ledger)까지 해석"
```

---

### Task 2: 훅·App이 대상 장부를 전달

**Files:**
- Modify: `src/hooks/useShareIntake.ts`
- Modify: `src/App.tsx`

- [ ] **Step 1: 훅이 intent 객체를 반환하도록 교체**

`src/hooks/useShareIntake.ts` 전체를 교체:

```ts
import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { parseIntent, type AddIntent } from "../lib/shareIntake";

// 네이티브(iOS)에서만 동작. 딥링크(위젯/공유)로 앱이 열리면 열기 의도를 반환한다.
// intent=null → 무동작. 웹에서는 항상 null (no-op).
export function useShareIntake() {
  const [intent, setIntent] = useState<AddIntent | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;

    function apply(url: string | undefined) {
      const next = parseIntent(url);
      if (!cancelled && next !== null) setIntent(next);
    }

    App.getLaunchUrl().then((res) => apply(res?.url)).catch(() => {}); // 콜드 스타트
    const handlePromise = App.addListener("appUrlOpen", (event) => apply(event.url)); // 실행 중

    return () => { cancelled = true; handlePromise.then((h) => h.remove()); };
  }, []);

  return { intent, clear: () => setIntent(null) };
}
```

- [ ] **Step 2: App.tsx 연결 교체**

`src/App.tsx`의 기존 3줄:

```tsx
  const share = useShareIntake();
  useEffect(() => { if (share.sharedText !== null) setSheetOpen(true); }, [share.sharedText]);
```

를:

```tsx
  const share = useShareIntake();
  useEffect(() => { if (share.intent) setSheetOpen(true); }, [share.intent]);
```

그리고 시트 렌더 블록:

```tsx
      {sheetOpen && (
        <QuickAddSheet
          key={share.sharedText ?? "manual"}
          initialText={share.sharedText ?? undefined}
          onClose={() => { setSheetOpen(false); share.clear(); }}
        />
      )}
```

를:

```tsx
      {sheetOpen && (
        <QuickAddSheet
          key={share.intent ? `${share.intent.ledgerId ?? ""}:${share.intent.text}` : "manual"}
          initialText={share.intent?.text}
          initialLedgerId={share.intent?.ledgerId ?? undefined}
          onClose={() => { setSheetOpen(false); share.clear(); }}
        />
      )}
```

- [ ] **Step 3: 빌드/테스트 확인**

Run:
```bash
npx vitest run
unset BASE_PATH && npm run build
```
Expected: 전체 PASS, 웹 빌드 성공(타입 에러 없음). `initialLedgerId`는 Task 3에서 QuickAddSheet에 추가하므로, 이 단계에서 타입 에러가 나면 Task 3의 prop 추가를 먼저 반영한 뒤 다시 빌드한다.

- [ ] **Step 4: 커밋**

```bash
git add src/hooks/useShareIntake.ts src/App.tsx
git commit -m "feat(widget): 훅·App이 대상 장부(ledgerId)를 시트에 전달"
```

---

### Task 3: QuickAddSheet 대상 장부 prop + 장부 칩

**Files:**
- Modify: `src/components/QuickAddSheet.tsx`
- Test: `src/components/QuickAddSheet.test.tsx`

- [ ] **Step 1: 실패하는 테스트 추가**

`src/components/QuickAddSheet.test.tsx`의 `useLiveData` 목을 아래로 교체(useLedgers 추가):

```tsx
vi.mock("../hooks/useLiveData", () => ({
  useCategories: () => [{ name: "식비" }],
  useLedgers: () => [{ id: "L1", name: "내 가계부" }, { id: "L2", name: "오빠랑" }],
}));
```

그리고 새 테스트를 describe 안에 추가:

```tsx
  test("initialLedgerId 대상 장부로 저장된다", async () => {
    const api = await import("../lib/api");
    render(<QuickAddSheet initialText="택시 8천" initialLedgerId="L2" onClose={() => {}} />);
    fireEvent.click(screen.getByText("저장"));
    await vi.waitFor(() => {
      expect(api.addTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ ledgerId: "L2", amount: 8000 }),
      );
    });
  });
```

`fireEvent`가 import에 없으면 상단 import를 `import { render, screen, fireEvent } from "@testing-library/react";` 로 바꾼다.

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/components/QuickAddSheet.test.tsx`
Expected: FAIL — `initialLedgerId`가 무시되어 `getCurrentLedgerId()`("L1")로 저장되므로 `ledgerId: "L2"` 불일치(또는 타입 에러).

- [ ] **Step 3: QuickAddSheet 수정**

`src/components/QuickAddSheet.tsx`를 다음과 같이 바꾼다.

(a) import에 `useLedgers` 추가 — 기존 `import { useCategories } from "../hooks/useLiveData";` 를:

```tsx
import { useCategories, useLedgers } from "../hooks/useLiveData";
```

(b) 컴포넌트 시그니처에 `initialLedgerId` 추가:

```tsx
export default function QuickAddSheet({ onClose, initialDate, initialText, initialLedgerId }: { onClose: () => void; initialDate?: string; initialText?: string; initialLedgerId?: string }) {
```

(c) 상태에 대상 장부 추가 — 기존 `const [text, setText] = useState(initialText ?? "");` 아래에:

```tsx
  const ledgers = useLedgers();
  const [ledgerId, setLedgerId] = useState<string | undefined>(initialLedgerId ?? getCurrentLedgerId() ?? undefined);
```

(d) 규칙/기본카드 로딩 useEffect를 대상 장부 기준으로. 기존:

```tsx
  useEffect(() => {
    const lid = getCurrentLedgerId();
    if (lid) {
      getRules(lid).then(setRules);
      getDefaultCard(lid).then((c) => setCardId(c?.id));
    }
    inputRef.current?.focus();
  }, []);
```

를 두 개로 분리:

```tsx
  useEffect(() => { inputRef.current?.focus(); }, []);

  useEffect(() => {
    if (ledgerId) {
      getRules(ledgerId).then(setRules);
      getDefaultCard(ledgerId).then((c) => setCardId(c?.id));
    }
  }, [ledgerId]);
```

(e) save()에서 현재 장부 대신 대상 장부 사용. 기존:

```tsx
    const ledgerId = getCurrentLedgerId();
    if (!ledgerId) return;
```

를:

```tsx
    if (!ledgerId) return;
```

(f) 장부 칩 UI 추가 — 최상단(그랩 핸들 `<div className="w-9 h-1 ...">` 바로 아래)에:

```tsx
        {ledgers.length > 1 && (
          <div className="mb-2.5">
            <ChipSelect options={ledgers.map((l) => ({ id: l.id!, label: l.name, icon: "book" }))}
              isActive={(id) => id === ledgerId} onPick={setLedgerId} />
          </div>
        )}
```

- [ ] **Step 4: 통과 확인**

Run: `npx vitest run src/components/QuickAddSheet.test.tsx`
Expected: PASS (initialText 1 + initialLedgerId 1).

- [ ] **Step 5: 전체 테스트 + 빌드 + 커밋**

Run: `npx vitest run` → 전체 PASS. `unset BASE_PATH && npm run build` → 성공.

```bash
git add src/components/QuickAddSheet.tsx src/components/QuickAddSheet.test.tsx
git commit -m "feat(widget): QuickAddSheet 대상 장부 prop + 상단 장부 칩"
```

- [ ] **Step 6: iOS 동기화 후 딥링크 수동 검증**

Run: `npx cap sync ios`, Xcode에서 App Run(또는 아래 xcodebuild 재설치).
```bash
xcrun simctl openurl booted "simplebudget://add?ledger=<실제_장부_id>"
```
Expected(수동): 앱이 열리며 지출 시트가 뜨고, 상단 장부 칩에서 그 장부가 선택된 상태. `simplebudget://add`(id 없음)는 현재 장부로 열림. (실제 장부 id는 Supabase/앱에서 확인.)

---

## Phase B — 장부 버튼형 위젯 (App Group + 네이티브)

## File Structure (Phase B)

- **Modify** `package.json` — `@capacitor/preferences` 추가.
- **Modify** `src/main.tsx`(또는 앱 진입) — Preferences를 App Group으로 설정.
- **Create** `src/lib/widgetSync.ts` — 장부 목록을 App Group에 쓰는 순수/브릿지 함수.
- **Modify** `src/App.tsx` — 장부 목록 변경 시 `widgetSync` 호출.
- **Modify (네이티브)** `ios/App/ExpenseWidget/ExpenseWidget.swift` — App Group 장부 목록 읽어 버튼 렌더.
- **Xcode** — App Group capability(App 타깃 + ExpenseWidget 타깃).

---

### Task 4: 장부 목록을 App Group에 공유 (앱 → 위젯)

**Files:**
- Modify: `package.json`, `src/main.tsx`
- Create: `src/lib/widgetSync.ts`
- Modify: `src/App.tsx`

- [ ] **Step 1: 의존성 설치**

Run:
```bash
npm install @capacitor/preferences
npx cap sync ios
```
Expected: `@capacitor/preferences` 추가, iOS 플러그인 등록.

- [ ] **Step 2: App Group으로 Preferences 설정**

`src/main.tsx` 상단(렌더 이전)에 추가:

```ts
import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

if (Capacitor.isNativePlatform()) {
  Preferences.configure({ group: "group.com.simplebudget.app" });
}
```

- [ ] **Step 3: 장부 동기화 함수 작성**

`src/lib/widgetSync.ts`:

```ts
import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { Ledger } from "../types";

// 위젯이 읽을 장부 목록(민감 정보 없음: id/name/icon만)을 App Group에 쓴다.
// 네이티브에서만 동작.
export async function syncLedgersToWidget(ledgers: Ledger[]): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const slim = ledgers
    .filter((l) => l.id)
    .map((l) => ({ id: l.id!, name: l.name, icon: l.icon ?? "" }));
  await Preferences.set({ key: "widgetLedgers", value: JSON.stringify(slim) });
}
```

- [ ] **Step 4: 장부 변경 시 동기화 (App.tsx)**

`src/App.tsx` import에 추가:

```tsx
import { useLedgers } from "./hooks/useLiveData";
import { syncLedgersToWidget } from "./lib/widgetSync";
```

컴포넌트 본문(예: `const share = useShareIntake();` 아래)에 추가:

```tsx
  const ledgers = useLedgers();
  useEffect(() => { syncLedgersToWidget(ledgers); }, [ledgers]);
```

- [ ] **Step 5: 빌드/테스트 + 커밋**

Run: `npx vitest run` → 전체 PASS. `unset BASE_PATH && npm run build` → 성공. `npx cap sync ios`.

```bash
git add package.json package-lock.json src/main.tsx src/lib/widgetSync.ts src/App.tsx ios/App/CapApp-SPM/Package.swift
git commit -m "feat(widget): 장부 목록을 App Group에 공유(widgetSync)"
```

> 검증 메모: `@capacitor/preferences`가 App Group UserDefaults에 저장하는 실제 키를 확인해야 한다(플러그인이 키를 접두어 없이 `widgetLedgers`로 저장하는지, 아니면 접두어를 붙이는지). Task 6 위젯에서 이 키로 읽으므로, 실기기에서 `UserDefaults(suiteName:)` 내용을 로그로 확인해 위젯의 키를 맞춘다.

---

### Task 5: App Group capability 추가 (Xcode 수동)

**Files:** `ios/` (entitlements, project.pbxproj — Xcode가 관리)

- [ ] **Step 1: App 타깃에 App Group 추가**

`npx cap open ios` → App 타깃 → Signing & Capabilities → `+ Capability` → **App Groups** → 그룹 `group.com.simplebudget.app` 추가/체크.

- [ ] **Step 2: ExpenseWidget 타깃에도 동일 App Group 추가**

ExpenseWidget 타깃 → Signing & Capabilities → App Groups → **같은 그룹** `group.com.simplebudget.app` 체크.

- [ ] **Step 3: 확인 & 커밋**

두 타깃의 `.entitlements`에 App Group이 들어갔는지 확인.

```bash
git add ios
git commit -m "feat(widget): App Group(group.com.simplebudget.app) 추가"
```

---

### Task 6: 위젯을 장부 버튼형으로 교체 (Swift 수동)

**Files:** `ios/App/ExpenseWidget/ExpenseWidget.swift`

- [ ] **Step 1: 위젯 코드 교체**

`ios/App/ExpenseWidget/ExpenseWidget.swift`를 아래로 교체한다. App Group에서 장부 목록을 읽어 버튼 리스트를 렌더한다.

```swift
import WidgetKit
import SwiftUI

struct LedgerItem: Decodable, Identifiable {
    let id: String
    let name: String
    let icon: String
}

func loadLedgers() -> [LedgerItem] {
    guard let defaults = UserDefaults(suiteName: "group.com.simplebudget.app"),
          let raw = defaults.string(forKey: "widgetLedgers"),
          let data = raw.data(using: .utf8),
          let items = try? JSONDecoder().decode([LedgerItem].self, from: data) else {
        return []
    }
    return items
}

struct ExpenseEntry: TimelineEntry {
    let date: Date
    let ledgers: [LedgerItem]
}

struct ExpenseProvider: TimelineProvider {
    func placeholder(in context: Context) -> ExpenseEntry {
        ExpenseEntry(date: Date(), ledgers: [])
    }
    func getSnapshot(in context: Context, completion: @escaping (ExpenseEntry) -> Void) {
        completion(ExpenseEntry(date: Date(), ledgers: loadLedgers()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<ExpenseEntry>) -> Void) {
        let entry = ExpenseEntry(date: Date(), ledgers: loadLedgers())
        // 장부 목록은 자주 안 바뀜 → 1시간마다 갱신
        let next = Calendar.current.date(byAdding: .hour, value: 1, to: Date())!
        completion(Timeline(entries: [entry], policy: .after(next)))
    }
}

struct LedgerRow: View {
    let item: LedgerItem
    var body: some View {
        Link(destination: URL(string: "simplebudget://add?ledger=\(item.id)")!) {
            HStack(spacing: 10) {
                ZStack {
                    Circle().fill(Color(red: 0.216, green: 0.541, blue: 0.867)).frame(width: 30, height: 30)
                    Image(systemName: "plus").font(.system(size: 16, weight: .semibold)).foregroundColor(.white)
                }
                VStack(alignment: .leading, spacing: 0) {
                    Text("지출 추가").font(.system(size: 10)).foregroundColor(.secondary)
                    Text(item.name.isEmpty ? "가계부" : item.name)
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundColor(Color(red: 0.11, green: 0.169, blue: 0.227))
                        .lineLimit(1)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 10).padding(.vertical, 7)
            .background(Color(red: 0.902, green: 0.945, blue: 0.984))
            .clipShape(RoundedRectangle(cornerRadius: 12))
        }
    }
}

struct ExpenseWidgetEntryView: View {
    var entry: ExpenseEntry
    var body: some View {
        Group {
            if entry.ledgers.isEmpty {
                Link(destination: URL(string: "simplebudget://add")!) {
                    VStack(spacing: 8) {
                        Image(systemName: "plus.circle.fill").font(.system(size: 34)).foregroundColor(Color(red: 0.216, green: 0.541, blue: 0.867))
                        Text("지출 추가").font(.system(size: 14, weight: .semibold))
                    }.frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            } else {
                VStack(spacing: 6) {
                    ForEach(entry.ledgers.prefix(3)) { LedgerRow(item: $0) }
                }
            }
        }
        .containerBackground(.white, for: .widget)
    }
}

struct ExpenseWidget: Widget {
    let kind: String = "ExpenseWidget"
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: ExpenseProvider()) { entry in
            ExpenseWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("지출 추가")
        .description("장부를 골라 바로 지출을 기록해요.")
        .supportedFamilies([.systemMedium])
    }
}
```

(`ExpenseWidgetBundle.swift`는 `@main`으로 `ExpenseWidget()`만 등록된 상태 유지.)

- [ ] **Step 2: 빌드 & 수동 검증**

Xcode에서 App 타깃 Run(위젯 함께 빌드). 앱을 한 번 실행해 장부 목록이 App Group에 써지게 한 뒤:
- 홈 위젯 갤러리 → "간편가계부 · 지출 추가"(medium) 추가 → **장부 버튼들**(내 가계부·오빠랑…)이 보이는지.
- 특정 장부 버튼 탭 → 앱이 열리며 그 장부 대상 지출 시트가 뜨는지.
- 사전 검증: `xcrun simctl openurl booted "simplebudget://add?ledger=<id>"`.

> 위젯에 장부가 안 뜨면 Task 4의 저장 키를 확인(플러그인 접두어). `loadLedgers()`의 `forKey`를 실제 저장 키로 맞춘다.

- [ ] **Step 3: 커밋**

```bash
git add ios/App/ExpenseWidget/ExpenseWidget.swift ios/App/App.xcodeproj/project.pbxproj
git commit -m "feat(widget): 장부 버튼형 위젯(App Group 장부 목록 렌더)"
```

---

## 완료 기준 (스펙 대비)

- [ ] `simplebudget://add?ledger=<id>` → 그 장부 대상 빈 지출 시트 (Task 1·2)
- [ ] 시트 상단 장부 칩으로 대상 전환, 저장이 그 장부로 (Task 3)
- [ ] 위젯에 현재 장부들이 버튼으로 표시(전체; 많으면 상위 3) (Task 6)
- [ ] 위젯 장부 버튼 탭 → 그 장부 대상 시트 (Task 5·6)
- [ ] 위젯은 재정 숫자 미표시(장부명만), App Group엔 id/name/icon만 (Task 4·6)
- [ ] 기존 공유·웹 빌드·테스트 영향 없음

## 범위 밖 (다음 계획)

- 위젯에 보여줄 장부 사용자 지정 설정, 수입/카테고리 위젯, 정보 표시 위젯, small/large 크기, 안드로이드 위젯, 위젯 즉시 리로드용 커스텀 네이티브 플러그인.
