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
