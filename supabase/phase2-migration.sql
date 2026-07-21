-- v3 Phase 2 — 공유 가계부 마이그레이션 (기존 DB에 적용)
-- Supabase SQL Editor에서 1회 실행. 컬럼은 Phase 1과 동일하게 camelCase(따옴표).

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
-- 동일 코드 동시존재 방지 (생성 시 앱/RPC에서 재시도)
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

create policy "member ledgers select" on ledgers for select using (is_ledger_member(id) or "ownerId" = auth.uid());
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
