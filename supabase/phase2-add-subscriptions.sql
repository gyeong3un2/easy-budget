-- 구독 · 정기결제 (incomeSources 미러링). 실제 거래는 만들지 않고 홈에 투영만 함.
create table if not exists "subscriptions" (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  name text not null,
  amount integer not null,
  day integer not null
);
alter table "subscriptions" enable row level security;
create policy "member subscriptions" on "subscriptions"
  for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));
