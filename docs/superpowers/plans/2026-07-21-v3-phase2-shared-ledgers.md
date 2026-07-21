# v3 Phase 2 — Shared Ledgers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 한 가계부를 여러 계정이 함께 쓰게 한다 — 계정 이름, 가계부별 별명, 초대코드→참여요청→멤버수락, 멤버 기반 RLS.

**Architecture:** Supabase에 멤버십(`ledger_members`)·초대(`ledger_invites`)·요청(`join_requests`) 테이블과 SECURITY DEFINER RPC(`request_join`/`approve_join`/`reject_join`/`transfer_ownership`)를 두고, 전체 RLS를 소유자 전용 → 멤버 기반으로 재작성한다. 프런트는 계정이름/프로필 → 멤버십/별명 → 초대/요청/수락 → 참여자 모델 전환 → 관리 순으로 얹는다.

**Tech Stack:** React 18, Vite, TypeScript, Tailwind, @supabase/supabase-js v2, Postgres(RLS + plpgsql RPC).

> **검증 방식:** Supabase 통합이라 in-repo 유닛은 순수 로직만. 나머지는 **타입체크·빌드 게이트 + 2계정 수동 검증**. 각 태스크의 "검증"을 반드시 수행.
> **컬럼 명명:** Phase 1과 동일하게 camelCase(따옴표) 컬럼. id는 uuid(string).
> **사용자 수행(대시보드):** Task 1의 SQL을 Supabase SQL Editor에서 실행해야 이후 태스크가 동작한다.

---

## File Structure

- Create `supabase/phase2-migration.sql` — 기존 DB에 적용할 마이그레이션(테이블·RLS·RPC)
- Modify `supabase/schema.sql` — 신규 설치용 정식 스키마도 Phase 2 반영(동기화)
- Modify `src/types.ts` — `LedgerMember`,`JoinRequest`,`Invite`,`Profile` 타입; transaction `createdBy`; `Member`(이름-only) 제거
- Modify `src/lib/auth.tsx` — signUp에 이름(user_metadata), 계정 email/이름 노출
- Modify `src/lib/api.ts` — 프로필·멤버십·초대·요청 API + createLedger owner 멤버십 + ensureProfile(name)
- Modify `src/hooks/useLiveData.ts` — `useMembers`(계정 멤버), `useMyMembership`, `usePendingRequests`, `useMyProfile`
- Modify `src/screens/Login.tsx` — 회원가입 이름 필드
- Modify `src/screens/Settings.tsx` — 내 계정(이름/이메일) + 멤버 섹션(목록·초대·대기요청·나가기/삭제·이양)
- Create `src/components/InviteSheet.tsx` — 초대 코드 생성(타이머·연장·복사·공유)
- Create `src/components/JoinSheet.tsx` — 코드+별명 입력 → 승인 대기
- Modify `src/components/LedgerSwitcher.tsx` — "초대 코드로 참여" 진입
- Modify `src/components/QuickAddSheet.tsx` — 참여자=계정 멤버, includesMe 제거
- Modify `src/screens/Transactions.tsx`, `src/screens/Calendar.tsx` — createdBy/참여자 별명, "(나간 멤버)"

---

## Task 1: Supabase 마이그레이션 (스키마 · RLS · RPC)

**Files:**
- Create: `supabase/phase2-migration.sql`
- Modify: `supabase/schema.sql`

- [ ] **Step 1: 마이그레이션 SQL 작성**

Create `supabase/phase2-migration.sql`:

```sql
-- 1) 계정 이름
alter table profiles add column if not exists name text;

-- 2) 멤버십
create table ledger_members (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  "userId" uuid not null references profiles(id) on delete cascade,
  nickname text not null,
  role text not null default 'member',
  "createdAt" timestamptz not null default now(),
  unique("ledgerId","userId")
);
create index on ledger_members ("ledgerId");
create index on ledger_members ("userId");

-- 3) 초대 코드 (만료형, 만료 시간 내 다회)
create table ledger_invites (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  code text not null,
  "createdBy" uuid not null references profiles(id) on delete cascade,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now()
);
-- 활성(미만료) 코드 유니크: 부분 인덱스로는 시간 비교 불가 → 앱/RPC에서 생성 시 충돌 검사 + 아래 유니크로 동일코드 동시존재 방지
create unique index ledger_invites_code_key on ledger_invites (code);

-- 4) 참여 요청
create table join_requests (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  "userId" uuid not null references profiles(id) on delete cascade,
  nickname text not null,
  name text,
  email text,
  status text not null default 'pending',
  "createdAt" timestamptz not null default now(),
  "decidedBy" uuid,
  "decidedAt" timestamptz
);
create unique index join_requests_pending_key on join_requests ("ledgerId","userId") where status = 'pending';

-- 5) 거래에 createdBy 추가, includesMe 제거, 참여자 태그 초기화(이름-only 참조였음)
alter table transactions add column if not exists "createdBy" uuid references ledger_members(id) on delete set null;
alter table transactions drop column if exists "includesMe";
update transactions set "participantMemberIds" = '{}';

-- 6) 기존 가계부에 소유자 멤버십 백필
insert into ledger_members ("ledgerId","userId",nickname,role)
select l.id, l."ownerId", coalesce(p.name, '나'), 'owner'
from ledgers l left join profiles p on p.id = l."ownerId"
on conflict ("ledgerId","userId") do nothing;

-- 7) 이름-only members 테이블 제거
drop table if exists members;

-- 8) RLS 헬퍼 (정책 재귀 방지 위해 SECURITY DEFINER)
create or replace function is_ledger_member(lid uuid) returns boolean
  language sql security definer stable as $$
  select exists(select 1 from ledger_members m where m."ledgerId" = lid and m."userId" = auth.uid());
$$;
create or replace function is_ledger_owner(lid uuid) returns boolean
  language sql security definer stable as $$
  select exists(select 1 from ledger_members m where m."ledgerId" = lid and m."userId" = auth.uid() and m.role = 'owner');
$$;
create or replace function my_member_id(lid uuid) returns uuid
  language sql security definer stable as $$
  select id from ledger_members where "ledgerId" = lid and "userId" = auth.uid();
$$;

-- 9) 기존(소유자 전용) 정책 제거 후 멤버 기반으로 재작성
drop policy if exists "own ledgers" on ledgers;
drop policy if exists "own incomeSources" on "incomeSources";
drop policy if exists "own cards" on cards;
drop policy if exists "own categories" on categories;
drop policy if exists "own rules" on rules;
drop policy if exists "own transactions" on transactions;

create policy "member ledgers select" on ledgers for select using (is_ledger_member(id));
create policy "member ledgers insert" on ledgers for insert with check ("ownerId" = auth.uid());
create policy "member ledgers update" on ledgers for update using (is_ledger_member(id)) with check (is_ledger_member(id));
create policy "owner ledgers delete" on ledgers for delete using (is_ledger_owner(id));

-- 하위 공용 데이터: 멤버면 전부 가능
create policy "member incomeSources" on "incomeSources" for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));
create policy "member cards" on cards for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));
create policy "member categories" on categories for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));
create policy "member rules" on rules for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));

-- 거래: 조회/추가는 멤버, 수정/삭제는 (소유자 or 본인이 입력한 것)
create policy "member tx select" on transactions for select using (is_ledger_member("ledgerId"));
create policy "member tx insert" on transactions for insert with check (is_ledger_member("ledgerId"));
create policy "member tx update" on transactions for update
  using (is_ledger_member("ledgerId") and (is_ledger_owner("ledgerId") or "createdBy" = my_member_id("ledgerId")));
create policy "member tx delete" on transactions for delete
  using (is_ledger_member("ledgerId") and (is_ledger_owner("ledgerId") or "createdBy" = my_member_id("ledgerId")));

-- 멤버십
alter table ledger_members enable row level security;
create policy "members select" on ledger_members for select using (is_ledger_member("ledgerId"));
create policy "members insert self" on ledger_members for insert with check ("userId" = auth.uid());
create policy "members update self" on ledger_members for update using ("userId" = auth.uid()) with check ("userId" = auth.uid());
create policy "members delete" on ledger_members for delete using (is_ledger_owner("ledgerId") or "userId" = auth.uid());

-- 초대
alter table ledger_invites enable row level security;
create policy "invites member select" on ledger_invites for select using (is_ledger_member("ledgerId"));
create policy "invites member insert" on ledger_invites for insert with check (is_ledger_member("ledgerId") and "createdBy" = auth.uid());
create policy "invites member delete" on ledger_invites for delete using (is_ledger_member("ledgerId"));

-- 요청: 본인 요청 조회/취소 + 그 가계부 멤버 조회
alter table join_requests enable row level security;
create policy "requests own select" on join_requests for select using ("userId" = auth.uid() or is_ledger_member("ledgerId"));
create policy "requests own cancel" on join_requests for delete using ("userId" = auth.uid());

-- 10) RPC (SECURITY DEFINER)
create or replace function request_join(p_code text, p_nickname text) returns uuid
  language plpgsql security definer as $$
declare v_lid uuid; v_name text; v_email text;
begin
  select "ledgerId" into v_lid from ledger_invites where code = p_code and "expiresAt" > now() limit 1;
  if v_lid is null then raise exception 'invalid_or_expired'; end if;
  if exists(select 1 from ledger_members where "ledgerId" = v_lid and "userId" = auth.uid()) then raise exception 'already_member'; end if;
  select name into v_name from profiles where id = auth.uid();
  select email into v_email from auth.users where id = auth.uid();
  insert into join_requests ("ledgerId","userId",nickname,name,email,status)
    values (v_lid, auth.uid(), p_nickname, v_name, v_email, 'pending')
    on conflict ("ledgerId","userId") where status = 'pending'
    do update set nickname = excluded.nickname, "createdAt" = now();
  return v_lid;
end $$;

create or replace function approve_join(p_request_id uuid) returns void
  language plpgsql security definer as $$
declare r join_requests%rowtype;
begin
  select * into r from join_requests where id = p_request_id;
  if r is null or r.status <> 'pending' then raise exception 'not_pending'; end if;
  if not exists(select 1 from ledger_members where "ledgerId" = r."ledgerId" and "userId" = auth.uid()) then raise exception 'not_member'; end if;
  insert into ledger_members ("ledgerId","userId",nickname,role) values (r."ledgerId", r."userId", r.nickname, 'member')
    on conflict ("ledgerId","userId") do nothing;
  update join_requests set status = 'approved', "decidedBy" = auth.uid(), "decidedAt" = now() where id = p_request_id;
end $$;

create or replace function reject_join(p_request_id uuid) returns void
  language plpgsql security definer as $$
declare r join_requests%rowtype;
begin
  select * into r from join_requests where id = p_request_id;
  if r is null or r.status <> 'pending' then raise exception 'not_pending'; end if;
  if not exists(select 1 from ledger_members where "ledgerId" = r."ledgerId" and "userId" = auth.uid()) then raise exception 'not_member'; end if;
  update join_requests set status = 'rejected', "decidedBy" = auth.uid(), "decidedAt" = now() where id = p_request_id;
end $$;

create or replace function transfer_ownership(p_ledger_id uuid, p_target_user uuid) returns void
  language plpgsql security definer as $$
begin
  if not exists(select 1 from ledger_members where "ledgerId" = p_ledger_id and "userId" = auth.uid() and role = 'owner') then raise exception 'not_owner'; end if;
  update ledger_members set role = 'member' where "ledgerId" = p_ledger_id and "userId" = auth.uid();
  update ledger_members set role = 'owner' where "ledgerId" = p_ledger_id and "userId" = p_target_user;
  update ledgers set "ownerId" = p_target_user where id = p_ledger_id;
end $$;
```

- [ ] **Step 2: schema.sql 동기화**

`supabase/schema.sql`에도 위 테이블/컬럼/정책/RPC를 반영(신규 설치가 동일 상태가 되도록). Phase 1의 members 테이블 정의·`transactions.includesMe`·소유자 전용 정책은 제거하고 위 내용으로 대체. (내용은 Step 1과 동일 — 신규 설치라 `alter/backfill/drop` 대신 `create table`에 최종 컬럼 반영)

- [ ] **Step 3: 사용자에게 실행 안내 + 커밋**

사용자가 Supabase SQL Editor에서 `phase2-migration.sql`을 실행. 그다음:
```bash
git add supabase/phase2-migration.sql supabase/schema.sql
git commit -m "chore(v3-p2): shared-ledger schema, member-based RLS, RPCs"
```

---

## Task 2: 타입 정리

**Files:** Modify `src/types.ts`

- [ ] **Step 1: 타입 변경**

- `Member`(이름-only) 인터페이스 **제거**.
- 추가/변경:

```ts
export interface Profile {
  id: string;
  name?: string;
}
export type LedgerRole = "owner" | "member";
export interface LedgerMember {
  id?: string;
  ledgerId: string;
  userId: string;
  nickname: string;
  role: LedgerRole;
  createdAt?: string;
}
export interface JoinRequest {
  id?: string;
  ledgerId: string;
  userId: string;
  nickname: string;
  name?: string;
  email?: string;
  status: "pending" | "approved" | "rejected";
  createdAt?: string;
}
```
- `Transaction`: `participantMemberIds: string[]` 의미를 **ledger_members id**로(타입 동일), `createdBy?: string` 추가, `includesMe` **제거**.

- [ ] **Step 2: 커밋** (빌드는 Task 3~에서 함께 통과)
```bash
git add src/types.ts && git commit -m "refactor(v3-p2): member/profile types, tx.createdBy, drop name-only Member"
```

---

## Task 3: 계정 이름 (회원가입 · 프로필 · 설정)

**Files:** Modify `src/lib/auth.tsx`, `src/lib/api.ts`, `src/screens/Login.tsx`, `src/hooks/useLiveData.ts`, `src/screens/Settings.tsx`

- [ ] **Step 1: auth.signUp에 이름 전달**

`src/lib/auth.tsx` — signUp 시그니처에 name 추가하고 user_metadata로 저장:
```tsx
async function signUp(email: string, password: string, name: string): Promise<boolean> {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(), password,
    options: { emailRedirectTo: redirectUrl, data: { name: name.trim() } },
  });
  if (error) { /* 기존 한글 에러 매핑 유지 */ throw mapSignupError(error); }
  return !!data.session;
}
```
컨텍스트 타입 `signUp: (email, password, name) => Promise<boolean>`로 갱신. (기존 에러 매핑 로직은 `mapSignupError`로 추출하거나 인라인 유지)

- [ ] **Step 2: 프로필 API (이름 읽기/쓰기, ensureProfile가 name 세팅)**

`src/lib/api.ts` — `ensureProfile`를 name까지 반영하고 프로필 API 추가:
```ts
export async function ensureProfile() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const name = (user.user_metadata as { name?: string })?.name ?? null;
  await supabase.from("profiles").upsert({ id: user.id, name }, { onConflict: "id" });
}
export async function getMyProfile(): Promise<{ id: string; name: string | null; email: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { id: "", name: null, email: null };
  const { data } = await supabase.from("profiles").select("name").eq("id", user.id).maybeSingle();
  return { id: user.id, name: data?.name ?? null, email: user.email ?? null };
}
export async function updateMyName(name: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (user) await supabase.from("profiles").update({ name: name.trim() }).eq("id", user.id);
}
```
주의: `ensureProfile`의 upsert가 기존 name을 null로 덮지 않도록 — 최초 생성 시에만 name 반영. 안전하게:
```ts
export async function ensureProfile() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { data: existing } = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (existing) return;
  const name = (user.user_metadata as { name?: string })?.name ?? null;
  await supabase.from("profiles").insert({ id: user.id, name });
}
```

- [ ] **Step 3: 회원가입 이름 필드**

`src/screens/Login.tsx` — signup 모드에 이름 입력 추가(이메일 위). state `const [name,setName]=useState("")`. signup 제출 시 `signUp(email, pw, name)`. `canSubmit`에 `name.trim()` 추가. 이름 input:
```tsx
{isSignup && (
  <input className={`${INPUT} mb-2.5`} value={name} onChange={(e)=>setName(e.target.value)} placeholder="이름 (표시 이름)" />
)}
```

- [ ] **Step 4: 내 계정 훅 + 설정 UI**

`src/hooks/useLiveData.ts` — 추가:
```ts
import { getMyProfile } from "../lib/api";
export function useMyProfile() {
  const [p, setP] = useState<{ id: string; name: string | null; email: string | null }>({ id: "", name: null, email: null });
  useEffect(() => { let a = true; getMyProfile().then((v) => { if (a) setP(v); }); return () => { a = false; }; }, []);
  return p;
}
```
`src/screens/Settings.tsx` — 맨 위에 "내 계정" 카드:
```tsx
import { useMyProfile } from "../hooks/useLiveData";
import { updateMyName } from "../lib/api";
// ...
const me = useMyProfile();
// JSX (헤더 아래 첫 카드):
<div className="bg-white border border-neutral-200 rounded-xl p-4 mb-3">
  <p className="text-[11px] text-neutral-500 mb-2">내 계정</p>
  <div className="flex items-center gap-2 mb-1.5">
    <span className="text-[11px] text-neutral-400 w-10">이름</span>
    <input defaultValue={me.name ?? ""} placeholder="이름" key={me.id}
      className="flex-1 text-sm outline-none border-b border-transparent focus:border-neutral-300"
      onBlur={(e) => updateMyName(e.target.value)} />
  </div>
  <div className="flex items-center gap-2">
    <span className="text-[11px] text-neutral-400 w-10">이메일</span>
    <span className="flex-1 text-sm text-neutral-500">{me.email}</span>
  </div>
</div>
```

- [ ] **Step 5: 검증 + 커밋**

Run: `~/.nvm/versions/node/v22.17.1/bin/npm run build` → 성공.
2계정 준비를 위해 실기기 확인은 Task 8에서. 여기선 빌드만.
```bash
git add -A && git commit -m "feat(v3-p2): account name (signup + profile settings)"
```

---

## Task 4: 멤버십 + 가계부별 별명

**Files:** Modify `src/lib/api.ts`, `src/hooks/useLiveData.ts`, `src/screens/Settings.tsx`

- [ ] **Step 1: createLedger가 owner 멤버십 생성**

`src/lib/api.ts` — createLedger 수정(기존 카테고리/규칙 시드 유지):
```ts
export async function createLedger(name: string): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase.from("ledgers").insert({ name, ownerId: user!.id }).select("id").single();
  if (error) throw error;
  const id = data.id as string;
  const prof = await supabase.from("profiles").select("name").eq("id", user!.id).maybeSingle();
  await supabase.from("ledger_members").insert({ ledgerId: id, userId: user!.id, nickname: prof.data?.name ?? "나", role: "owner" });
  await supabase.from("categories").insert(DEFAULT_CATEGORIES.map((c) => ({ ...c, ledgerId: id })));
  await supabase.from("rules").insert(DEFAULT_RULES.map((r) => ({ ...r, ledgerId: id })));
  touch();
  return id;
}
```

- [ ] **Step 2: 멤버 API**

`src/lib/api.ts` — 이름-only member API 제거하고 계정 멤버 API 추가:
```ts
export async function listLedgerMembers(ledgerId: string): Promise<LedgerMember[]> {
  const { data } = await supabase.from("ledger_members").select("*").eq("ledgerId", ledgerId).order("createdAt");
  return data ?? [];
}
export async function updateMyNickname(memberId: string, nickname: string) {
  await supabase.from("ledger_members").update({ nickname }).eq("id", memberId); touch();
}
export async function removeMember(memberId: string) {
  await supabase.from("ledger_members").delete().eq("id", memberId); touch();
}
export async function leaveLedger(memberId: string) {
  await supabase.from("ledger_members").delete().eq("id", memberId);
  localStorage.removeItem("sb.currentLedgerId"); touch();
}
export async function transferOwnership(ledgerId: string, targetUserId: string) {
  const { error } = await supabase.rpc("transfer_ownership", { p_ledger_id: ledgerId, p_target_user: targetUserId });
  if (error) throw error; touch();
}
```
`import { LedgerMember } from "../types";` 추가. 기존 `addMember/deleteMember/listMembers`(이름-only) 제거.

- [ ] **Step 3: 훅 (멤버·내 멤버십)**

`src/hooks/useLiveData.ts` — 기존 `useMembers`를 계정 멤버로 바꾸고 내 멤버십 추가:
```ts
import { LedgerMember } from "../types";
export function useMembers() {           // 이제 계정 멤버(ledger_members)
  const id = useCurrentLedgerId();
  return useTable<LedgerMember>("ledger_members", id, "createdAt");
}
export function useMyMembership(): LedgerMember | undefined {
  const members = useMembers();
  const [uid, setUid] = useState<string | null>(null);
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setUid(data.user?.id ?? null)); }, []);
  return members.find((m) => m.userId === uid);
}
```

- [ ] **Step 4: 설정 — 멤버 목록 + 내 별명**

`src/screens/Settings.tsx` — 이름-only 구성원 섹션을 **멤버 섹션**으로 교체:
```tsx
import { useMembers, useMyMembership } from "../hooks/useLiveData";
import { updateMyNickname } from "../lib/api";
// ...
const members = useMembers();
const mine = useMyMembership();
// JSX:
<div className="bg-white border border-neutral-200 rounded-xl overflow-hidden mb-3">
  <p className="px-3 py-2.5 text-[11px] text-neutral-500 border-b border-neutral-200">멤버</p>
  {members.map((m) => (
    <div key={m.id} className="flex items-center gap-2 px-3 py-2 text-sm border-b border-neutral-100 last:border-0">
      {m.id === mine?.id ? (
        <input defaultValue={m.nickname} className="flex-1 outline-none border-b border-transparent focus:border-neutral-300"
          onBlur={(e) => e.target.value.trim() && updateMyNickname(m.id!, e.target.value.trim())} />
      ) : (
        <span className="flex-1">{m.nickname}</span>
      )}
      {m.role === "owner" && <span className="text-[10px] text-[color:var(--accent)] bg-[color:var(--bg-accent)] rounded-full px-2 py-0.5">소유자</span>}
      {m.id === mine?.id && <span className="text-[10px] text-neutral-400">나</span>}
    </div>
  ))}
</div>
```

- [ ] **Step 5: 빌드 + 커밋**

Run build → 성공(다른 화면의 이름-only member 참조가 있으면 Task 6에서 정리되지만, 여기서 깨지면 임시로 QuickAddSheet의 members 사용부를 계정 멤버로 맞춰 컴파일 통과시킬 것 — Task 6에서 최종화).
```bash
git add -A && git commit -m "feat(v3-p2): ledger membership + per-ledger nickname"
```

---

## Task 5: 초대 코드 · 참여 요청 · 수락/거절

**Files:** Modify `src/lib/api.ts`, `src/hooks/useLiveData.ts`; Create `src/components/InviteSheet.tsx`, `src/components/JoinSheet.tsx`; Modify `src/screens/Settings.tsx`, `src/components/LedgerSwitcher.tsx`, `src/App.tsx`

- [ ] **Step 1: 초대/요청 API**

`src/lib/api.ts` 추가:
```ts
import { JoinRequest } from "../types";
const gen8 = () => String(Math.floor(10000000 + Math.random() * 90000000)); // 8자리
export async function createInvite(ledgerId: string): Promise<{ code: string; expiresAt: string }> {
  const { data: { user } } = await supabase.auth.getUser();
  const code = gen8();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const { error } = await supabase.from("ledger_invites").insert({ ledgerId, code, createdBy: user!.id, expiresAt });
  if (error) return createInvite(ledgerId); // 코드 충돌 시 재시도
  touch();
  return { code, expiresAt };
}
export async function requestJoin(code: string, nickname: string): Promise<void> {
  const { error } = await supabase.rpc("request_join", { p_code: code, p_nickname: nickname });
  if (error) {
    if (error.message.includes("already_member")) throw new Error("이미 참여 중인 가계부예요.");
    if (error.message.includes("invalid_or_expired")) throw new Error("코드가 없거나 만료됐어요.");
    throw new Error("참여 요청에 실패했어요.");
  }
}
export async function listPendingRequests(ledgerId: string): Promise<JoinRequest[]> {
  const { data } = await supabase.from("join_requests").select("*").eq("ledgerId", ledgerId).eq("status", "pending").order("createdAt");
  return data ?? [];
}
export async function approveJoin(id: string) { const { error } = await supabase.rpc("approve_join", { p_request_id: id }); if (error) throw error; touch(); }
export async function rejectJoin(id: string) { const { error } = await supabase.rpc("reject_join", { p_request_id: id }); if (error) throw error; touch(); }
export async function myPendingRequests(): Promise<JoinRequest[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase.from("join_requests").select("*").eq("userId", user.id).eq("status", "pending");
  return data ?? [];
}
export async function cancelMyRequest(id: string) { await supabase.from("join_requests").delete().eq("id", id); touch(); }
```
`Math.random`/`Date.now`는 앱(브라우저) 코드라 사용 가능(워크플로 스크립트 제약과 무관).

- [ ] **Step 2: 대기요청 훅**

`src/hooks/useLiveData.ts`:
```ts
import { JoinRequest } from "../types";
export function usePendingRequests(): JoinRequest[] {
  const id = useCurrentLedgerId();
  const [rows, setRows] = useState<JoinRequest[]>([]);
  useEffect(() => {
    if (!id) { setRows([]); return; }
    let a = true;
    const f = async () => { const { data } = await supabase.from("join_requests").select("*").eq("ledgerId", id).eq("status", "pending").order("createdAt"); if (a) setRows((data as JoinRequest[]) ?? []); };
    f();
    const ch = supabase.channel(`jr:${id}:${crypto.randomUUID()}`).on("postgres_changes", { event: "*", schema: "public", table: "join_requests", filter: `ledgerId=eq.${id}` }, f).subscribe();
    window.addEventListener("datachange", f);
    return () => { a = false; supabase.removeChannel(ch); window.removeEventListener("datachange", f); };
  }, [id]);
  return rows;
}
```

- [ ] **Step 3: InviteSheet (코드 생성 + 타이머 + 연장)**

Create `src/components/InviteSheet.tsx`:
```tsx
import { useEffect, useRef, useState } from "react";
import { createInvite } from "../lib/api";

export default function InviteSheet({ ledgerId, onClose }: { ledgerId: string; onClose: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [left, setLeft] = useState(0);
  const timer = useRef<number | null>(null);

  async function issue() {
    const { code, expiresAt } = await createInvite(ledgerId);
    setCode(code);
    setLeft(Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 1000)));
  }
  useEffect(() => { issue(); }, []);
  useEffect(() => {
    if (left <= 0) return;
    timer.current = window.setInterval(() => setLeft((s) => (s <= 1 ? 0 : s - 1)), 1000);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [left > 0]);

  const mm = Math.floor(left / 60), ss = left % 60;
  const expired = code !== null && left <= 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <p className="text-[15px] font-medium mb-1">멤버 초대</p>
        <p className="text-xs text-neutral-500 mb-4">10분 안에 상대가 이 코드로 참여를 요청할 수 있어요.</p>
        <div className="flex gap-2 items-stretch mb-3">
          <div className="flex-1 bg-[color:var(--bg-accent)] border border-dashed border-[color:var(--accent)] rounded-xl py-4 text-center">
            <span className="text-2xl font-medium tracking-widest text-[color:var(--accent)]">{code ?? "…"}</span>
          </div>
          <button aria-label="복사" onClick={() => code && navigator.clipboard?.writeText(code)}
            className="w-12 bg-[color:var(--bg-accent)] rounded-xl flex items-center justify-center text-[color:var(--accent)]">
            <i className="ti ti-copy text-xl" aria-hidden="true" />
          </button>
        </div>
        {!expired ? (
          <p className="text-xs text-neutral-500 text-center">{mm}:{ss < 10 ? "0" : ""}{ss} 후 만료</p>
        ) : (
          <button onClick={issue} className="w-full bg-[color:var(--accent)] text-white rounded-xl py-3 text-sm font-medium">새 코드 발급</button>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: JoinSheet (코드+별명 → 요청)**

Create `src/components/JoinSheet.tsx`:
```tsx
import { useState } from "react";
import { requestJoin } from "../lib/api";

export default function JoinSheet({ defaultName, onClose }: { defaultName: string; onClose: () => void }) {
  const [code, setCode] = useState("");
  const [nickname, setNickname] = useState(defaultName);
  const [err, setErr] = useState(""); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false);

  async function submit() {
    setErr(""); setBusy(true);
    try { await requestJoin(code.trim(), nickname.trim()); setDone(true); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        {done ? (
          <div className="text-center py-4">
            <i className="ti ti-clock text-3xl text-[color:var(--accent)]" aria-hidden="true" />
            <p className="text-[15px] font-medium mt-2">승인 대기 중</p>
            <p className="text-xs text-neutral-500 mt-1">멤버가 수락하면 가계부가 나타나요.</p>
            <button onClick={onClose} className="w-full bg-[color:var(--accent)] text-white rounded-xl py-3 text-sm font-medium mt-4">확인</button>
          </div>
        ) : (
          <>
            <p className="text-[15px] font-medium mb-3">초대 코드로 참여</p>
            <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" placeholder="초대 코드 8자리"
              className="w-full px-3.5 py-3 border border-neutral-200 rounded-xl text-[15px] outline-none mb-2.5" />
            <input value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="이 가계부에서 쓸 이름"
              className="w-full px-3.5 py-3 border border-neutral-200 rounded-xl text-[15px] outline-none mb-1" />
            <p className="text-[11px] text-neutral-400 mb-3">기본값은 내 계정 이름이에요. 바꿔도 됩니다.</p>
            {err && <p className="text-xs text-red-500 mb-2">{err}</p>}
            <button onClick={submit} disabled={busy || !code || !nickname} className="w-full bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">참여 요청 보내기</button>
          </>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 5: 설정에 초대/대기요청 + LedgerSwitcher 참여 진입**

`src/screens/Settings.tsx` — 멤버 섹션에 "초대 코드 만들기" 버튼(→ InviteSheet) + 대기 요청 목록:
```tsx
import { usePendingRequests } from "../hooks/useLiveData";
import { approveJoin, rejectJoin } from "../lib/api";
import InviteSheet from "../components/InviteSheet";
// state: const [invite,setInvite]=useState(false);
const pending = usePendingRequests();
// 멤버 카드 헤더 우측: <button onClick={()=>setInvite(true)}>+ 초대</button>
// 멤버 목록 아래 대기 요청:
{pending.length > 0 && (
  <div className="border-t border-neutral-100">
    <p className="px-3 py-2 text-[11px] text-neutral-500">참여 요청 {pending.length}</p>
    {pending.map((r) => (
      <div key={r.id} className="px-3 py-2 border-b border-neutral-100 last:border-0">
        <p className="text-sm">{r.nickname} <span className="text-[11px] text-neutral-400">· {r.name ?? ""}</span></p>
        <p className="text-[11px] text-neutral-400 mb-1.5">{r.email}</p>
        <div className="flex gap-2">
          <button onClick={() => approveJoin(r.id!)} className="text-xs text-[color:var(--accent)] border border-[color:var(--accent)] rounded-full px-3 py-1">수락</button>
          <button onClick={() => rejectJoin(r.id!)} className="text-xs text-neutral-500 border border-neutral-200 rounded-full px-3 py-1">거절</button>
        </div>
      </div>
    ))}
  </div>
)}
{invite && cur && <InviteSheet ledgerId={cur} onClose={() => setInvite(false)} />}
```
(`cur` = `useCurrentLedgerId()`.)

`src/components/LedgerSwitcher.tsx` — 하단에 "초대 코드로 참여" 버튼 → JoinSheet(defaultName = 내 계정 이름). 내 계정 이름은 `useMyProfile().name`.

- [ ] **Step 6: 대기요청 배지 (App/BottomNav)**

`src/App.tsx` 또는 BottomNav의 설정 아이콘에 pending 수 배지. 간단히 Settings 진입 전 표시는 생략하고, 멤버 섹션 제목에 개수로 노출(위 Step 5)로 충분. (배지를 원하면 BottomNav에서 `usePendingRequests().length>0`시 점 표시 — 선택.)

- [ ] **Step 7: 빌드 + 커밋**
Run build → 성공.
```bash
git add -A && git commit -m "feat(v3-p2): invite code + join request/approve/reject"
```

---

## Task 6: 참여자 모델 전환 (계정 멤버)

**Files:** Modify `src/components/QuickAddSheet.tsx`, `src/screens/Transactions.tsx`, `src/screens/Calendar.tsx`

- [ ] **Step 1: QuickAddSheet 참여자 = 계정 멤버, includesMe 제거, createdBy 기록**

- `listMembers`(이름-only) 사용 제거 → `listLedgerMembers(lid)`로 계정 멤버 로드. 참여자 칩 = 멤버 별명. 내 멤버십은 기본 선택.
- 상태: `participantIds`(ledger_members id[]). "나" 토글 제거 — 대신 내 멤버십 id를 기본 포함.
- 저장 시 `createdBy = 내 멤버십 id`, `participantMemberIds = 선택된 멤버 id들`. `includesMe` 필드 제거.
- 상세 요약(detailSummary)의 "나"/참여자 로직을 멤버 별명 기반으로 갱신.

핵심 변경 예:
```tsx
const [members, setMembers] = useState<LedgerMember[]>([]);
const [myMemberId, setMyMemberId] = useState<string | undefined>();
const [participantIds, setParticipantIds] = useState<string[]>(editTx?.participantMemberIds ?? []);
useEffect(() => {
  const lid = getCurrentLedgerId();
  if (!lid) return;
  getRules(lid).then(setRules); listCards(lid).then(setCards);
  if (!editTx) getDefaultCard(lid).then((c) => setCardId(c?.id));
  listLedgerMembers(lid).then(async (ms) => {
    setMembers(ms);
    const { data: { user } } = await supabase.auth.getUser();
    const me = ms.find((m) => m.userId === user?.id);
    setMyMemberId(me?.id);
    if (!editTx && me) setParticipantIds([me.id!]);
  });
}, []);
// 저장 fields:
participantMemberIds: isIncome ? [] : participantIds,
createdBy: myMemberId,
// (includesMe 제거)
```
참여자 칩: members.map → 별명, 선택 토글. ("나" 별도 버튼 제거; 내 멤버십도 목록에 있고 기본 선택됨.)

- [ ] **Step 2: 내역/캘린더 표시(입력자·참여자 별명, 나간 멤버)**

`Transactions.tsx`, `Calendar.tsx` — `participantsLabel`을 계정 멤버 별명으로:
```tsx
const members = useMembers(); // ledger_members
const nick = (id: string) => members.find((m) => m.id === id)?.nickname ?? "(나간 멤버)";
const participantsLabel = (t) => (t.participantMemberIds ?? []).map(nick).join("·") || "-";
```
내역 항목에 입력자 표시(선택): `createdBy` → `nick(t.createdBy)`.

- [ ] **Step 3: 빌드 + 순수 테스트 + 커밋**
Run build → 성공. `npx vitest run` → 기존 유닛 통과.
```bash
git add -A && git commit -m "feat(v3-p2): participants use account members, tx createdBy, departed label"
```

---

## Task 7: 관리 (나가기 · 내보내기 · 소유권 이양)

**Files:** Modify `src/screens/Settings.tsx` (또는 멤버 섹션)

- [ ] **Step 1: 나가기 / 삭제 버튼**

멤버 섹션 하단:
- 내가 소유자이고 멤버가 나뿐 → "가계부 삭제"(`deleteLedger(cur)` 후 localStorage 정리 + `ledgerchange` 이벤트).
- 그 외 → "가계부 나가기"(`leaveLedger(mine.id)` + `ledgerchange`).
```tsx
{mine && (
  members.length === 1 && mine.role === "owner" ? (
    <button className="text-xs text-red-500" onClick={async () => { if (confirm("이 가계부를 삭제할까요?")) { await deleteLedger(cur!); window.dispatchEvent(new Event("ledgerchange")); } }}>가계부 삭제</button>
  ) : (
    <button className="text-xs text-red-500" onClick={async () => { if (confirm("이 가계부에서 나갈까요?")) { await leaveLedger(mine.id!); window.dispatchEvent(new Event("ledgerchange")); } }}>가계부 나가기</button>
  )
)}
```

- [ ] **Step 2: 소유자 전용 — 내보내기 / 이양**

소유자일 때 각 다른 멤버 행에 "내보내기"(`removeMember(m.id)`) + "소유권 넘기기"(`transferOwnership(cur, m.userId)`, confirm) 버튼 노출:
```tsx
{mine?.role === "owner" && m.id !== mine.id && (
  <>
    <button aria-label="소유권 이양" onClick={() => confirm(`${m.nickname}에게 소유권을 넘길까요?`) && transferOwnership(cur!, m.userId)}><i className="ti ti-crown text-neutral-400" aria-hidden="true" /></button>
    <button aria-label="내보내기" onClick={() => confirm(`${m.nickname}을(를) 내보낼까요?`) && removeMember(m.id!)}><i className="ti ti-user-minus text-neutral-300" aria-hidden="true" /></button>
  </>
)}
```
import: `deleteLedger, leaveLedger, removeMember, transferOwnership`.

- [ ] **Step 3: 빌드 + 커밋**
```bash
git add -A && git commit -m "feat(v3-p2): leave/delete, remove member, transfer ownership"
```

---

## Task 8: 2계정 수동 검증

- [ ] **Step 1: 준비** — 실기기/2브라우저, 계정 A·B 가입(이름 입력). `npm run dev`.
- [ ] **Step 2: 초대→요청→수락** — A가 초대코드 생성 → B가 코드+별명으로 요청("승인 대기") → A 설정 멤버 섹션에 B의 별명·이름·이메일 대기요청 표시 → 수락 → B에 가계부 나타남(Realtime).
- [ ] **Step 3: 권한** — 양쪽 내역 추가·동기화. B는 A가 만든 내역 수정/삭제 불가, 자기 것만 가능. A(소유자)는 전부 가능.
- [ ] **Step 4: 별명/참여자** — 각자 별명 다르게, 입력 시트 참여자 목록이 멤버 별명으로 표시, 내역에 입력자 표시.
- [ ] **Step 5: 관리** — A가 B 내보내기 → B 접근 차단(RLS). 소유권 이양 후 역할 교체 확인. 코드 만료/연장, 거절 후 재요청, 이미 멤버 코드 사용 안내.
- [ ] **Step 6: 격리** — C 계정은 A/B 가계부 안 보임.

---

## Self-Review 결과

- **스펙 커버리지:** 계정이름(T3), 멤버십/별명(T4), 초대·요청·수락(T5), 참여자 전환·createdBy·나간멤버(T6), 관리·이양(T7), 멤버기반 RLS·RPC·마이그레이션(T1), 검증(T8) — 모두 태스크 존재. 대기요청 배지는 T5 Step6에서 목록/개수로 최소 구현(선택적 점 배지).
- **플레이스홀더:** 없음(SQL·RPC·컴포넌트 실제 코드 포함).
- **타입 일관성:** `ledger_members`(id/ledgerId/userId/nickname/role), `join_requests`(status), `transactions.createdBy`(=ledger_members.id), RPC 인자명(`p_code/p_nickname/p_request_id/p_ledger_id/p_target_user`)이 SQL·api.ts 호출부와 일치. `useMembers`가 이름-only→계정 멤버로 바뀌는 점을 T6에서 소비부까지 반영.

## 알려진 한계 (추후)
이메일/푸시 알림, 정산 자동계산, 뷰어 역할, 대기요청 실시간 배지 고도화.
