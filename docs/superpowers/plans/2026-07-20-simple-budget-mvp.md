# Simple Budget MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 한 줄 입력 → 자동 분류 → 한 화면 대시보드로 정리하는 개인 가계부 PWA를 만든다.

**Architecture:** 순수 로직(파서·분류기·집계기)을 UI와 분리한 로컬 우선 SPA. 데이터는 브라우저 IndexedDB(Dexie)에 저장하고 JSON으로 백업. 화면은 홈·내역·설정 3개, 하단 내비의 가운데 ＋로 빠른 입력 시트를 띄운다.

**Tech Stack:** React 18 + Vite + TypeScript + Tailwind CSS + Dexie(IndexedDB) + `vite-plugin-pwa` + Vitest / @testing-library/react / fake-indexeddb.

---

## 파일 구조

```
simple-budget/
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
├── tailwind.config.js
├── postcss.config.js
├── src/
│   ├── main.tsx                # 앱 진입점
│   ├── App.tsx                 # 라우팅 + 하단 내비 셸
│   ├── index.css               # Tailwind + CSS 변수
│   ├── types.ts                # Transaction, CategoryRule, Settings, Category 타입
│   ├── lib/
│   │   ├── parser.ts           # parseExpense(text): 금액·설명 추출 (순수)
│   │   ├── categorizer.ts      # categorize(description, rules) (순수)
│   │   ├── defaults.ts         # 기본 카테고리 11종 + 기본 규칙 사전
│   │   ├── aggregate.ts        # 대시보드 지표 계산 (순수)
│   │   └── db.ts               # Dexie 스키마 + 저장소 함수
│   ├── hooks/
│   │   └── useLiveData.ts      # Dexie 라이브 쿼리 훅
│   ├── components/
│   │   ├── BottomNav.tsx       # 홈 / ＋ / 내역
│   │   └── QuickAddSheet.tsx   # 입력 바텀시트
│   └── screens/
│       ├── Home.tsx            # 대시보드 3층
│       ├── Transactions.tsx    # 전체 내역 (수정·삭제·검색)
│       └── Settings.tsx        # 수입·카테고리 사전·JSON 백업
└── tests/
    ├── parser.test.ts
    ├── categorizer.test.ts
    ├── aggregate.test.ts
    └── db.test.ts
```

각 파일은 하나의 책임만 갖는다. 순수 함수(parser·categorizer·aggregate)는 DB·React를 모르게 유지해 단위 테스트가 쉽다.

---

## Task 0: 프로젝트 스캐폴딩

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `tailwind.config.js`, `postcss.config.js`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/index.css`

- [ ] **Step 1: Vite 프로젝트 생성 및 의존성 설치**

Run:
```bash
cd /Users/gyeongeun/personal-project/simple-budget
npm create vite@latest . -- --template react-ts
npm install dexie dexie-react-hooks react-router-dom
npm install -D tailwindcss@3 postcss autoprefixer vite-plugin-pwa vitest @testing-library/react @testing-library/jest-dom jsdom fake-indexeddb
npx tailwindcss init -p
```
Expected: `node_modules/`, `package.json`, 기본 소스가 생성됨. (기존 파일 덮어쓰기 프롬프트가 나오면 진행)

- [ ] **Step 2: git 초기화**

Run:
```bash
git init
printf "node_modules\ndist\n.DS_Store\n" > .gitignore
```
Expected: `.git/` 생성.

- [ ] **Step 3: Tailwind 설정**

`tailwind.config.js`:
```js
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: { extend: {} },
  plugins: [],
};
```

`src/index.css`:
```css
@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  --accent: #378add;
  --bg-accent: #e6f1fb;
}
body { @apply bg-neutral-50 text-neutral-900 antialiased; }
```

- [ ] **Step 4: Vitest 설정**

`vite.config.ts`:
```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Simple Budget",
        short_name: "가계부",
        theme_color: "#378add",
        background_color: "#ffffff",
        display: "standalone",
        icons: [],
      },
    }),
  ],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
  },
});
```

`tests/setup.ts`:
```ts
import "@testing-library/jest-dom";
```

Add to `package.json` scripts: `"test": "vitest"`.

- [ ] **Step 5: 앱이 뜨는지 확인**

Run: `npm run dev`
Expected: 로컬 서버가 뜨고 기본 Vite 화면이 보임. 확인 후 종료.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore: scaffold Vite + React + TS + Tailwind + Dexie + PWA"
```

---

## Task 1: 타입 정의와 기본 데이터

**Files:**
- Create: `src/types.ts`, `src/lib/defaults.ts`

- [ ] **Step 1: 도메인 타입 정의**

`src/types.ts`:
```ts
export interface Transaction {
  id?: number;
  amount: number;        // 원 단위 정수
  description: string;   // 가맹점/내용
  category: string;      // 카테고리 이름
  rawText: string;       // 원본 입력
  date: string;          // ISO yyyy-mm-dd
  createdAt: number;     // epoch ms
}

export interface CategoryRule {
  id?: number;
  keyword: string;       // 소문자 비교용
  category: string;
  source: "default" | "user";
}

export interface Settings {
  id?: number;           // 항상 1
  monthlyIncome: number; // 원
}

export interface Category {
  name: string;
  icon: string;          // tabler icon 이름
  color: string;         // tailwind 색 키
}
```

- [ ] **Step 2: 기본 카테고리와 규칙 사전**

`src/lib/defaults.ts`:
```ts
import { Category, CategoryRule } from "../types";

export const DEFAULT_CATEGORIES: Category[] = [
  { name: "식비", icon: "tools-kitchen-2", color: "red" },
  { name: "카페/간식", icon: "coffee", color: "amber" },
  { name: "교통", icon: "bus", color: "green" },
  { name: "편의점/마트", icon: "building-store", color: "teal" },
  { name: "쇼핑", icon: "shopping-bag", color: "blue" },
  { name: "문화/여가", icon: "movie", color: "purple" },
  { name: "의료/건강", icon: "heartbeat", color: "pink" },
  { name: "통신", icon: "device-mobile", color: "gray" },
  { name: "주거/공과금", icon: "home", color: "coral" },
  { name: "경조사", icon: "gift", color: "pink" },
  { name: "기타", icon: "dots", color: "gray" },
];

export const DEFAULT_RULES: Omit<CategoryRule, "id">[] = [
  { keyword: "스타벅스", category: "카페/간식", source: "default" },
  { keyword: "스벅", category: "카페/간식", source: "default" },
  { keyword: "투썸", category: "카페/간식", source: "default" },
  { keyword: "메가커피", category: "카페/간식", source: "default" },
  { keyword: "gs25", category: "편의점/마트", source: "default" },
  { keyword: "cu", category: "편의점/마트", source: "default" },
  { keyword: "세븐일레븐", category: "편의점/마트", source: "default" },
  { keyword: "이마트", category: "편의점/마트", source: "default" },
  { keyword: "카카오t", category: "교통", source: "default" },
  { keyword: "택시", category: "교통", source: "default" },
  { keyword: "지하철", category: "교통", source: "default" },
  { keyword: "버스", category: "교통", source: "default" },
  { keyword: "점심", category: "식비", source: "default" },
  { keyword: "저녁", category: "식비", source: "default" },
  { keyword: "배달", category: "식비", source: "default" },
  { keyword: "무신사", category: "쇼핑", source: "default" },
  { keyword: "쿠팡", category: "쇼핑", source: "default" },
  { keyword: "cgv", category: "문화/여가", source: "default" },
  { keyword: "넷플릭스", category: "문화/여가", source: "default" },
];
```

- [ ] **Step 3: Commit**

```bash
git add src/types.ts src/lib/defaults.ts
git commit -m "feat: domain types and default categories/rules"
```

---

## Task 2: 입력 파서 (TDD)

**Files:**
- Create: `src/lib/parser.ts`, `tests/parser.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

`tests/parser.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { parseExpense } from "../src/lib/parser";

describe("parseExpense", () => {
  it("천 단위: '스벅 5천' → 5000, '스벅'", () => {
    expect(parseExpense("스벅 5천")).toEqual({ amount: 5000, description: "스벅" });
  });
  it("만 단위: '무신사 3만' → 30000", () => {
    expect(parseExpense("무신사 3만")).toEqual({ amount: 30000, description: "무신사" });
  });
  it("소수 만: '1.2만' → 12000", () => {
    expect(parseExpense("쿠팡 1.2만")).toEqual({ amount: 12000, description: "쿠팡" });
  });
  it("만+천 조합: '3만5천' → 35000", () => {
    expect(parseExpense("경조사 3만5천")).toEqual({ amount: 35000, description: "경조사" });
  });
  it("콤마 숫자: '택시 15,000' → 15000", () => {
    expect(parseExpense("택시 15,000")).toEqual({ amount: 15000, description: "택시" });
  });
  it("맨 앞 숫자: '8000 점심' → 8000, '점심'", () => {
    expect(parseExpense("8000 점심")).toEqual({ amount: 8000, description: "점심" });
  });
  it("금액 없음 → amount null", () => {
    expect(parseExpense("점심")).toEqual({ amount: null, description: "점심" });
  });
});
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run tests/parser.test.ts`
Expected: FAIL — `parseExpense` 미정의.

- [ ] **Step 3: 최소 구현**

`src/lib/parser.ts`:
```ts
export interface ParseResult {
  amount: number | null;
  description: string;
}

export function parseExpense(input: string): ParseResult {
  const text = input.trim();
  let amount: number | null = null;
  let matched = "";

  const manCheon = text.match(/(\d+(?:\.\d+)?)만(?:(\d+)천)?/);
  const cheonOnly = text.match(/(\d+(?:\.\d+)?)천/);
  const plain = text.match(/\d[\d,]*/);

  if (manCheon) {
    matched = manCheon[0];
    const man = parseFloat(manCheon[1]) * 10000;
    const cheon = manCheon[2] ? parseInt(manCheon[2], 10) * 1000 : 0;
    amount = Math.round(man + cheon);
  } else if (cheonOnly) {
    matched = cheonOnly[0];
    amount = Math.round(parseFloat(cheonOnly[1]) * 1000);
  } else if (plain) {
    matched = plain[0];
    amount = parseInt(plain[0].replace(/,/g, ""), 10);
  }

  const description = text.replace(matched, "").trim();
  return { amount, description };
}
```

- [ ] **Step 4: 통과 확인**

Run: `npx vitest run tests/parser.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/parser.ts tests/parser.test.ts
git commit -m "feat: expense text parser (amount + description)"
```

---

## Task 3: 분류기 (TDD)

**Files:**
- Create: `src/lib/categorizer.ts`, `tests/categorizer.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

`tests/categorizer.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { categorize } from "../src/lib/categorizer";
import { CategoryRule } from "../src/types";

const rules: CategoryRule[] = [
  { keyword: "스벅", category: "카페/간식", source: "default" },
  { keyword: "gs25", category: "편의점/마트", source: "default" },
  { keyword: "점심", category: "식비", source: "user" },
];

describe("categorize", () => {
  it("키워드 포함 시 해당 카테고리", () => {
    expect(categorize("스벅", rules)).toBe("카페/간식");
  });
  it("대소문자 무시", () => {
    expect(categorize("GS25 삼각김밥", rules)).toBe("편의점/마트");
  });
  it("매칭 없으면 기타", () => {
    expect(categorize("이발", rules)).toBe("기타");
  });
  it("user 규칙이 default보다 우선", () => {
    const mixed: CategoryRule[] = [
      { keyword: "점심", category: "식비", source: "default" },
      { keyword: "점심", category: "경조사", source: "user" },
    ];
    expect(categorize("점심 모임", mixed)).toBe("경조사");
  });
});
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run tests/categorizer.test.ts`
Expected: FAIL — `categorize` 미정의.

- [ ] **Step 3: 최소 구현**

`src/lib/categorizer.ts`:
```ts
import { CategoryRule } from "../types";

export function categorize(description: string, rules: CategoryRule[]): string {
  const text = description.toLowerCase();
  const ordered = [...rules].sort((a, b) =>
    a.source === b.source ? 0 : a.source === "user" ? -1 : 1,
  );
  for (const rule of ordered) {
    if (rule.keyword && text.includes(rule.keyword.toLowerCase())) {
      return rule.category;
    }
  }
  return "기타";
}
```

- [ ] **Step 4: 통과 확인**

Run: `npx vitest run tests/categorizer.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/categorizer.ts tests/categorizer.test.ts
git commit -m "feat: rule-based categorizer with user-rule precedence"
```

---

## Task 4: 집계기 (TDD)

**Files:**
- Create: `src/lib/aggregate.ts`, `tests/aggregate.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

`tests/aggregate.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { monthlyTotal, topCategories, incomeRatio } from "../src/lib/aggregate";
import { Transaction } from "../src/types";

const tx = (date: string, amount: number, category: string): Transaction => ({
  amount, category, date, description: "", rawText: "", createdAt: 0,
});

const data: Transaction[] = [
  tx("2026-07-05", 240000, "식비"),
  tx("2026-07-10", 82000, "카페/간식"),
  tx("2026-07-12", 61000, "쇼핑"),
  tx("2026-06-05", 100000, "식비"),
];

describe("aggregate", () => {
  it("monthlyTotal: 해당 월 합계", () => {
    expect(monthlyTotal(data, 2026, 7)).toBe(383000);
  });
  it("monthlyTotal: 6월", () => {
    expect(monthlyTotal(data, 2026, 6)).toBe(100000);
  });
  it("topCategories: 금액 내림차순 상위 N", () => {
    const top = topCategories(data, 2026, 7, 2);
    expect(top).toEqual([
      { category: "식비", amount: 240000 },
      { category: "카페/간식", amount: 82000 },
    ]);
  });
  it("incomeRatio: 지출/수입 백분율 반올림", () => {
    expect(incomeRatio(383000, 2000000)).toBe(19);
  });
  it("incomeRatio: 수입 0이면 0", () => {
    expect(incomeRatio(383000, 0)).toBe(0);
  });
});
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run tests/aggregate.test.ts`
Expected: FAIL — 함수 미정의.

- [ ] **Step 3: 최소 구현**

`src/lib/aggregate.ts`:
```ts
import { Transaction } from "../types";

function inMonth(t: Transaction, year: number, month: number): boolean {
  const [y, m] = t.date.split("-").map(Number);
  return y === year && m === month;
}

export function monthlyTotal(txs: Transaction[], year: number, month: number): number {
  return txs.filter((t) => inMonth(t, year, month)).reduce((s, t) => s + t.amount, 0);
}

export function topCategories(
  txs: Transaction[], year: number, month: number, n: number,
): { category: string; amount: number }[] {
  const sums = new Map<string, number>();
  for (const t of txs.filter((t) => inMonth(t, year, month))) {
    sums.set(t.category, (sums.get(t.category) ?? 0) + t.amount);
  }
  return [...sums.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, n);
}

export function incomeRatio(spent: number, income: number): number {
  if (income <= 0) return 0;
  return Math.round((spent / income) * 100);
}
```

- [ ] **Step 4: 통과 확인**

Run: `npx vitest run tests/aggregate.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/aggregate.ts tests/aggregate.test.ts
git commit -m "feat: dashboard aggregation (monthly total, top categories, income ratio)"
```

---

## Task 5: 저장소 (Dexie, TDD with fake-indexeddb)

**Files:**
- Create: `src/lib/db.ts`, `tests/db.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

`tests/db.test.ts`:
```ts
import { describe, it, expect, beforeEach } from "vitest";
import "fake-indexeddb/auto";
import { db, seedDefaults, addTransaction, listTransactions, getRules, addUserRule } from "../src/lib/db";

beforeEach(async () => {
  await db.delete();
  await db.open();
  await seedDefaults();
});

describe("db", () => {
  it("seedDefaults: 기본 규칙이 들어간다", async () => {
    const rules = await getRules();
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.some((r) => r.keyword === "스벅")).toBe(true);
  });
  it("addTransaction + listTransactions", async () => {
    await addTransaction({
      amount: 5000, description: "스벅", category: "카페/간식",
      rawText: "스벅 5천", date: "2026-07-20", createdAt: Date.now(),
    });
    const txs = await listTransactions();
    expect(txs).toHaveLength(1);
    expect(txs[0].amount).toBe(5000);
  });
  it("addUserRule: user 규칙 추가", async () => {
    await addUserRule("이발", "기타");
    const rules = await getRules();
    expect(rules.some((r) => r.keyword === "이발" && r.source === "user")).toBe(true);
  });
});
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run tests/db.test.ts`
Expected: FAIL — `src/lib/db` 미존재.

- [ ] **Step 3: 최소 구현**

`src/lib/db.ts`:
```ts
import Dexie, { Table } from "dexie";
import { Transaction, CategoryRule, Settings } from "../types";
import { DEFAULT_RULES } from "./defaults";

export class BudgetDB extends Dexie {
  transactions!: Table<Transaction, number>;
  rules!: Table<CategoryRule, number>;
  settings!: Table<Settings, number>;

  constructor() {
    super("simple-budget");
    this.version(1).stores({
      transactions: "++id, date, category",
      rules: "++id, keyword, source",
      settings: "id",
    });
  }
}

export const db = new BudgetDB();

export async function seedDefaults(): Promise<void> {
  const ruleCount = await db.rules.count();
  if (ruleCount === 0) await db.rules.bulkAdd(DEFAULT_RULES as CategoryRule[]);
  const s = await db.settings.get(1);
  if (!s) await db.settings.put({ id: 1, monthlyIncome: 0 });
}

export function addTransaction(t: Transaction) {
  return db.transactions.add(t);
}
export function listTransactions() {
  return db.transactions.orderBy("date").reverse().toArray();
}
export function updateTransaction(id: number, patch: Partial<Transaction>) {
  return db.transactions.update(id, patch);
}
export function deleteTransaction(id: number) {
  return db.transactions.delete(id);
}
export function getRules() {
  return db.rules.toArray();
}
export function addUserRule(keyword: string, category: string) {
  return db.rules.add({ keyword, category, source: "user" });
}
export async function getSettings(): Promise<Settings> {
  return (await db.settings.get(1)) ?? { id: 1, monthlyIncome: 0 };
}
export function setMonthlyIncome(monthlyIncome: number) {
  return db.settings.put({ id: 1, monthlyIncome });
}
```

- [ ] **Step 4: 통과 확인**

Run: `npx vitest run tests/db.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/db.ts tests/db.test.ts
git commit -m "feat: Dexie storage layer with seed defaults"
```

---

## Task 6: 앱 셸 + 라우팅 + 하단 내비

**Files:**
- Create: `src/components/BottomNav.tsx`
- Modify: `src/App.tsx`, `src/main.tsx`

- [ ] **Step 1: 하단 내비 컴포넌트**

`src/components/BottomNav.tsx`:
```tsx
import { useNavigate, useLocation } from "react-router-dom";

export default function BottomNav({ onAdd }: { onAdd: () => void }) {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const active = (p: string) => (pathname === p ? "text-[color:var(--accent)]" : "text-neutral-400");
  return (
    <nav className="fixed bottom-0 inset-x-0 max-w-md mx-auto flex items-center border-t border-neutral-200 bg-white py-2">
      <button className={`flex-1 flex flex-col items-center gap-0.5 ${active("/")}`} onClick={() => nav("/")}>
        <i className="ti ti-home text-xl" aria-hidden="true" />
        <span className="text-[11px]">홈</span>
      </button>
      <div className="flex-1 flex justify-center">
        <button aria-label="지출 입력" onClick={onAdd}
          className="w-12 h-12 rounded-full bg-[color:var(--accent)] text-white flex items-center justify-center -mt-7 border-4 border-white">
          <i className="ti ti-plus text-2xl" aria-hidden="true" />
        </button>
      </div>
      <button className={`flex-1 flex flex-col items-center gap-0.5 ${active("/history")}`} onClick={() => nav("/history")}>
        <i className="ti ti-list text-xl" aria-hidden="true" />
        <span className="text-[11px]">내역</span>
      </button>
    </nav>
  );
}
```

- [ ] **Step 2: App 셸과 라우팅**

`src/App.tsx`:
```tsx
import { useEffect, useState } from "react";
import { Routes, Route } from "react-router-dom";
import { seedDefaults } from "./lib/db";
import BottomNav from "./components/BottomNav";
import QuickAddSheet from "./components/QuickAddSheet";
import Home from "./screens/Home";
import Transactions from "./screens/Transactions";
import Settings from "./screens/Settings";

export default function App() {
  const [sheetOpen, setSheetOpen] = useState(false);
  useEffect(() => { seedDefaults(); }, []);
  return (
    <div className="max-w-md mx-auto min-h-screen pb-20">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/history" element={<Transactions />} />
        <Route path="/settings" element={<Settings />} />
      </Routes>
      <BottomNav onAdd={() => setSheetOpen(true)} />
      {sheetOpen && <QuickAddSheet onClose={() => setSheetOpen(false)} />}
    </div>
  );
}
```

- [ ] **Step 3: main.tsx에 라우터와 tabler 아이콘 연결**

`src/main.tsx`:
```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "@tabler/icons-webfont/dist/tabler-icons.min.css";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
```

Run: `npm install @tabler/icons-webfont`

- [ ] **Step 4: 빌드 확인 (스텁 화면 필요)**

이 시점에는 Home/Transactions/Settings/QuickAddSheet가 아직 없으므로, Task 7~10에서 만든다. 임시로 각 파일에 `export default () => <div/>;` 스텁을 만들어 `npm run dev`가 뜨는지 확인한 뒤 다음 태스크에서 채운다.

Run: `npm run dev`
Expected: 하단 내비가 보이고 홈/내역 탭 이동, ＋ 클릭 시 아무 일 없음(시트 미구현). 확인 후 종료.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: app shell, routing, bottom nav with center add button"
```

---

## Task 7: 빠른 입력 바텀시트

**Files:**
- Create: `src/components/QuickAddSheet.tsx`

- [ ] **Step 1: 입력 시트 구현**

`src/components/QuickAddSheet.tsx`:
```tsx
import { useEffect, useMemo, useRef, useState } from "react";
import { parseExpense } from "../lib/parser";
import { categorize } from "../lib/categorizer";
import { addTransaction, getRules, addUserRule } from "../lib/db";
import { DEFAULT_CATEGORIES } from "../lib/defaults";
import { CategoryRule } from "../types";

export default function QuickAddSheet({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState("");
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const [override, setOverride] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { getRules().then(setRules); inputRef.current?.focus(); }, []);

  const parsed = useMemo(() => parseExpense(text), [text]);
  const autoCategory = useMemo(
    () => categorize(parsed.description, rules), [parsed.description, rules],
  );
  const category = override ?? autoCategory;

  async function save() {
    if (parsed.amount == null || parsed.amount <= 0) return;
    if (override && parsed.description) await addUserRule(parsed.description, override);
    await addTransaction({
      amount: parsed.amount,
      description: parsed.description,
      category,
      rawText: text,
      date: new Date().toISOString().slice(0, 10),
      createdAt: Date.now(),
    });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <p className="text-sm font-medium mb-2.5">지출 입력</p>
        <input ref={inputRef} value={text} onChange={(e) => { setText(e.target.value); setOverride(null); }}
          placeholder="스벅 5천"
          className="w-full px-3.5 py-3 border border-[color:var(--accent)] rounded-xl text-[15px] outline-none mb-3.5" />
        <div className="text-center mb-3.5">
          <p className="text-[11px] text-neutral-400">인식된 금액</p>
          <p className="text-3xl font-medium">{(parsed.amount ?? 0).toLocaleString()}<span className="text-base text-neutral-500">원</span></p>
        </div>
        <div className="flex gap-2 justify-center flex-wrap mb-4">
          {DEFAULT_CATEGORIES.map((c) => (
            <button key={c.name} onClick={() => setOverride(c.name)}
              className={`text-xs rounded-full px-3 py-1.5 border ${category === c.name ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>
              {c.name}
            </button>
          ))}
        </div>
        <button onClick={save} disabled={!parsed.amount}
          className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">
          <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: 수동 확인**

Run: `npm run dev`
동작: ＋ 클릭 → 시트 열림 → "스벅 5천" 입력 → 금액 5,000, 카페/간식 칩 자동 강조 → 저장 → 시트 닫힘. (홈은 아직 스텁이라 반영은 Task 8 이후)
Expected: 위 흐름이 에러 없이 동작.

- [ ] **Step 3: Commit**

```bash
git add src/components/QuickAddSheet.tsx
git commit -m "feat: quick-add bottom sheet with live parse + category override learning"
```

---

## Task 8: 홈 대시보드

**Files:**
- Create: `src/hooks/useLiveData.ts`
- Modify/Create: `src/screens/Home.tsx`

- [ ] **Step 1: 라이브 데이터 훅**

`src/hooks/useLiveData.ts`:
```ts
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../lib/db";

export function useTransactions() {
  return useLiveQuery(() => db.transactions.orderBy("date").reverse().toArray(), []) ?? [];
}
export function useIncome() {
  return useLiveQuery(async () => (await db.settings.get(1))?.monthlyIncome ?? 0, []) ?? 0;
}
```

- [ ] **Step 2: 홈 화면 구현**

`src/screens/Home.tsx`:
```tsx
import { useNavigate } from "react-router-dom";
import { useTransactions, useIncome } from "../hooks/useLiveData";
import { monthlyTotal, topCategories, incomeRatio } from "../lib/aggregate";
import { DEFAULT_CATEGORIES } from "../lib/defaults";

export default function Home() {
  const nav = useNavigate();
  const txs = useTransactions();
  const income = useIncome();
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;

  const spent = monthlyTotal(txs, y, m);
  const prev = monthlyTotal(txs, m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1);
  const pct = prev > 0 ? Math.round(((spent - prev) / prev) * 100) : 0;
  const ratio = incomeRatio(spent, income);
  const top = topCategories(txs, y, m, 3);
  const iconOf = (name: string) => DEFAULT_CATEGORIES.find((c) => c.name === name)?.icon ?? "dots";

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-[15px] font-medium">{m}월</span>
        <button aria-label="설정" onClick={() => nav("/settings")}>
          <i className="ti ti-settings text-xl text-neutral-400" aria-hidden="true" />
        </button>
      </div>

      <div className="bg-white border border-neutral-200 rounded-xl p-5 text-center">
        <p className="text-[13px] text-neutral-500">이번 달 쓴 돈</p>
        <p className="text-3xl font-medium tracking-tight">{spent.toLocaleString()}<span className="text-lg text-neutral-500">원</span></p>
        {prev > 0 && (
          <p className={`text-xs mt-1 ${pct >= 0 ? "text-red-500" : "text-green-600"}`}>
            지난달보다 {pct >= 0 ? "+" : ""}{pct}%
          </p>
        )}
      </div>

      {income > 0 && (
        <div className="bg-white border border-neutral-200 rounded-xl p-4 mt-3">
          <div className="flex justify-between text-[13px] text-neutral-500 mb-2.5">
            <span>수입 대비 지출</span><span className="font-medium text-neutral-900">{ratio}%</span>
          </div>
          <div className="h-2 bg-neutral-100 rounded-full overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${Math.min(ratio, 100)}%`, background: ratio > 100 ? "#e24b4a" : "var(--accent)" }} />
          </div>
        </div>
      )}

      <div className="bg-white border border-neutral-200 rounded-xl p-4 mt-3">
        <p className="text-[13px] text-neutral-500 mb-3">어디서 많이 나갔나</p>
        {top.length === 0 && <p className="text-sm text-neutral-400">아직 기록이 없어요. ＋로 입력해보세요.</p>}
        {top.map((t) => (
          <div key={t.category} className="flex items-center gap-3 mb-3 last:mb-0">
            <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center">
              <i className={`ti ti-${iconOf(t.category)} text-lg text-neutral-600`} aria-hidden="true" />
            </div>
            <span className="flex-1 text-sm">{t.category}</span>
            <span className="text-sm font-medium">{t.amount.toLocaleString()}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: 수동 확인**

Run: `npm run dev`
동작: ＋로 몇 건 입력 → 홈의 "이번 달 쓴 돈", TOP 카테고리에 즉시 반영. 설정 톱니 클릭 시 설정으로 이동(스텁).
Expected: 입력한 지출이 대시보드에 실시간 반영.

- [ ] **Step 4: Commit**

```bash
git add src/hooks/useLiveData.ts src/screens/Home.tsx
git commit -m "feat: home dashboard (spent hero, income gauge, top categories)"
```

---

## Task 9: 전체 내역 화면 (검색·수정·삭제)

**Files:**
- Modify/Create: `src/screens/Transactions.tsx`

- [ ] **Step 1: 내역 화면 구현**

`src/screens/Transactions.tsx`:
```tsx
import { useState } from "react";
import { useTransactions } from "../hooks/useLiveData";
import { deleteTransaction, updateTransaction, addUserRule } from "../lib/db";
import { DEFAULT_CATEGORIES } from "../lib/defaults";

export default function Transactions() {
  const txs = useTransactions();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<number | null>(null);

  const filtered = txs.filter(
    (t) => t.description.includes(q) || t.category.includes(q),
  );
  const grouped = filtered.reduce<Record<string, typeof txs>>((acc, t) => {
    (acc[t.date] ??= []).push(t);
    return acc;
  }, {});
  const iconOf = (n: string) => DEFAULT_CATEGORIES.find((c) => c.name === n)?.icon ?? "dots";

  async function changeCategory(id: number, description: string, category: string) {
    await updateTransaction(id, { category });
    if (description) await addUserRule(description, category);
    setEditing(null);
  }

  return (
    <div className="p-4">
      <p className="text-[15px] font-medium mb-3">전체 내역</p>
      <div className="flex items-center gap-1.5 px-3 py-2 bg-white border border-neutral-200 rounded-full mb-3">
        <i className="ti ti-search text-neutral-400" aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="검색"
          className="flex-1 text-sm outline-none bg-transparent" />
      </div>

      {Object.entries(grouped).map(([date, items]) => (
        <div key={date}>
          <p className="text-[11px] text-neutral-400 mt-3 mb-1.5">{date}</p>
          {items.map((t) => (
            <div key={t.id} className="flex items-center gap-3 py-2">
              <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center">
                <i className={`ti ti-${iconOf(t.category)} text-lg text-neutral-600`} aria-hidden="true" />
              </div>
              <div className="flex-1">
                <p className="text-sm">{t.description || "(내용 없음)"}</p>
                {editing === t.id ? (
                  <select autoFocus defaultValue={t.category} className="text-[11px] text-neutral-500 bg-transparent"
                    onChange={(e) => changeCategory(t.id!, t.description, e.target.value)}
                    onBlur={() => setEditing(null)}>
                    {DEFAULT_CATEGORIES.map((c) => <option key={c.name}>{c.name}</option>)}
                  </select>
                ) : (
                  <button className="text-[11px] text-neutral-500" onClick={() => setEditing(t.id!)}>{t.category} ▾</button>
                )}
              </div>
              <span className="text-sm font-medium">{t.amount.toLocaleString()}</span>
              <button aria-label="삭제" onClick={() => deleteTransaction(t.id!)}>
                <i className="ti ti-trash text-neutral-300 text-base" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ))}
      {filtered.length === 0 && <p className="text-sm text-neutral-400 mt-6 text-center">내역이 없어요.</p>}
    </div>
  );
}
```

- [ ] **Step 2: 수동 확인**

Run: `npm run dev`
동작: 내역 탭 → 날짜별 목록 → 카테고리 `▾`로 교정(사전 학습) → 휴지통으로 삭제 → 검색 필터.
Expected: 수정·삭제·검색이 실시간 동작.

- [ ] **Step 3: Commit**

```bash
git add src/screens/Transactions.tsx
git commit -m "feat: transactions list with search, category edit (learns rule), delete"
```

---

## Task 10: 설정 화면 (수입·사전·JSON 백업)

**Files:**
- Modify/Create: `src/screens/Settings.tsx`
- Modify: `src/lib/db.ts` (export/import 함수 추가)

- [ ] **Step 1: db.ts에 백업/복원 함수 추가**

`src/lib/db.ts` 끝에 추가:
```ts
export async function exportJSON(): Promise<string> {
  const [transactions, rules, settings] = await Promise.all([
    db.transactions.toArray(), db.rules.toArray(), db.settings.toArray(),
  ]);
  return JSON.stringify({ transactions, rules, settings }, null, 2);
}

export async function importJSON(json: string): Promise<void> {
  const data = JSON.parse(json);
  await db.transaction("rw", db.transactions, db.rules, db.settings, async () => {
    await Promise.all([db.transactions.clear(), db.rules.clear(), db.settings.clear()]);
    await db.transactions.bulkAdd(data.transactions ?? []);
    await db.rules.bulkAdd(data.rules ?? []);
    await db.settings.bulkAdd(data.settings ?? []);
  });
}
```

- [ ] **Step 2: 설정 화면 구현**

`src/screens/Settings.tsx`:
```tsx
import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { db, setMonthlyIncome, addUserRule, exportJSON, importJSON } from "../lib/db";
import { DEFAULT_CATEGORIES } from "../lib/defaults";

export default function Settings() {
  const nav = useNavigate();
  const rules = useLiveQuery(() => db.rules.toArray(), []) ?? [];
  const income = useLiveQuery(async () => (await db.settings.get(1))?.monthlyIncome ?? 0, []) ?? 0;
  const [kw, setKw] = useState("");
  const [cat, setCat] = useState(DEFAULT_CATEGORIES[0].name);
  const fileRef = useRef<HTMLInputElement>(null);

  async function download() {
    const blob = new Blob([await exportJSON()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `simple-budget-${Date.now()}.json`; a.click();
    URL.revokeObjectURL(url);
  }
  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) { await importJSON(await file.text()); alert("복원 완료"); }
  }

  return (
    <div className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <button aria-label="뒤로" onClick={() => nav(-1)}><i className="ti ti-arrow-left text-neutral-500" aria-hidden="true" /></button>
        <span className="text-[15px] font-medium">설정</span>
      </div>

      <div className="bg-white border border-neutral-200 rounded-xl p-4 mb-3">
        <p className="text-[11px] text-neutral-500 mb-1">월 수입</p>
        <input type="number" defaultValue={income || ""} placeholder="0"
          onBlur={(e) => setMonthlyIncome(Number(e.target.value) || 0)}
          className="text-xl font-medium outline-none w-full" />
      </div>

      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden mb-3">
        <p className="px-3 py-2.5 text-[11px] text-neutral-500 border-b border-neutral-200">카테고리 사전</p>
        {rules.map((r) => (
          <div key={r.id} className="flex justify-between px-3 py-2 text-xs border-b border-neutral-100 last:border-0">
            <span>{r.keyword}{r.source === "user" && " ·직접"}</span><span className="text-neutral-500">{r.category}</span>
          </div>
        ))}
        <div className="flex items-center gap-2 px-3 py-2">
          <input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="키워드"
            className="flex-1 text-xs border border-neutral-200 rounded px-2 py-1 outline-none" />
          <select value={cat} onChange={(e) => setCat(e.target.value)} className="text-xs">
            {DEFAULT_CATEGORIES.map((c) => <option key={c.name}>{c.name}</option>)}
          </select>
          <button className="text-xs text-[color:var(--accent)]"
            onClick={async () => { if (kw) { await addUserRule(kw, cat); setKw(""); } }}>추가</button>
        </div>
      </div>

      <button onClick={download} className="w-full flex items-center gap-2 bg-white border border-neutral-200 rounded-xl px-3 py-3 text-sm mb-2">
        <i className="ti ti-download text-neutral-500" aria-hidden="true" /> 데이터 백업 (JSON)
      </button>
      <button onClick={() => fileRef.current?.click()} className="w-full flex items-center gap-2 bg-white border border-neutral-200 rounded-xl px-3 py-3 text-sm">
        <i className="ti ti-upload text-neutral-500" aria-hidden="true" /> 백업 불러오기
      </button>
      <input ref={fileRef} type="file" accept="application/json" hidden onChange={upload} />
    </div>
  );
}
```

- [ ] **Step 3: 수동 확인**

Run: `npm run dev`
동작: 월 수입 입력 → 홈 게이지 활성화 / 사전에 규칙 추가 / 백업 다운로드·복원.
Expected: 각 기능 동작, 백업 JSON이 내려받아짐.

- [ ] **Step 4: Commit**

```bash
git add src/lib/db.ts src/screens/Settings.tsx
git commit -m "feat: settings (income, rule dictionary, JSON backup/restore)"
```

---

## Task 11: PWA 마무리 및 전체 점검

**Files:**
- Modify: `index.html`, `vite.config.ts`

- [ ] **Step 1: 타이틀/뷰포트 정리**

`index.html`의 `<title>`을 `가계부`로, `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />` 확인.

- [ ] **Step 2: 전체 테스트 실행**

Run: `npx vitest run`
Expected: parser(7) + categorizer(4) + aggregate(5) + db(3) 전부 PASS.

- [ ] **Step 3: 프로덕션 빌드 + 프리뷰로 PWA 확인**

Run: `npm run build && npm run preview`
동작: 브라우저에서 열어 홈 화면 추가(설치) 가능 여부, 오프라인 새로고침 시 앱 로드 확인.
Expected: 빌드 성공, 설치 가능.

- [ ] **Step 4: 최종 커밋**

```bash
git add -A
git commit -m "chore: PWA polish, title, viewport; full test pass"
```

---

## 완료 기준

- `npx vitest run` 전부 통과.
- ＋ 입력 → 3초 내 저장 → 홈·내역 실시간 반영.
- 규칙 사전이 자주 쓰는 가맹점을 교정 없이 분류, 교정 시 학습됨.
- 홈 한 화면에서 쓴 돈·수입 대비·TOP 3 확인.
- 설정에서 수입 설정·사전 관리·JSON 백업/복원.
- 안드로이드·iOS 브라우저에서 홈 화면 설치 후 동작.
