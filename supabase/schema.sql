-- 신규 설치용 정식 스키마 (Phase 2 반영: 멤버십 · 초대 · 요청 · 멤버 기반 RLS)
-- 기존 DB 업그레이드는 phase2-migration.sql 사용.

-- profiles: 로그인 계정의 표시 정보
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  name text,
  "createdAt" timestamptz not null default now()
);

create table ledgers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  "ownerId" uuid not null references profiles(id) on delete cascade,
  "createdAt" timestamptz not null default now()
);

-- 멤버십 (소유자도 role=owner 행을 가짐)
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

-- 초대 코드 (만료형)
create table ledger_invites (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  code text not null,
  "createdBy" uuid not null references profiles(id) on delete cascade,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now()
);
create unique index ledger_invites_code_key on ledger_invites (code);

-- 참여 요청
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

create table "incomeKeywords" (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  keyword text not null,
  source text not null
);

-- 월 예산: 금액 이력(effective-dated) + 가계부당 설정
create table "budgets" (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  amount integer not null,
  "effectiveFrom" text not null,
  unique ("ledgerId", "effectiveFrom")
);

create table "budgetConfig" (
  "ledgerId" uuid primary key references ledgers(id) on delete cascade,
  enabled boolean not null default false,
  "warnPct" integer not null default 80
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
  "createdBy" uuid references ledger_members(id) on delete set null,
  "participantMemberIds" uuid[] not null default '{}',
  settlement text
);

create index on transactions ("ledgerId", date);

-- RLS 활성화
alter table profiles enable row level security;
alter table ledgers enable row level security;
alter table ledger_members enable row level security;
alter table ledger_invites enable row level security;
alter table join_requests enable row level security;
alter table "incomeSources" enable row level security;
alter table cards enable row level security;
alter table categories enable row level security;
alter table rules enable row level security;
alter table "incomeKeywords" enable row level security;
alter table "budgets" enable row level security;
alter table "budgetConfig" enable row level security;
alter table transactions enable row level security;

-- RLS 헬퍼 (정책 재귀 방지 위해 SECURITY DEFINER)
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

create policy "own profile" on profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

create policy "member ledgers select" on ledgers for select using (is_ledger_member(id) or "ownerId" = auth.uid());
create policy "member ledgers insert" on ledgers for insert with check ("ownerId" = auth.uid());
create policy "member ledgers update" on ledgers for update using (is_ledger_member(id)) with check (is_ledger_member(id));
create policy "owner ledgers delete" on ledgers for delete using (is_ledger_owner(id));

-- 하위 공용 데이터: 멤버면 전부 가능
create policy "member incomeSources" on "incomeSources" for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));
create policy "member cards" on cards for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));
create policy "member categories" on categories for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));
create policy "member rules" on rules for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));
create policy "member incomeKeywords" on "incomeKeywords" for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));
create policy "member budgets" on "budgets" for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));
create policy "member budgetConfig" on "budgetConfig" for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));

-- 거래: 조회/추가는 멤버, 수정/삭제는 (소유자 or 본인이 입력한 것)
create policy "member tx select" on transactions for select using (is_ledger_member("ledgerId"));
create policy "member tx insert" on transactions for insert with check (is_ledger_member("ledgerId"));
create policy "member tx update" on transactions for update
  using (is_ledger_member("ledgerId") and (is_ledger_owner("ledgerId") or "createdBy" = my_member_id("ledgerId")));
create policy "member tx delete" on transactions for delete
  using (is_ledger_member("ledgerId") and (is_ledger_owner("ledgerId") or "createdBy" = my_member_id("ledgerId")));

-- 멤버십
create policy "members select" on ledger_members for select using (is_ledger_member("ledgerId"));
create policy "members insert self" on ledger_members for insert with check ("userId" = auth.uid());
create policy "members update self" on ledger_members for update using ("userId" = auth.uid()) with check ("userId" = auth.uid());
create policy "members delete" on ledger_members for delete using (is_ledger_owner("ledgerId") or "userId" = auth.uid());

-- 초대
create policy "invites member select" on ledger_invites for select using (is_ledger_member("ledgerId"));
create policy "invites member insert" on ledger_invites for insert with check (is_ledger_member("ledgerId") and "createdBy" = auth.uid());
create policy "invites member delete" on ledger_invites for delete using (is_ledger_member("ledgerId"));

-- 요청
create policy "requests own select" on join_requests for select using ("userId" = auth.uid() or is_ledger_member("ledgerId"));
create policy "requests own cancel" on join_requests for delete using ("userId" = auth.uid());

-- RPC (SECURITY DEFINER)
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
