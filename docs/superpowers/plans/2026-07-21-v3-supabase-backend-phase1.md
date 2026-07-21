# Supabase Backend Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 로컬 IndexedDB를 Supabase(클라우드)로 교체해 아이디/비밀번호 로그인 후 여러 기기에서 같은 데이터를 보게 한다(단일 사용자, 새로 시작).

**Architecture:** 정적 PWA 프런트가 Supabase(Postgres + Auth + RLS + Realtime)를 직접 호출한다. Dexie 데이터 계층을 Supabase 데이터 계층(`api.ts`)으로 교체하되 함수 시그니처를 최대한 유지한다. 세션 없으면 로그인 화면. 현재 가계부 선택은 localStorage. 카테고리·규칙은 가계부별.

**Tech Stack:** React 18, Vite, TypeScript, Tailwind, @supabase/supabase-js v2, Postgres.

> **참고:** 이 마이그레이션은 외부 서비스(Supabase) 통합이라 in-repo 유닛 테스트가 어렵다. 순수 로직 유닛 테스트(parser/categorizer/billing/format/aggregate)는 유지하고, 데이터/인증은 **타입체크·빌드 게이트 + 2기기 수동 검증**으로 확인한다. 각 태스크의 "검증"을 반드시 수행한다.

> **id 규약:** 모든 id는 uuid(string). 앱의 기존 `id?: number`를 `id?: string`으로 바꾼다. `createdAt`은 DB 기본값(now())으로 처리하고 앱은 더 이상 전달하지 않는다.

> **컬럼 명명:** DB 컬럼을 앱 TS 인터페이스와 동일한 camelCase로 만든다(예: `ledgerId`, `cardId`, `includesMe`). 그래서 Supabase가 돌려주는 행이 앱 타입과 그대로 일치한다(매핑 코드 불필요). DDL/정책에서는 큰따옴표로 감싼다.

---

## File Structure

- Create `supabase/schema.sql` — 스키마 + RLS 정책 (Supabase SQL Editor에 붙여넣을 원본)
- Create `src/lib/supabase.ts` — Supabase 클라이언트
- Create `src/lib/auth.tsx` — AuthProvider + useAuth (세션/가입/로그인/로그아웃)
- Create `src/screens/Login.tsx` — 아이디/비밀번호 화면
- Create `.env.example`, `.env` — 환경변수 (`.env`는 gitignore)
- Rewrite `src/lib/db.ts` → 삭제하고 `src/lib/api.ts` 신설 (Supabase 데이터 계층)
- Rewrite `src/hooks/useLiveData.ts` — Supabase fetch + Realtime 구독
- Modify `src/types.ts` — id string, createdAt optional, Settings 제거
- Modify `src/main.tsx` — AuthProvider로 감싸기
- Modify `src/App.tsx` — 세션 없으면 Login
- Modify screens (`Home/Transactions/Calendar/Cards/Categories/Settings`) 및 `QuickAddSheet`, `LedgerSwitcher` — import를 `db` → `api`, 가계부별 카테고리/규칙 시그니처 반영, 백업 UI 제거, 로그아웃 추가
- Modify `src/lib/defaults.ts` — 그대로 사용(가계부 생성 시 시드)
- Modify `.gitignore`, `vite.config.ts`(불필요), `package.json`(deps)

---

## Task 1: Supabase 프로젝트 + 스키마 + RLS (설정)

**Files:**
- Create: `supabase/schema.sql`

- [ ] **Step 1: 스키마 SQL 파일 작성**

Create `supabase/schema.sql`:

```sql
-- profiles: 로그인 계정의 표시 정보
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  "createdAt" timestamptz not null default now()
);

create table ledgers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  "ownerId" uuid not null references profiles(id) on delete cascade,
  "createdAt" timestamptz not null default now()
);

create table "incomeSources" (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  name text not null,
  amount integer not null,
  day integer not null
);

create table cards (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  name text not null,
  type text not null,
  color text not null,
  "isDefault" boolean not null default false,
  "paymentDay" integer not null,
  "cycleStartDay" integer not null,
  "paymentMonthOffset" integer not null
);

create table members (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  name text not null
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  name text not null,
  icon text not null,
  color text not null
);

create table rules (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  keyword text not null,
  category text not null,
  source text not null
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  kind text not null default 'expense',
  amount integer not null,
  description text not null default '',
  category text not null,
  "rawText" text not null default '',
  date date not null,
  "createdAt" timestamptz not null default now(),
  "cardId" uuid references cards(id) on delete set null,
  "includesMe" boolean not null default true,
  "participantMemberIds" uuid[] not null default '{}',
  settlement text
);

create index on transactions ("ledgerId", date);

-- RLS: 1단계는 소유자 전용
alter table profiles enable row level security;
alter table ledgers enable row level security;
alter table "incomeSources" enable row level security;
alter table cards enable row level security;
alter table members enable row level security;
alter table categories enable row level security;
alter table rules enable row level security;
alter table transactions enable row level security;

create policy "own profile" on profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

create policy "own ledgers" on ledgers
  for all using ("ownerId" = auth.uid()) with check ("ownerId" = auth.uid());

-- ledger 하위 테이블 공통 정책: 소속 ledger의 소유자만
create policy "own incomeSources" on "incomeSources"
  for all using (exists (select 1 from ledgers l where l.id = "incomeSources"."ledgerId" and l."ownerId" = auth.uid()))
  with check (exists (select 1 from ledgers l where l.id = "incomeSources"."ledgerId" and l."ownerId" = auth.uid()));
create policy "own cards" on cards
  for all using (exists (select 1 from ledgers l where l.id = cards."ledgerId" and l."ownerId" = auth.uid()))
  with check (exists (select 1 from ledgers l where l.id = cards."ledgerId" and l."ownerId" = auth.uid()));
create policy "own members" on members
  for all using (exists (select 1 from ledgers l where l.id = members."ledgerId" and l."ownerId" = auth.uid()))
  with check (exists (select 1 from ledgers l where l.id = members."ledgerId" and l."ownerId" = auth.uid()));
create policy "own categories" on categories
  for all using (exists (select 1 from ledgers l where l.id = categories."ledgerId" and l."ownerId" = auth.uid()))
  with check (exists (select 1 from ledgers l where l.id = categories."ledgerId" and l."ownerId" = auth.uid()));
create policy "own rules" on rules
  for all using (exists (select 1 from ledgers l where l.id = rules."ledgerId" and l."ownerId" = auth.uid()))
  with check (exists (select 1 from ledgers l where l.id = rules."ledgerId" and l."ownerId" = auth.uid()));
create policy "own transactions" on transactions
  for all using (exists (select 1 from ledgers l where l.id = transactions."ledgerId" and l."ownerId" = auth.uid()))
  with check (exists (select 1 from ledgers l where l.id = transactions."ledgerId" and l."ownerId" = auth.uid()));
```

- [ ] **Step 2: Supabase 프로젝트 생성 및 설정 (사용자 수행)**

사용자에게 안내:
1. https://supabase.com 에서 프로젝트 생성.
2. Authentication → Providers → Email: **"Confirm email" 끄기** (이메일 확인 없이 즉시 로그인되게).
3. SQL Editor에 `supabase/schema.sql` 붙여넣고 실행.
4. Project Settings → API에서 **Project URL**과 **anon public key** 복사.
5. Realtime: Database → Replication에서 `transactions, categories, cards, members, incomeSources, ledgers, rules` 테이블의 Realtime을 켠다(변경 구독용).

- [ ] **Step 3: Commit**

```bash
git add supabase/schema.sql
git commit -m "chore(v3): supabase schema + RLS for phase 1"
```

---

## Task 2: 의존성 + 클라이언트 + 환경변수

**Files:**
- Modify: `package.json`
- Create: `src/lib/supabase.ts`, `.env.example`, `.env`
- Modify: `.gitignore`, `src/vite-env.d.ts`

- [ ] **Step 1: supabase-js 설치**

Run: `~/.nvm/versions/node/v22.17.1/bin/npm install @supabase/supabase-js`
Expected: package.json dependencies에 `@supabase/supabase-js` 추가.

- [ ] **Step 2: 클라이언트 생성**

Create `src/lib/supabase.ts`:

```ts
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(url, anon);
```

- [ ] **Step 3: 환경변수 타입 + 예시 파일**

Modify `src/vite-env.d.ts` (append):

```ts
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
```

Create `.env.example`:

```
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR-ANON-KEY
```

Create `.env` (사용자가 실제 값 입력; 커밋 금지).

Modify `.gitignore` (append if not present): `\n.env\n`

- [ ] **Step 4: 검증(빌드)**

Run: `~/.nvm/versions/node/v22.17.1/bin/npm run build`
Expected: 타입 에러 없이 빌드 성공(아직 supabase.ts는 어디서도 import 안 함).

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json src/lib/supabase.ts src/vite-env.d.ts .env.example .gitignore
git commit -m "chore(v3): add supabase client + env"
```

---

## Task 3: 인증 (AuthProvider + Login 화면 + 게이트)

**Files:**
- Create: `src/lib/auth.tsx`, `src/screens/Login.tsx`
- Modify: `src/main.tsx`, `src/App.tsx`

- [ ] **Step 1: AuthProvider 작성**

Create `src/lib/auth.tsx`:

```tsx
import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

const SYNTH_DOMAIN = "simple-budget.local";
const emailFor = (username: string) => `${username.trim().toLowerCase()}@${SYNTH_DOMAIN}`;

type AuthValue = {
  session: Session | null;
  loading: boolean;
  signIn: (username: string, password: string) => Promise<void>;
  signUp: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthValue>(null as unknown as AuthValue);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  async function signIn(username: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email: emailFor(username), password });
    if (error) throw new Error("아이디 또는 비밀번호가 올바르지 않아요.");
  }

  async function signUp(username: string, password: string) {
    const { data, error } = await supabase.auth.signUp({ email: emailFor(username), password });
    if (error) throw new Error(error.message.includes("registered") ? "이미 있는 아이디예요." : "가입에 실패했어요.");
    const uid = data.user?.id;
    if (uid) {
      const { error: pErr } = await supabase.from("profiles").insert({ id: uid, username: username.trim() });
      if (pErr) throw new Error("이미 있는 아이디예요.");
    }
  }

  async function signOut() { await supabase.auth.signOut(); }

  return <Ctx.Provider value={{ session, loading, signIn, signUp, signOut }}>{children}</Ctx.Provider>;
}
```

- [ ] **Step 2: Login 화면**

Create `src/screens/Login.tsx`:

```tsx
import { useState } from "react";
import { useAuth } from "../lib/auth";

export default function Login() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setErr(""); setBusy(true);
    try {
      if (mode === "login") await signIn(username, password);
      else await signUp(username, password);
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="max-w-md mx-auto min-h-screen flex flex-col justify-center p-6">
      <p className="text-2xl font-medium mb-1">가계부</p>
      <p className="text-sm text-neutral-500 mb-6">{mode === "login" ? "로그인" : "회원가입"}</p>
      <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="아이디"
        autoCapitalize="none" className="w-full px-3.5 py-3 border border-neutral-200 rounded-xl text-[15px] outline-none mb-2.5" />
      <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" placeholder="비밀번호"
        className="w-full px-3.5 py-3 border border-neutral-200 rounded-xl text-[15px] outline-none mb-2.5" />
      {err && <p className="text-xs text-red-500 mb-2">{err}</p>}
      <button onClick={submit} disabled={busy || !username || !password}
        className="w-full bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium mb-3">
        {mode === "login" ? "로그인" : "가입하기"}
      </button>
      <button onClick={() => { setMode(mode === "login" ? "signup" : "login"); setErr(""); }}
        className="text-xs text-neutral-500">
        {mode === "login" ? "계정이 없나요? 회원가입" : "이미 계정이 있나요? 로그인"}
      </button>
    </div>
  );
}
```

- [ ] **Step 3: main.tsx를 AuthProvider로 감싸기**

Modify `src/main.tsx` — `<BrowserRouter>` 안(또는 밖)에서 App을 AuthProvider로 감싼다:

```tsx
import { AuthProvider } from "./lib/auth";
// ...
  <React.StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
```

- [ ] **Step 4: App.tsx 게이트**

Modify `src/App.tsx` — 세션 없으면 Login, 로딩 중엔 빈 화면:

```tsx
import { useAuth } from "./lib/auth";
import Login from "./screens/Login";
// ... 컴포넌트 상단:
export default function App() {
  const { session, loading } = useAuth();
  const [sheetOpen, setSheetOpen] = useState(false);
  if (loading) return <div className="min-h-screen" />;
  if (!session) return <Login />;
  // 기존 seedDefaults() useEffect는 제거(가계부 생성 시 시드로 대체 — Task 7)
  return (
    /* 기존 레이아웃 그대로 */
  );
}
```

주의: 기존 `useEffect(() => { seedDefaults(); }, [])`와 `import { seedDefaults }`는 제거.

- [ ] **Step 5: 검증(빌드)**

Run: `~/.nvm/versions/node/v22.17.1/bin/npm run build`
Expected: 빌드 성공. (아직 데이터 계층은 Dexie라 로그인 후 화면은 다음 태스크에서 완성)

- [ ] **Step 6: Commit**

```bash
git add src/lib/auth.tsx src/screens/Login.tsx src/main.tsx src/App.tsx
git commit -m "feat(v3): username/password auth + login gate"
```

---

## Task 4: 타입 정리 (id string, Settings 제거)

**Files:**
- Modify: `src/types.ts`

- [ ] **Step 1: 타입 변경**

Modify `src/types.ts`:
- 모든 인터페이스의 `id?: number` → `id?: string`.
- `Transaction`, `Card`, `Member`, `Category`, `IncomeSource`의 `ledgerId: number` → `string`, `cardId?: number` → `string`, `participantMemberIds: number[]` → `string[]`.
- `Transaction.createdAt: number` → `createdAt?: string` (DB 기본값 사용).
- `Ledger`에서 `monthlyIncome`, `fixedIncomeDay` 제거(수입은 incomeSources). `createdAt?: string`.
- `Settings` 인터페이스 제거(현재 가계부는 localStorage로 이동).
- `Category.id?: string`, `Card`의 숫자 필드(paymentDay 등)는 그대로 number.

- [ ] **Step 2: 검증(타입체크는 다음 태스크와 함께)**

이 태스크 단독으로는 `db.ts`가 아직 number id를 쓰므로 타입 에러가 난다. Task 5에서 db.ts를 api.ts로 교체하며 함께 통과시킨다. 여기서는 커밋만.

- [ ] **Step 3: Commit**

```bash
git add src/types.ts
git commit -m "refactor(v3): id number -> string, drop Settings/legacy income"
```

---

## Task 5: 데이터 계층 (db.ts → api.ts, Supabase)

**Files:**
- Delete: `src/lib/db.ts`
- Create: `src/lib/api.ts`
- Modify: `tests/db.test.ts` (삭제)

- [ ] **Step 1: 기존 db 테스트 제거**

Supabase 의존이라 in-repo 테스트 불가. Run: `git rm tests/db.test.ts`

- [ ] **Step 2: api.ts 작성 (현재 가계부는 localStorage)**

Create `src/lib/api.ts`:

```ts
import { supabase } from "./supabase";
import { Transaction, CategoryRule, Ledger, Card, Member, Category, IncomeSource } from "../types";
import { DEFAULT_RULES, DEFAULT_CATEGORIES, DEFAULT_LEDGER_NAME } from "./defaults";

const CUR_KEY = "sb.currentLedgerId";

// --- current ledger (device-local) ---
export function getCurrentLedgerId(): string | null {
  return localStorage.getItem(CUR_KEY);
}
export function setCurrentLedger(id: string) {
  localStorage.setItem(CUR_KEY, id);
}

// --- ledgers ---
export async function listLedgers(): Promise<Ledger[]> {
  const { data } = await supabase.from("ledgers").select("*").order("createdAt");
  return data ?? [];
}
export async function getLedger(id: string): Promise<Ledger | undefined> {
  const { data } = await supabase.from("ledgers").select("*").eq("id", id).maybeSingle();
  return data ?? undefined;
}
export async function createLedger(name: string): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase.from("ledgers")
    .insert({ name, ownerId: user!.id }).select("id").single();
  if (error) throw error;
  const id = data.id as string;
  // 기본 카테고리/규칙 시드 (가계부별)
  await supabase.from("categories").insert(DEFAULT_CATEGORIES.map((c) => ({ ...c, ledgerId: id })));
  await supabase.from("rules").insert(DEFAULT_RULES.map((r) => ({ ...r, ledgerId: id })));
  return id;
}
export async function renameLedger(id: string, name: string) {
  await supabase.from("ledgers").update({ name }).eq("id", id);
}
export async function deleteLedger(id: string) {
  await supabase.from("ledgers").delete().eq("id", id); // 하위는 on delete cascade
}

// 로그인 후 최초 진입 시 가계부가 하나도 없으면 기본 가계부 생성하고 현재로 지정
export async function ensureLedger(): Promise<string> {
  const ledgers = await listLedgers();
  let id = getCurrentLedgerId();
  if (ledgers.length === 0) {
    id = await createLedger(DEFAULT_LEDGER_NAME);
    setCurrentLedger(id);
  } else if (!id || !ledgers.some((l) => l.id === id)) {
    id = ledgers[0].id!;
    setCurrentLedger(id);
  }
  return id!;
}

// --- transactions ---
export async function listTransactions(ledgerId: string): Promise<Transaction[]> {
  const { data } = await supabase.from("transactions").select("*")
    .eq("ledgerId", ledgerId).order("date", { ascending: false });
  return data ?? [];
}
export async function addTransaction(t: Omit<Transaction, "id" | "createdAt">) {
  await supabase.from("transactions").insert(t);
}
export async function updateTransaction(id: string, patch: Partial<Transaction>) {
  await supabase.from("transactions").update(patch).eq("id", id);
}
export async function deleteTransaction(id: string) {
  await supabase.from("transactions").delete().eq("id", id);
}

// --- rules (per ledger) ---
export async function getRules(ledgerId: string): Promise<CategoryRule[]> {
  const { data } = await supabase.from("rules").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function addUserRule(ledgerId: string, keyword: string, category: string) {
  await supabase.from("rules").insert({ ledgerId, keyword, category, source: "user" });
}
export async function deleteRule(id: string) {
  await supabase.from("rules").delete().eq("id", id);
}

// --- categories (per ledger) ---
export async function listCategories(ledgerId: string): Promise<Category[]> {
  const { data } = await supabase.from("categories").select("*").eq("ledgerId", ledgerId).order("name");
  return data ?? [];
}
export async function addCategory(ledgerId: string, name: string, icon = "circle", color = "gray") {
  await supabase.from("categories").insert({ ledgerId, name, icon, color });
}
export async function updateCategory(id: string, ledgerId: string, oldName: string, name: string, icon: string) {
  if (name !== oldName) {
    await supabase.from("transactions").update({ category: name }).eq("ledgerId", ledgerId).eq("category", oldName);
    await supabase.from("rules").update({ category: name }).eq("ledgerId", ledgerId).eq("category", oldName);
  }
  await supabase.from("categories").update({ name, icon }).eq("id", id);
}
export async function countTxByCategory(ledgerId: string, name: string): Promise<number> {
  const { count } = await supabase.from("transactions").select("id", { count: "exact", head: true })
    .eq("ledgerId", ledgerId).eq("category", name);
  return count ?? 0;
}
export async function deleteCategory(id: string, ledgerId: string, name: string) {
  await supabase.from("transactions").update({ category: "기타" }).eq("ledgerId", ledgerId).eq("category", name);
  await supabase.from("rules").delete().eq("ledgerId", ledgerId).eq("category", name);
  await supabase.from("categories").delete().eq("id", id);
}

// --- cards (per ledger) ---
export async function listCards(ledgerId: string): Promise<Card[]> {
  const { data } = await supabase.from("cards").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function getDefaultCard(ledgerId: string): Promise<Card | undefined> {
  const cards = await listCards(ledgerId);
  return cards.find((c) => c.isDefault) ?? cards[0];
}
export async function addCard(card: Omit<Card, "id">) {
  if (card.isDefault) await supabase.from("cards").update({ isDefault: false }).eq("ledgerId", card.ledgerId);
  await supabase.from("cards").insert(card);
}
export async function updateCard(id: string, ledgerId: string, patch: Partial<Card>) {
  if (patch.isDefault) await supabase.from("cards").update({ isDefault: false }).eq("ledgerId", ledgerId);
  await supabase.from("cards").update(patch).eq("id", id);
}
export async function deleteCard(id: string) {
  await supabase.from("cards").delete().eq("id", id);
}

// --- members (per ledger) ---
export async function listMembers(ledgerId: string): Promise<Member[]> {
  const { data } = await supabase.from("members").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function addMember(ledgerId: string, name: string) {
  await supabase.from("members").insert({ ledgerId, name });
}
export async function deleteMember(id: string) {
  await supabase.from("members").delete().eq("id", id);
}

// --- income sources (per ledger) ---
export async function listIncomeSources(ledgerId: string): Promise<IncomeSource[]> {
  const { data } = await supabase.from("incomeSources").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function addIncomeSource(ledgerId: string, name: string, amount: number, day: number) {
  await supabase.from("incomeSources").insert({ ledgerId, name, amount, day });
}
export async function updateIncomeSource(id: string, patch: Partial<IncomeSource>) {
  await supabase.from("incomeSources").update(patch).eq("id", id);
}
export async function deleteIncomeSource(id: string) {
  await supabase.from("incomeSources").delete().eq("id", id);
}
```

- [ ] **Step 3: db.ts 삭제**

Run: `git rm src/lib/db.ts`
(다음 태스크에서 모든 import를 api로 교체하기 전까지 타입체크는 실패 상태 — Task 8 끝에서 통과.)

- [ ] **Step 4: Commit**

```bash
git add src/lib/api.ts
git commit -m "feat(v3): supabase data layer (api.ts), remove dexie db.ts"
```

---

## Task 6: 리액티브 훅 (Supabase fetch + Realtime)

**Files:**
- Rewrite: `src/hooks/useLiveData.ts`

- [ ] **Step 1: useLiveData 재작성**

Rewrite `src/hooks/useLiveData.ts`:

```ts
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { getCurrentLedgerId, getLedger, ensureLedger } from "../lib/api";
import { Ledger } from "../types";

// 현재 가계부 id (localStorage). 로그인 후 최초 진입 시 ensureLedger로 보장.
export function useCurrentLedgerId(): string | null {
  const [id, setId] = useState<string | null>(getCurrentLedgerId());
  useEffect(() => {
    let alive = true;
    ensureLedger().then((lid) => { if (alive) setId(lid); });
    const onChange = () => setId(getCurrentLedgerId());
    window.addEventListener("ledgerchange", onChange);
    return () => { alive = false; window.removeEventListener("ledgerchange", onChange); };
  }, []);
  return id;
}

// 특정 테이블을 현재 가계부로 필터링해 구독하는 범용 훅
function useTable<T>(table: string, ledgerId: string | null, order?: { col: string; asc?: boolean }): T[] {
  const [rows, setRows] = useState<T[]>([]);
  useEffect(() => {
    if (!ledgerId) { setRows([]); return; }
    let alive = true;
    const fetchRows = async () => {
      let q = supabase.from(table).select("*").eq("ledgerId", ledgerId);
      if (order) q = q.order(order.col, { ascending: order.asc ?? true });
      const { data } = await q;
      if (alive) setRows((data as T[]) ?? []);
    };
    fetchRows();
    const ch = supabase.channel(`${table}:${ledgerId}`)
      .on("postgres_changes", { event: "*", schema: "public", table, filter: `ledgerId=eq.${ledgerId}` }, fetchRows)
      .subscribe();
    return () => { alive = false; supabase.removeChannel(ch); };
  }, [table, ledgerId, order?.col, order?.asc]);
  return rows;
}

export function useCurrentLedger(): Ledger | undefined {
  const id = useCurrentLedgerId();
  const [ledger, setLedger] = useState<Ledger | undefined>();
  useEffect(() => {
    if (!id) { setLedger(undefined); return; }
    let alive = true;
    getLedger(id).then((l) => { if (alive) setLedger(l); });
    return () => { alive = false; };
  }, [id]);
  return ledger;
}

export function useLedgers(): Ledger[] {
  const [rows, setRows] = useState<Ledger[]>([]);
  useEffect(() => {
    let alive = true;
    const fetchRows = async () => {
      const { data } = await supabase.from("ledgers").select("*").order("createdAt");
      if (alive) setRows((data as Ledger[]) ?? []);
    };
    fetchRows();
    const ch = supabase.channel("ledgers").on("postgres_changes",
      { event: "*", schema: "public", table: "ledgers" }, fetchRows).subscribe();
    return () => { alive = false; supabase.removeChannel(ch); };
  }, []);
  return rows;
}

export function useTransactions() {
  const id = useCurrentLedgerId();
  return useTable<import("../types").Transaction>("transactions", id, { col: "date", asc: false });
}
export function useCards() {
  const id = useCurrentLedgerId();
  return useTable<import("../types").Card>("cards", id);
}
export function useCategories() {
  const id = useCurrentLedgerId();
  return useTable<import("../types").Category>("categories", id, { col: "name" });
}
export function useMembers() {
  const id = useCurrentLedgerId();
  return useTable<import("../types").Member>("members", id);
}
export function useIncomeSources() {
  const id = useCurrentLedgerId();
  return useTable<import("../types").IncomeSource>("incomeSources", id);
}
```

주의: `setCurrentLedger` 후에는 `window.dispatchEvent(new Event("ledgerchange"))`를 호출해야 화면이 새 가계부로 갱신됨(LedgerSwitcher에서 처리 — Task 8).

- [ ] **Step 2: Commit**

```bash
git add src/hooks/useLiveData.ts
git commit -m "feat(v3): reactive hooks via supabase fetch + realtime"
```

---

## Task 7: 화면 배선 (import 교체, 시그니처 반영, 백업 제거, 로그아웃)

각 파일에서 `../lib/db` → `../lib/api`로 바꾸고, 아래 시그니처 변경을 반영한다. 카테고리/규칙이 **가계부별**이 되며 여러 호출이 `ledgerId` 인자를 받는다. 현재 가계부는 `useCurrentLedgerId()` 훅 또는 `getCurrentLedgerId()`로 얻는다.

**Files:** `src/components/QuickAddSheet.tsx`, `src/screens/Transactions.tsx`, `src/screens/Categories.tsx`, `src/screens/Cards.tsx`, `src/screens/Settings.tsx`, `src/components/LedgerSwitcher.tsx`, `src/screens/Home.tsx`, `src/screens/Calendar.tsx`

- [ ] **Step 1: QuickAddSheet.tsx**

- import를 `api`로 변경: `import { addTransaction, updateTransaction, getRules, getCurrentLedgerId, listCards, getDefaultCard, listMembers } from "../lib/api";`
- `getRules()` → `getRules(lid)` (effect에서 `getCurrentLedgerId()`로 lid 얻은 뒤 호출). `getCurrentLedgerId()`는 이제 **동기**(localStorage)이므로 `const lid = getCurrentLedgerId();` 형태로 사용.
- effect 예:

```tsx
useEffect(() => {
  const lid = getCurrentLedgerId();
  if (lid) {
    getRules(lid).then(setRules);
    listCards(lid).then(setCards);
    if (!editTx) getDefaultCard(lid).then((c) => setCardId(c?.id));
    listMembers(lid).then(setMembers);
  }
  inputRef.current?.focus();
}, []);
```

- `save()`에서 `const ledgerId = getCurrentLedgerId(); if (!ledgerId) return;` (동기). `addTransaction`은 `createdAt` 없이 호출(타입에서 제외됨). `updateTransaction(editTx.id!, fields)`는 그대로.

- [ ] **Step 2: Transactions.tsx**

- import `deleteTransaction` from `../lib/api`. 나머지 로직 동일(useTransactions/useMembers/useCategories 그대로). `t.id!`가 string이 되지만 로직 변화 없음.

- [ ] **Step 3: Categories.tsx**

- import from `api`: `addCategory, updateCategory, deleteCategory, countTxByCategory, addUserRule, deleteRule`.
- 규칙 목록은 이제 현재 가계부 것: `const lid = useCurrentLedgerId();` 추가. `db.rules.toArray()` 직접 쿼리를 제거하고 `useLiveQuery` 대신 규칙도 훅으로. 간단히: 규칙 목록용 훅을 useLiveData에 추가하지 않고 이 화면에서 `getRules(lid)` + Realtime은 생략하고 저장/삭제 후 재조회. 구현:

```tsx
const lid = useCurrentLedgerId();
const [rules, setRules] = useState<CategoryRule[]>([]);
useEffect(() => { if (lid) getRules(lid).then(setRules); }, [lid]);
const reloadRules = () => { if (lid) getRules(lid).then(setRules); };
```

- `addCategory(name, icon)` → `addCategory(lid!, name, icon)`.
- `updateCategory(id, oldName, name, icon)` → `updateCategory(id, lid!, oldName, name, icon)`.
- `deleteCategory(id, name)` → `deleteCategory(id, lid!, name)`; `countTxByCategory(name)` → `countTxByCategory(lid!, name)`.
- `addUserRule(kw, cat)` → `await addUserRule(lid!, kw, cat); reloadRules();`
- `deleteRule(id)` → `await deleteRule(id); reloadRules();`
- `import { db } ...`와 `useLiveQuery` 제거.

- [ ] **Step 4: Cards.tsx**

- import from `api`: `updateTransaction, addCard, updateCard, deleteCard, getCurrentLedgerId`.
- `add()`에서 `getCurrentLedgerId()` 동기 사용: `const lid = getCurrentLedgerId(); if (name && lid) addCard({ ledgerId: lid, ... });`
- `updateCard(c.id!, { ... })` → 기본카드 처리를 위해 `updateCard(c.id!, c.ledgerId, { ... })`로 시그니처 변경 반영.

- [ ] **Step 5: Settings.tsx (백업 제거 + 로그아웃)**

- import from `api`: `getCurrentLedgerId, addMember, deleteMember, addIncomeSource, updateIncomeSource, deleteIncomeSource`.
- `exportJSON/importJSON` import 및 백업/불러오기 버튼·`<input type=file>`·`download`/`upload` 함수 **제거**.
- `getCurrentLedgerId()`는 동기이므로 멤버/수입 추가 시 `const lid = getCurrentLedgerId();` 사용.
- 로그아웃 버튼 추가(맨 아래):

```tsx
import { useAuth } from "../lib/auth";
// ...
const { signOut } = useAuth();
// JSX 맨 아래:
<button onClick={signOut} className="w-full flex items-center gap-2 bg-white border border-neutral-200 rounded-xl px-3 py-3 text-sm mt-2 text-red-500">
  <i className="ti ti-logout text-base" aria-hidden="true" /> 로그아웃
</button>
```

- [ ] **Step 6: LedgerSwitcher.tsx**

- import from `api`: `listLedgers`(또는 useLedgers 훅 사용), `createLedger`, `renameLedger`, `deleteLedger`, `setCurrentLedger`.
- 가계부 전환 시: `setCurrentLedger(id); window.dispatchEvent(new Event("ledgerchange"));`
- 가계부 생성: `const id = await createLedger(name); setCurrentLedger(id); window.dispatchEvent(new Event("ledgerchange"));`
- (파일의 기존 로직 구조 유지, db 호출만 api로 교체하고 async/await 적용.)

- [ ] **Step 7: Home.tsx / Calendar.tsx**

- 이 두 화면은 훅(useTransactions/useIncomeSources/useCurrentLedger/useCategories)만 쓰므로 **import 변경 불필요**(직접 db import 없음). 확인만.

- [ ] **Step 8: 타입체크 + 빌드**

Run: `~/.nvm/versions/node/v22.17.1/bin/npm run build`
Expected: 타입 에러 없이 성공. 에러가 있으면 남은 `db` import나 시그니처 불일치를 수정.

- [ ] **Step 9: 순수 로직 테스트**

Run: `~/.nvm/versions/node/v22.17.1/bin/npx vitest run`
Expected: parser/categorizer/billing/format/aggregate 테스트 통과(db 테스트는 제거됨).

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "feat(v3): wire screens to supabase api, remove backup UI, add logout"
```

---

## Task 8: 배포 환경 + 2기기 수동 검증

**Files:**
- Modify: `.github/workflows/deploy.yml`

- [ ] **Step 1: GitHub Actions에 env 주입**

Modify `.github/workflows/deploy.yml` — Build 스텝의 `env`에 추가:

```yaml
      - name: Build
        run: npm run build
        env:
          BASE_PATH: /simple-budget/
          VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}
          VITE_SUPABASE_ANON_KEY: ${{ secrets.VITE_SUPABASE_ANON_KEY }}
```

사용자 안내: repo Settings → Secrets and variables → Actions에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 등록.

- [ ] **Step 2: 로컬 dev 검증 (1기기)**

Run: `~/.nvm/versions/node/v22.17.1/bin/npm run dev`
브라우저에서: 가입 → 자동 로그인 → 지출 추가 → 새로고침해도 유지되는지(Supabase 저장) 확인. 카테고리/카드/수입/멤버 CRUD 확인. 로그아웃 → 재로그인 시 데이터 유지 확인.

- [ ] **Step 3: 2기기(또는 2브라우저) 동기화 검증**

같은 계정으로 PC 브라우저와 폰(또는 시크릿창)에서 로그인 → 한쪽에서 지출 추가 시 다른 쪽에 (Realtime으로) 반영되는지 확인.

- [ ] **Step 4: RLS 격리 검증**

다른 계정 B로 가입 → A의 데이터가 보이지 않는지 확인(가계부/거래 비어 있음).

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/deploy.yml
git commit -m "chore(v3): inject supabase env in pages deploy"
```

---

## Self-Review 결과

- **스펙 커버리지:** 인증(Task 3), 스키마+RLS(Task 1), 데이터계층(Task 5), 훅/Realtime(Task 6), 가계부별 카테고리/규칙(Task 5·7), 현재가계부 localStorage(Task 5·6), 백업 숨김+로그아웃(Task 7), 새로 시작(마이그레이션 없음), 배포 env(Task 8) — 모두 태스크 존재.
- **플레이스홀더:** 없음(코드/명령/SQL 실제 내용 포함).
- **타입 일관성:** id string 전면 적용, `updateCard`/`updateCategory`/`deleteCategory`/`countTxByCategory`/`addUserRule`/`getRules`/`addCategory`가 `ledgerId`를 받도록 api.ts 정의와 Task 7 호출부가 일치. `getCurrentLedgerId`는 동기(localStorage)로 통일.

## 알려진 한계 (2단계에서 처리)
- 공유/멤버 계정/초대/가계부별 별명 없음(소유자 전용 RLS).
- 오프라인 미지원(네트워크 필요).
- 비밀번호 복구 수단 없음.
- 백업/export UI 없음(추후 서버 export).
